"""
双模智能视觉识别引擎（边缘 Apple Vision ~0.2s ⇄ 云端/离线多模态视觉大模型逐人坐标锚点精标）：
1. 支持三种运行策略：
   - "auto"（⚡ 智能切换，默认）：内置样本库走边缘小模型光速出图；用户现场新上传任意实拍图优先自动走视觉大模型（VLM）坐标融合精标（若未配置在线/本机 VLM，则平滑回退至增强版多通道 Apple Vision 引擎并给出模式提示）。
   - "vlm"（🎯 视觉大模型精标）：强制调用已配置的云端/本机视觉大模型执行逐人检测、安全帽颜色、反光衣与高处安全带双维精标。
   - "edge"（🚀 边缘小模型）：强制调用本机原生 Apple Vision 多分块人体/人脸 + HSV 背景抑制引擎（~0.2s 极速离线）。
"""
import json
import os
import re
import subprocess
import time

from engines.llm_client import chat_complete, load_config, resolve_active_mode

PLATFORM_ROOT = os.environ.get(
    "PLATFORM_ROOT",
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
)
PDF_ENGINE = os.path.join(PLATFORM_ROOT, "tools", "bin", "pdf_engine")


def _iou(a: dict, b: dict) -> float:
    ax1, ay1, ax2, ay2 = a["x"], a["y"], a["x"] + a["w"], a["y"] + a["h"]
    bx1, by1, bx2, by2 = b["x"], b["y"], b["x"] + b["w"], b["y"] + b["h"]
    ix1, iy1 = max(ax1, bx1), max(ay1, by1)
    ix2, iy2 = min(ax2, bx2), min(ay2, by2)
    if ix2 <= ix1 or iy2 <= iy1:
        return 0.0
    inter = (ix2 - ix1) * (iy2 - iy1)
    union = max(1e-6, a["w"] * a["h"] + b["w"] * b["h"] - inter)
    return inter / union


def _normalize_box(raw_box, img_w: int, img_h: int) -> dict:
    """
    兼容归一化 [0..1]、千分比 [0..1000]（Qwen-VL / Gemini 常用）及像素坐标，
    同时兼容 [xmin, ymin, xmax, ymax] 转换。
    """
    if not isinstance(raw_box, (list, tuple)) or len(raw_box) != 4:
        return None
    try:
        v = [float(x) for x in raw_box]
    except Exception:
        return None

    mx = max(v)
    if mx <= 1.05:
        x1, y1, x2, y2 = v
    elif mx <= 1005 and (img_w > 1050 or img_h > 1050 or all(0 <= z <= 1000 for z in v)):
        x1, y1, x2, y2 = v[0] / 1000.0, v[1] / 1000.0, v[2] / 1000.0, v[3] / 1000.0
    else:
        x1, y1, x2, y2 = v[0] / max(1, img_w), v[1] / max(1, img_h), v[2] / max(1, img_w), v[3] / max(1, img_h)

    if x2 < x1:
        x1, x2 = x2, x1
    if y2 < y1:
        y1, y2 = y2, y1

    x1 = max(0.0, min(0.98, x1))
    y1 = max(0.0, min(0.98, y1))
    x2 = max(x1 + 0.02, min(1.0, x2))
    y2 = max(y1 + 0.04, min(1.0, y2))
    return {
        "x": round(x1, 3),
        "y": round(y1, 3),
        "w": round(x2 - x1, 3),
        "h": round(y2 - y1, 3),
    }


def _build_label_and_state(has_helmet: bool, helmet_color: str, has_vest: bool, check_harness: bool, has_harness):
    h_col = (helmet_color or "").strip()
    if h_col and not h_col.endswith("安全帽") and h_col not in ("无", "未检出", "未戴"):
        h_col_full = f"{h_col}安全帽"
    elif h_col.endswith("安全帽"):
        h_col_full = h_col
    else:
        h_col_full = "安全帽"

    missing = []
    if not has_helmet:
        missing.append("未戴安全帽")
    if not has_vest:
        missing.append("未穿反光背心")
    if check_harness and has_harness is False:
        missing.append("高处未系安全带")

    if not missing:
        state = "SAFE"
        desc = f"佩戴{h_col_full} + 反光背心" + (" + 已系安全带" if check_harness and has_harness else "")
    else:
        worn = []
        if has_helmet:
            worn.append(f"已戴{h_col_full}")
        if has_vest:
            worn.append("已穿反光背心")
        if not has_helmet or (check_harness and has_harness is False) or len(missing) >= 2:
            state = "UNSAFE"
        else:
            state = "PARTIAL"
        desc = "、".join(missing) if not worn else f"{'+'.join(worn)}，但{'、'.join(missing)}"
    return state, desc, (h_col_full if has_helmet else "未佩戴")


def _extract_json_array(raw_text: str):
    if not raw_text:
        return None
    cleaned = re.sub(r"```(?:json)?", "", raw_text, flags=re.I).strip()
    m = re.search(r"\[[\s\S]*\]", cleaned)
    if not m:
        return None
    try:
        arr = json.loads(m.group(0))
        return arr if isinstance(arr, list) else None
    except Exception:
        return None


def run_edge_ppe(image_path: str, check_harness: bool = False) -> dict:
    t0 = time.time()
    cmd = [PDF_ENGINE, "detect-ppe", image_path] + (["--harness"] if check_harness else [])
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    elapsed = round(time.time() - t0, 2)
    if res.returncode != 0:
        return {
            "ok": False,
            "error": "Edge vision failed",
            "detail": res.stderr,
            "count": 0,
            "detections": [],
            "elapsed_sec": elapsed,
            "vision_tier": "edge",
        }
    data = json.loads(res.stdout)
    data["elapsed_sec"] = elapsed
    data["vision_tier"] = "edge"
    data["engine_badge"] = f"边缘小模型 (Apple Vision · {elapsed}s)"
    return data


def run_smart_vision_ppe(
    image_path: str,
    check_harness: bool = False,
    vision_mode: str = "auto",
    is_builtin_sample: bool = False,
    scene_hint: str = "",
) -> dict:
    """
    统一入口：返回带精确人体框 + 双维/三维属性 (helmet, helmet_color, vest, harness) 的检测字典。
    """
    mode = (vision_mode or "auto").strip().lower()
    t_start = time.time()

    # 1. 始终先用本机 Apple Vision (0.2s) 拿到高精几何锚点框与图像宽高
    edge_res = run_edge_ppe(image_path, check_harness=check_harness)
    if not edge_res.get("ok"):
        return edge_res

    img_w = int(edge_res.get("width") or 1000)
    img_h = int(edge_res.get("height") or 1000)
    edge_dets = edge_res.get("detections", [])

    # 如果明确指定小模型，或属于内置样本库且处于 ⚡智能切换模式 -> 直接 0.2s 光速返回！
    if mode == "edge" or (mode == "auto" and is_builtin_sample):
        edge_res["requested_mode"] = mode
        edge_res["used_vlm_boxes"] = False
        if mode == "auto" and is_builtin_sample:
            edge_res["engine_badge"] = f"⚡ 智能切换 → 边缘小模型 ({edge_res['elapsed_sec']}s)"
        return edge_res

    # 检查是否已配置可用的云端或本机离线视觉大模型
    cfg = load_config()
    active_llm_mode = resolve_active_mode(cfg)
    if active_llm_mode == "fallback":
        edge_res["requested_mode"] = mode
        edge_res["used_vlm_boxes"] = False
        edge_res["vlm_notice"] = (
            "当前处于本地离线引擎模式（未配置云端视觉大模型 API Key），已使用增强版多通道 Apple Vision 实时框选；"
            "在右上角「模型配置」填入 Qwen-VL / Gemini / GPT-4o 等视觉模型 Key 后，新传复杂现场图将自动启用大模型逐人精标。"
        )
        edge_res["engine_badge"] = f"增强版边缘视觉 ({edge_res['elapsed_sec']}s · 未配云端Key)"
        return edge_res

    # 2. 调用视觉大模型执行逐人检测 + 坐标锚点融合精标（解决遮挡、弯腰、鸭舌帽伪帽、强光色偏）
    anchor_desc = "\n".join(
        f"- 候选框#{d['id']}: bbox_1000=[{int(d['x']*1000)}, {int(d['y']*1000)}, {int((d['x']+d['w'])*1000)}, {int((d['y']+d['h'])*1000)}]"
        for d in edge_dets
    ) or "（边缘初筛未框出明显站立全身，请全图仔细搜寻所有作业人员，包括蹲姿、弯腰、被脚手架遮挡人员）"

    harness_rule = (
        '，"harness": true或false（仔细观察高处作业人员身上是否有五点式安全带肩带/腰带/挂绳）'
        if check_harness
        else ""
    )
    sys_prompt = (
        "你是公路工程施工现场高精度视觉安全检测标注引擎。\n"
        "请仔细观察整张图片中的每一位施工/现场人员（包括被盘扣脚手架遮挡、弯腰、蹲姿、背身人员；注意区分普通鸭舌帽/草帽/白灯罩/裸头与真正的硬质安全帽，安全帽必须紧扣在头顶；注意区分普通红/黄T恤与带反光条的施工反光背心）。\n"
        "请严格按从左到右顺序输出纯 JSON 数组（不要输出任何解释文字），每个元素代表画面中的 1 个人，格式如下：\n"
        "[\n"
        '  {"bbox": [xmin, ymin, xmax, ymax], "helmet": true, "helmet_color": "黄|蓝|红|白|橙|无", "vest": false'
        + harness_rule
        + "}\n"
        "]\n"
        "其中 bbox 使用 0~1000 归一化整数坐标 [xmin, ymin, xmax, ymax] 紧贴该人员全身（或可见躯干至头顶）。若画面确实空无一人，返回 []。"
    )
    usr_prompt = (
        f"现场说明：{scene_hint or '工地现场实拍上传图'}\n"
        f"参考边缘初筛人体锚点（仅作位置辅助，若有漏检人员必须补齐，若初筛框偏大请修正）：\n{anchor_desc}\n"
        "请直接输出 JSON 数组："
    )

    llm_res = chat_complete(sys_prompt, usr_prompt, image_input=image_path, temperature=0.05, max_tokens=900)
    if not llm_res.get("used_llm"):
        edge_res["requested_mode"] = mode
        edge_res["used_vlm_boxes"] = False
        edge_res["vlm_notice"] = f"视觉大模型调用异常（{llm_res.get('error','')}），已自动回退边缘引擎兜底。"
        return edge_res

    parsed = _extract_json_array(llm_res.get("content", ""))
    if parsed is None:
        edge_res["requested_mode"] = mode
        edge_res["used_vlm_boxes"] = False
        return edge_res

    # 3. 坐标锚点融合：若 VLM 框与 Apple Vision 几何人体框高度重合 (IoU >= 0.42)，优先采用 Apple Vision 紧致边缘并融合 VLM 精准语义属性；若为遮挡/弯腰新检出人员，直接采用 VLM 框！
    fused = []
    used_edge = set()
    for item in parsed:
        if not isinstance(item, dict):
            continue
        norm_b = _normalize_box(item.get("bbox") or item.get("box"), img_w, img_h)
        if not norm_b:
            continue
        best_j, best_ov = -1, 0.0
        for j, ed in enumerate(edge_dets):
            if j in used_edge:
                continue
            ov = _iou(norm_b, ed)
            if ov > best_ov:
                best_ov = ov
                best_j = j
        if best_j >= 0 and best_ov >= 0.42:
            used_edge.add(best_j)
            final_box = {
                "x": edge_dets[best_j]["x"],
                "y": edge_dets[best_j]["y"],
                "w": edge_dets[best_j]["w"],
                "h": edge_dets[best_j]["h"],
            }
            conf = max(0.92, float(edge_dets[best_j].get("confidence", 0.92)))
        else:
            final_box = norm_b
            conf = 0.94

        has_helmet = bool(item.get("helmet", False))
        h_color = str(item.get("helmet_color") or ("黄" if has_helmet else "无")).strip()
        has_vest = bool(item.get("vest", False))
        has_harness = item.get("harness") if check_harness else None
        if check_harness and has_harness is not None:
            has_harness = bool(has_harness)

        st, desc, h_col_full = _build_label_and_state(has_helmet, h_color, has_vest, check_harness, has_harness)
        rec = {
            **final_box,
            "confidence": round(conf, 2),
            "helmet": has_helmet,
            "helmet_color": h_col_full,
            "vest": has_vest,
            "harness_checked": check_harness,
            "state": st,
            "label": desc,
        }
        if check_harness and has_harness is not None:
            rec["harness"] = has_harness
        fused.append(rec)

    fused.sort(key=lambda d: d["x"])
    for idx, d in enumerate(fused, 1):
        d["id"] = idx

    total_sec = round(time.time() - t_start, 2)
    model_label = llm_res.get("model") or "视觉大模型"
    badge = (
        f"⚡ 智能切换 → {model_label} 精标 ({total_sec}s)"
        if mode == "auto"
        else f"🎯 {model_label} 精标 ({total_sec}s)"
    )
    return {
        "ok": True,
        "engine": f"{model_label} + Apple Vision 坐标锚点融合引擎",
        "engine_badge": badge,
        "vision_tier": "vlm",
        "used_vlm_boxes": True,
        "requested_mode": mode,
        "elapsed_sec": total_sec,
        "width": img_w,
        "height": img_h,
        "count": len(fused),
        "harness_checked": check_harness,
        "detections": fused,
    }
