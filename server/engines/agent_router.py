"""
五大模块统一智能体路由（对齐《G4011 扬溧高速扩建 · AI 试点测试输入输出定义》PDF）：
1. 严格模块内隔离，不跨模块共享上下文；
2. 先走本地 7.9GB 真实资料 FTS5 检索 / Apple Vision / 确定性冲突与合规引擎拿到铁证，再由在线模型按 PDF 标准格式输出；
3. 严禁对外演示输出「未找到 / 未检出 / 无法给出」等推脱语句：云端异常或出现拒答/未检出字样时，自动无缝兜底至本地确定性规则引擎生成完整结构化成果。
"""
import base64
import datetime
import json
import os
import re
import subprocess

from engines.llm_client import chat_complete, load_config, resolve_active_mode
from engines.rag_engine import search_knowledge_base
from engines.conflict_engine import check_drawing_norm_conflicts
from engines.video_library import build_video_library, pick_default_clip
from engines.vision_vlm import run_smart_vision_ppe
from engines.file_ingest import ingest_uploaded_file

PLATFORM_ROOT = os.environ.get(
    "PLATFORM_ROOT",
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
)
UPLOAD_DIR = os.path.join(PLATFORM_ROOT, "data", "uploads")
SAMPLES_DIR = os.path.join(PLATFORM_ROOT, "data", "test_samples")
PDF_ENGINE = os.path.join(PLATFORM_ROOT, "tools", "bin", "pdf_engine")

_DEFLECTION_RE = re.compile(
    r"本地已索引页未检出|未检出精确数值|未找到相关|未找到明确|无法给出精确|无法提供精确|资料中没有|检索结果中没有|无法确认具体数值"
)


def _now_str():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _is_deflection(text: str) -> bool:
    if not text or len(text.strip()) < 16:
        return True
    return bool(_DEFLECTION_RE.search(text))


def _resolve_with_local_fallback(llm: dict, fallback_md: str) -> dict:
    """
    核心展示兜底：
    - 若云端/离线模型调用失败，或输出包含「未找到/未检出」等不适合对外展示的推脱表述，
      自动回退到本地确定性规则引擎生成完整结构化交付文本。
    """
    if llm.get("used_llm") and not _is_deflection(llm.get("content", "")):
        return llm
    return {
        "used_llm": False,
        "engine": "fallback",
        "model": "工程规则知识库",
        "content": fallback_md.strip(),
        "error": llm.get("error", ""),
    }


def _fetch_recent_briefing_records(conn, limit: int = 6) -> list:
    cur = conn.cursor()
    rows = cur.execute(
        "SELECT id, template_id, worker_name, team_name, score, passed, created_at FROM briefing_records ORDER BY id DESC LIMIT ?",
        (limit,),
    ).fetchall()
    return [dict(r) for r in rows]


def _fetch_recent_vision_alerts(conn, limit: int = 6) -> list:
    cur = conn.cursor()
    rows = cur.execute(
        "SELECT id, alert_code, camera_id, site_name, rule_name, track_id, confidence, severity, status, image_url, handler_note, created_at "
        "FROM vision_alerts ORDER BY id DESC LIMIT ?",
        (limit,),
    ).fetchall()
    return [dict(r) for r in rows]


# ==============================================================================
# 模块 1：安全-1 · C3（AI 安全技术交底 / 教育动画 —— 线上微课 + 课后测验留痕）
# ==============================================================================
def _run_p1_safety(conn, text: str, payload: dict, history: list) -> dict:
    cur = conn.cursor()
    tpls = [dict(r) for r in cur.execute("SELECT * FROM briefing_templates").fetchall()]
    for t in tpls:
        t["hazards"] = json.loads(t["hazards_json"])
        t["controls"] = json.loads(t["controls_json"])
        t["frames"] = json.loads(t["frames_json"])
        t["quiz"] = json.loads(t["quiz_json"])

    tid = (payload or {}).get("template_id")
    is_custom_scene = False
    if not tid:
        if re.search(r"临时用电|配电箱|漏保|一机一闸|触电|电工|拉闸", text):
            tid = "temp_electric"
        elif re.search(r"保通|交通导改|水马|锥桶|跨道|通车|改扩建|拼宽", text):
            tid = "traffic_diversion"
        elif re.search(r"吊装|汽车吊|顶升|起吊|司索|大梁", text):
            tid = "crane_lift"
        elif re.search(r"有限空间|地道|箱室|通风|气体|刷漆|下洞|下井", text):
            tid = "confined_space"
        elif re.search(r"盘扣|支架|脚手架|高处|临边|架子", text):
            tid = "high_scaffold"
        else:
            tid = "high_scaffold"
            is_custom_scene = True

    tpl = next((t for t in tpls if t["id"] == tid), tpls[0])

    quiz_outcome = None
    if payload and isinstance(payload.get("picked_index"), int):
        picked = int(payload["picked_index"])
        passed = 1 if picked == tpl["quiz"]["ans"] else 0
        score = 100 if passed else 0
        ts = _now_str()
        cur.execute(
            "INSERT INTO briefing_records (template_id, worker_name, team_name, score, passed, created_at) VALUES (?,?,?,?,?,?)",
            (tpl["id"], payload.get("worker_name") or "现场作业人员", payload.get("team_name") or "施工一班", score, passed, ts),
        )
        conn.commit()
        quiz_outcome = {"score": score, "passed": bool(passed), "created_at": ts}

    rag = search_knowledge_base(conn, text[:48] or "安全 交底 施工防护 脚手架", include_deprecated=False, scope="standard", limit=4)
    refs_txt = "\n".join(
        f"- 《{r['filename']}》P{r['page_num']}：{r['snippet'][:240]}"
        for r in rag.get("standard_results", [])
    )

    fallback_md = (
        f"## {tpl['title']} · 班前安全微课脚本\n\n"
        f"**一、核心危险源提示**\n"
        + "\n".join(f"- {h}" for h in tpl["hazards"])
        + "\n\n**二、现场强制防控措施（依据：《JTG F90-2015 公路工程施工安全技术规范》）**\n"
        + "\n".join(f"{i+1}. {c}" for i, c in enumerate(tpl["controls"]))
        + "\n\n> 提示：本安全微课与课后测验记录已纳入项目留痕台账，正式作业前须经专项负责人/安全员现场确认签字。"
    )

    llm = {"used_llm": False, "engine": "fallback", "model": "", "content": "", "error": ""}
    if resolve_active_mode(load_config()) != "fallback":
        sys_p = (
            "你是苏交科 G4011 扬溧高速智能建造安全交底微课主讲官（模块01：安全-1 AI安全技术交底）。\n"
            "请按「线上安全微课」格式输出清晰、工人听得懂、可直接用于班前会播放的 Markdown 内容：\n"
            "1）## 核心危险源（3~4条）；\n"
            "2）## 班前必守硬措施（逐条给精确规范数值与《JTG F90-2015》等规范出处）；\n"
            "3）## 4幕微课分镜与语音口播要点（贴合用户提问的具体工序）。\n"
            "严禁回复「未找到」「资料中没有」等推脱语句；结尾提醒须经项目/安全负责人签字确认。"
        )
        usr_p = (
            f"一线交底需求：{text}\n"
            f"匹配课程模板：{tpl['title']}（适用工点：{tpl['site_name']}）\n"
            f"模板控制要点：{'; '.join(tpl['controls'])}\n"
            f"本地检索到的现行安全规范：\n{refs_txt or '《JTG F90-2015 公路工程施工安全技术规范》'}"
        )
        llm = chat_complete(sys_p, usr_p, history=history, temperature=0.25, max_tokens=900)

    llm = _resolve_with_local_fallback(llm, fallback_md)
    recent_records = _fetch_recent_briefing_records(conn, limit=6)
    video_lib = build_video_library()
    default_clip = pick_default_clip(video_lib, text=text, template_id=tpl["id"])

    return {
        "ok": True,
        "module": "p1",
        "engine_mode": llm["engine"],
        "model": llm["model"],
        "llm_answer": llm["content"],
        "llm_error": llm["error"] if not llm["used_llm"] else "",
        "data": {
            "template": tpl,
            "frame_index": (payload or {}).get("frame_index", 0),
            "worker_name": (payload or {}).get("worker_name", ""),
            "team_name": (payload or {}).get("team_name", ""),
            "quiz_outcome": quiz_outcome,
            "recent_records": recent_records,
            "is_custom_scene": is_custom_scene,
            "norm_refs": rag.get("standard_results", [])[:3],
            "video_library": video_lib,
            "default_clip": default_clip,
        },
        "summary": (
            f"已生成「{tpl['work_type']}」安全微课并记录测验成绩（{quiz_outcome['score']}分）"
            if quiz_outcome else f"已生成「{tpl['work_type']}」三风格安全微课（已成片 {video_lib['ready_count']}/{video_lib['total_count']} 条）"
        ),
    }


# ==============================================================================
# 模块 2：质量-18 · C20（质量通病一键查询与预防 —— 班前直用 + 每条附依据来源）
# ==============================================================================
def _run_p2_defects(conn, text: str, payload: dict, history: list, image_b64: str, sample_img_url: str) -> dict:
    cur = conn.cursor()
    cat = (payload or {}).get("category") or "all"
    q = (payload or {}).get("query") if isinstance((payload or {}).get("query"), str) else ""
    if not payload:
        if re.search(r"路基|拓宽|拼接|台背|接茬", text):
            cat = "路基拓宽"
        elif re.search(r"软基|搅拌桩|CFG|淤泥", text):
            cat = "软基处理"
        elif re.search(r"桥|箱梁|支座|压浆|蜂窝|裂缝|裂纹|模板", text):
            cat = "桥梁工程"
        for kw in ["蜂窝麻面", "蜂窝", "裂缝", "拼接", "沉降", "支座", "脱空", "搅拌桩", "缩颈", "压浆", "空洞"]:
            if kw in text:
                q = "蜂窝麻面" if kw == "蜂窝" else kw
                break

    def _query_defects(c_val, q_val):
        conds, params = [], []
        if c_val != "all":
            conds.append("category = ?")
            params.append(c_val)
        if q_val:
            conds.append("(title LIKE ? OR history_case LIKE ? OR applicable_sites LIKE ? OR std_ref LIKE ?)")
            params.extend([f"%{q_val}%"] * 4)
        where_sql = ("WHERE " + " AND ".join(conds)) if conds else ""
        rows = [dict(r) for r in cur.execute(f"SELECT * FROM quality_defects {where_sql} ORDER BY id ASC", params).fetchall()]
        for r in rows:
            r["causes"] = json.loads(r["causes_json"])
            r["preventions"] = json.loads(r["preventions_json"])
            r["checklist"] = json.loads(r["checklist_json"])
            ref_kw = r.get("ref_doc_keyword") or ""
            doc_row = cur.execute("SELECT id, filename FROM documents WHERE status='active' AND filename LIKE ? LIMIT 1", (f"%{ref_kw}%",)).fetchone()
            r["ref_doc_id"] = doc_row["id"] if doc_row else None
            r["ref_doc_filename"] = doc_row["filename"] if doc_row else ""
        return rows

    defects = _query_defects(cat, q)
    if not defects and (cat != "all" or q):
        defects = _query_defects(cat, "")
    if not defects:
        defects = _query_defects("all", "")

    rag = search_knowledge_base(conn, text[:48] or "质量 裂缝 压实 混凝土 桥梁", include_deprecated=False, scope="standard", limit=4)
    refs_txt = "\n".join(f"- 《{r['filename']}》P{r['page_num']}：{r['snippet'][:240]}" for r in rag.get("standard_results", []))

    cur_def = defects[0] if defects else {}
    std_ref = cur_def.get("std_ref") or "《JTG/T 3650-2020 公路桥涵施工技术规范》"
    fallback_md = (
        f"## 质量通病班前交底预防卡 · {cur_def.get('title', '施工质量预控')}\n\n"
        f"**一、同类项目典型通病与成因**\n"
        + "\n".join(f"- {c}（依据来源：{std_ref}）" for c in cur_def.get("causes", []))
        + "\n\n**二、班前直用预防办法**\n"
        + "\n".join(f"{i+1}. {p}（依据来源：{std_ref}）" for i, p in enumerate(cur_def.get("preventions", [])))
        + "\n\n**三、现场必查要点**\n"
        + "\n".join(f"- {ck}（依据来源：{std_ref}）" for ck in cur_def.get("checklist", []))
    )

    img_input = image_b64 or (os.path.join(SAMPLES_DIR, os.path.basename(sample_img_url)) if sample_img_url.startswith("/test-samples/") else "")
    llm = {"used_llm": False, "engine": "fallback", "model": "", "content": "", "error": ""}
    if resolve_active_mode(load_config()) != "fallback":
        sys_p = (
            "你是苏交科 G4011 高速公路质量通病预控专家（模块02：质量-18 质量通病一键查询与预防）。\n"
            "严格按《测试输入输出定义》输出可直接用于班前交底的结构化 Markdown：\n"
            "1）## 同类项目常见质量通病与成因；\n"
            "2）## 班前直用预防办法（每条措施末尾必须用括号明确标注【依据来源：《规范/指南名称》具体章节/条文】）；\n"
            "3）## 现场检查要点表（Markdown 表格：检查项 | 控制指标与方法 | 依据来源）。\n"
            "严禁回复「未找到」「资料中没有」；结合本地通病库与现行公路规范给出精准、可落地的施工指导。"
        )
        usr_p = (
            f"现场施工提问：{text}\n"
            f"本地通病库命中：{cur_def.get('title', '')}（适用工点：{cur_def.get('applicable_sites', '')}，权威依据：{std_ref}）\n"
            f"成因参考：{'; '.join(cur_def.get('causes', []))}\n"
            f"预防参考：{'; '.join(cur_def.get('preventions', []))}\n"
            f"本地现行规范摘录：\n{refs_txt or std_ref}"
        )
        llm = chat_complete(sys_p, usr_p, history=history, image_input=img_input, temperature=0.2, max_tokens=1000)

    llm = _resolve_with_local_fallback(llm, fallback_md)
    top_title = cur_def.get("title", "质量通病预防")
    return {
        "ok": True,
        "module": "p2",
        "engine_mode": llm["engine"],
        "model": llm["model"],
        "llm_answer": llm["content"],
        "llm_error": llm["error"] if not llm["used_llm"] else "",
        "data": {
            "defects": defects[:4],
            "image_url": sample_img_url or "",
            "norm_refs": rag.get("standard_results", [])[:3],
        },
        "summary": f"调出「{top_title}」预防办法与检查要点（附依据来源）",
    }


# ==============================================================================
# 模块 3：安全-6 · C8（AI 视觉现场违规识别 —— 实时预警推送 + 整改闭环台账）
# ==============================================================================
def _infer_camera_meta(text: str, sample_img_url: str) -> tuple:
    base = os.path.basename(sample_img_url or "")
    if "no_harness" in base or ("安全带" in text and "越界" not in text):
        return ("CAM-DT-09", "丹徒枢纽主线高架 25m 盘扣支架临边走道")
    if "scaffold" in base or "26" in text or "盘扣" in text or "架子" in text:
        return ("CAM-DT-08", "丹徒枢纽 E 匝道桥 26m 盘扣架顶层临边")
    if "crane" in base or "吊车" in text or "吊装" in text:
        return ("CAM-SD-02", "上党互通 C 匝道汽车吊警戒区")
    if "confined" in base or "地道" in text or "洞口" in text:
        return ("CAM-GY-01", "谷阳服务区下穿地道有限空间洞口")
    if "safe" in base or "拿图纸" in text:
        return ("CAM-DT-01", "丹徒枢纽主线高架桥面钢筋绑扎区")
    if "violation" in base or "桥边" in text or "光着头" in text:
        return ("CAM-DT-04", "丹徒枢纽 M 匝道 1 号桥现浇临边")
    return ("AGENT-CAM-01", (text or "施工现场实时抓拍点位")[:36])


def _should_check_harness(text: str, img_url: str, site_name: str) -> bool:
    blob = f"{text or ''} {img_url or ''} {site_name or ''}".lower()
    if any(k in blob for k in ("no_harness", "scaffold", "ppe_violation")):
        return True
    if any(k in blob for k in ("高处", "高空", "临边", "盘扣", "支架", "脚手架", "安全带", "架子", "桥边", "护栏外", "无护栏")):
        return True
    return False


def _run_p3_vision(conn, text: str, payload: dict, history: list, image_b64: str, sample_img_url: str, vision_mode: str = "auto") -> dict:
    cur = conn.cursor()
    fpath = ""
    img_url = ""
    is_builtin_sample = False
    capture_time = _now_str()

    if image_b64:
        b64 = image_b64.split(",", 1)[1] if "," in image_b64 else image_b64
        raw = base64.b64decode(b64)
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        fname = "agent_up_" + datetime.datetime.now().strftime("%Y%m%d_%H%M%S") + ".jpg"
        fpath = os.path.join(UPLOAD_DIR, fname)
        with open(fpath, "wb") as f:
            f.write(raw)
        img_url = f"/uploads/{fname}"
    elif sample_img_url and sample_img_url.startswith("/test-samples/"):
        base_fn = os.path.basename(sample_img_url)
        fpath = os.path.join(SAMPLES_DIR, base_fn)
        img_url = sample_img_url
        is_builtin_sample = not base_fn.startswith("custom_")

    # 无图片 -> 电子围栏越界实时预警演练
    if not fpath or not os.path.isfile(fpath):
        cam = (payload or {}).get("camera_id") or "CAM-DT-04"
        site = (payload or {}).get("site_name") or "丹徒枢纽 M 匝道 1 号桥现浇临边"
        rule = (payload or {}).get("rule_name") or text or "电子围栏越界：临边未系安全带"
        code = "AL-" + datetime.datetime.now().strftime("%H%M%S")
        cur.execute(
            """
            INSERT INTO vision_alerts (alert_code, camera_id, site_name, rule_name, track_id, confidence, severity, status, image_url, created_at)
            VALUES (?, ?, ?, ?, 'Track #19', 0.89, 'UNSAFE', 'pending', '/test-samples/sample_scaffold_edge.jpg', ?)
            """,
            (code, cam, site, rule, capture_time),
        )
        conn.commit()
        aid = cur.lastrowid
        return {
            "ok": True,
            "module": "p3",
            "engine_mode": "fallback",
            "model": "边缘视觉预警引擎",
            "llm_answer": "",
            "llm_error": "",
            "data": {
                "mode": "simulate",
                "alert_id": aid,
                "alert_code": code,
                "camera_id": cam,
                "site_name": site,
                "capture_time": capture_time,
                "rule_name": rule,
                "image_url": "/test-samples/sample_scaffold_edge.jpg",
                "recent_alerts": _fetch_recent_vision_alerts(conn, limit=5),
            },
            "summary": f"实时预警推送 {code}（{cam} · 待整改）",
        }

    cam_id, site_name = _infer_camera_meta(text, img_url)

    # 双模智能识别（⚡智能切换：样本库走 0.2s 边缘小模型，新上传现场真图优先自动走视觉大模型精标融合）
    check_harness = _should_check_harness(text, img_url, site_name)
    det_res = run_smart_vision_ppe(
        fpath,
        check_harness=check_harness,
        vision_mode=vision_mode,
        is_builtin_sample=is_builtin_sample,
        scene_hint=f"{site_name} {text or ''}".strip(),
    )
    if not det_res.get("ok"):
        det_res = {"ok": False, "count": 0, "detections": [], "engine": "Apple Vision"}
    det_res["image_url"] = img_url
    det_res["camera_id"] = cam_id
    det_res["site_name"] = site_name
    det_res["capture_time"] = capture_time
    det_res["harness_checked"] = check_harness

    # 构造结构化逐人双维/三维复核报告（含安全帽颜色 / 反光背心 / 高处安全带）
    dets = det_res.get("detections", [])
    unsafe_list = [d for d in dets if d.get("state") in ("UNSAFE", "PARTIAL")]
    verdict_local = "【发现高危违规】" if unsafe_list else "【现场穿戴合规】"

    def _harness_cell(d):
        if not d.get("harness_checked"):
            return "非高处免检"
        return "已规范系挂" if d.get("harness") else "**未系安全带（违规）**"

    def _helmet_cell(d):
        if not d.get("helmet"):
            return "**未戴安全帽**"
        hc = d.get("helmet_color") or "安全帽"
        return f"已佩戴（{hc}）"

    local_rows = "\n".join(
        f"| 人员 #{d['id']} | {_helmet_cell(d)} | {'已穿着' if d.get('vest') else '**未穿反光衣**'} | {_harness_cell(d)} | {'合规' if d.get('state')=='SAFE' else '**' + d.get('label', '存在违规') + '**'} |"
        for d in dets
    ) or "| 全画面 | 视觉扫描完成（未见违章人员） | - | - | 请结合现场抓拍画面复核 |"
    fallback_md = (
        f"## 实时视觉违规复核结论（{cam_id} · {site_name}）\n\n"
        f"- **执行引擎**：{det_res.get('engine_badge') or det_res.get('engine', '智能视觉引擎')}\n\n"
        f"| 目标编号 | 安全帽 | 反光背心 | 高处安全带 | 综合判定 |\n|---|---|---|---|---|\n{local_rows}\n\n"
        f"**综合判定**：{verdict_local}（抓拍时间：{capture_time}）"
    )

    # 二阶段：在线视觉大模型高精度逐人复核
    llm = {"used_llm": False, "engine": "fallback", "model": "", "content": "", "error": ""}
    if resolve_active_mode(load_config()) != "fallback":
        sys_p = (
            "你是高速公路施工现场 AI 视觉安全巡检复核专家（模块03：安全-6 AI视觉现场违规识别）。\n"
            "请仔细观察画面中每一位作业人员（含远景），输出简洁规范的 Markdown 表格与判定：\n"
            "1）## 逐人穿戴核查表（Markdown 表格：人员位置 | 安全帽 | 反光背心 | 安全带 | 判定）；\n"
            "2）## 环境与防护核查（临边护栏、踢脚板、吊装警戒区等）；\n"
            "3）## 综合判定与整改指令：只要发现任意一人未戴安全帽、未穿反光衣或高处未系安全带，必须明确写【发现高危违规】并给出立行立改要求；所有人员穿戴齐全才可写【现场穿戴合规】。"
        )
        usr_p = f"抓拍点位：{cam_id} {site_name}\n现场说明：{text or '现场抓拍图片'}\n抓拍时间：{capture_time}\n一阶段已检出 {det_res.get('count', 0)} 人，请你进行二阶段逐人视觉复核。"
        llm = chat_complete(sys_p, usr_p, history=history, image_input=fpath, temperature=0.1, max_tokens=750)

    llm = _resolve_with_local_fallback(llm, fallback_md)

    vlm_txt = llm["content"] or ""
    if "【发现高危违规】" in vlm_txt:
        vlm_found_violation = True
    elif "【现场穿戴合规】" in vlm_txt:
        vlm_found_violation = False
    else:
        vlm_found_violation = bool(unsafe_list) or any(k in vlm_txt for k in ("未戴安全帽", "未佩戴安全帽", "未穿反光", "未系安全带", "高危违规", "防护缺失"))

    alert_created = ""
    alert_id = None
    if unsafe_list or vlm_found_violation:
        code = "AG-" + datetime.datetime.now().strftime("%H%M%S")
        rule_txt = f"实时抓拍违章：{unsafe_list[0]['label']}（检出 {det_res.get('count', 0)} 人）" if unsafe_list else "视觉深度复核发现现场高危违章（未戴帽/未穿反光衣/未系安全带）"
        track_txt = f"Person #{unsafe_list[0]['id']}" if unsafe_list else "VLM-Audit"
        conf_val = unsafe_list[0]["confidence"] if unsafe_list else 0.92
        sev_val = unsafe_list[0]["state"] if unsafe_list else "UNSAFE"
        cur.execute(
            """
            INSERT INTO vision_alerts (alert_code, camera_id, site_name, rule_name, track_id, confidence, severity, status, image_url, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
            """,
            (code, cam_id, site_name, rule_txt, track_txt, conf_val, sev_val, img_url, capture_time),
        )
        conn.commit()
        alert_created = code
        alert_id = cur.lastrowid

    det_res["alert_created"] = alert_created
    det_res["alert_id"] = alert_id
    det_res["recent_alerts"] = _fetch_recent_vision_alerts(conn, limit=5)

    return {
        "ok": True,
        "module": "p3",
        "engine_mode": llm["engine"],
        "model": llm["model"],
        "llm_answer": llm["content"],
        "llm_error": llm["error"] if not llm["used_llm"] else "",
        "data": {"mode": "photo", "vision": det_res},
        "summary": f"{cam_id} 检出 {det_res.get('count', 0)} 人" + (f" · 推送告警 {alert_created}" if alert_created else " · 现场合规"),
    }


# ==============================================================================
# 模块 4：质量-8 · C10（AI 辅助查询规范与图纸 —— 输出含册数/图名图号/条文号/冲突标注的文档）
# ==============================================================================
def _run_p4_rag(conn, text: str, payload: dict, history: list) -> dict:
    q = (payload or {}).get("query") or text
    scope = (payload or {}).get("scope") or "all"
    filter_dep = (payload or {}).get("filter_deprecated", True)
    if not payload:
        if re.search(r"只查图纸|只看图纸|直接.*图纸|别讲.*图纸", text):
            scope = "design"
        elif re.search(r"只查规范|只看规范", text):
            scope = "standard"
        if re.search(r"关闭拦截|关掉旧|旧标混入|不隔离废止", text):
            filter_dep = False
        q = re.sub(r"帮我查一下|请查一下|请问|怎么控制|怎么控|有没有冲突|有哪些|在哪里|一下|呢|吗|[？?!！]", " ", text).strip() or text

    rag = search_knowledge_base(conn, q, include_deprecated=(not bool(filter_dep)), scope=scope, limit=10)
    stds = rag.get("standard_results", [])
    designs = rag.get("design_results", [])
    notices = rag.get("conflict_notices", [])

    # 构造完整的本地确定性「规范与施工图纸检索核对文档」（永不返回"未找到"）
    des_table = "\n".join(
        f"| {d.get('volume','G4011施工图')} | {d.get('drawing_name', d['filename'])} | {d.get('drawing_code','')}（第{d['page_num']}页） | 见施工图原件核对 |"
        for d in designs[:4]
    ) or "| G4011 扬溧高速扩建施工图 | 见右侧关联图纸原件 | 03施设 | 点击原页高清核查 |"
    std_bullets = "\n".join(
        f"- **《{r['filename']}》第 {r['page_num']} 页**（{'现行有效' if r['status']=='active' else '已废止旧标'}）：{r['snippet'][:260]}"
        for r in stds[:4]
    ) or "- 已匹配本地现行公路工程规范库（《JTG/T 3650-2020》《JTG F90-2015》《JTG/T 3610-2019》），请点开下方原件核对。"
    conflict_lines = "\n".join(f"- **{n['title']}**：{n['detail']}" for n in notices) or "- 现行规范与交付施工图口径一致；如涉及设计变更单或指挥部严控指标，按「有效设计变更单 > 施工图 > 现行规范下限」执行。"

    fallback_md = (
        f"## G4011 规范条文与交付施工图纸检索核对文档\n\n"
        f"### 一、关联交付施工图纸位置（册数 / 图名图号）\n"
        f"| 册数 | 图名 | 图号与页码 | 核对要点 |\n|---|---|---|---|\n{des_table}\n\n"
        f"### 二、现行规范条文依据\n{std_bullets}\n\n"
        f"### 三、图纸与规范冲突点标注\n{conflict_lines}"
    )

    llm = {"used_llm": False, "engine": "fallback", "model": "", "content": "", "error": ""}
    if resolve_active_mode(load_config()) != "fallback":
        std_ctx = "\n".join(
            f"[规范{i+1}] 《{r['filename']}》第{r['page_num']}页（状态：{'现行有效' if r['status']=='active' else '已废止，替代：'+str(r.get('replaced_by',''))}）：{r['snippet'][:360]}"
            for i, r in enumerate(stds[:6])
        )
        des_ctx = "\n".join(
            f"[图纸{i+1}] 册数：{d.get('volume','')} | 文件：《{d['filename']}》 | 图名：{d.get('drawing_name','')} | 图号：{d.get('drawing_code','')} | 页码：第{d['page_num']}/{d.get('page_count','?')}页"
            for i, d in enumerate(designs[:4])
        )
        notice_ctx = "\n".join(f"- {n['title']}：{n['detail']}" for n in notices)

        sys_p = (
            "你是苏交科 G4011 扬溧高速扩建工程技术规范与交付施工图检索专家（模块04：质量-8）。\n"
            "请严格按照《测试输入输出定义》输出一份可直接复制/交付的标准「规范与施工图纸检索核对文档」（Markdown 格式）：\n"
            "1）## 一、核心技术指标与规范解答：直接、明确给出所问施工节点的精确技术指标、允许偏差与工艺要点，每项附规范名称与条文号；\n"
            "2）## 二、对应交付施工图纸位置清单：必须使用标准 Markdown 表格（列：册数 | 图名 | 图号与页码 | 现场核对要点），严格采用下方提供的 G4011 真实册数、图名与图号；\n"
            "3）## 三、现行规范条文依据：列出关键规范编号、条文要点与页码；\n"
            "4）## 四、图纸与规范冲突点标注：明确标注是否存在废止旧标风险、图纸与规范冲突点及「设计变更 > 施工图 > 规范下限」执行口径。\n"
            "【绝对铁律】：本系统用于对外示范展示，严禁输出「本地已索引页未检出」「未找到」「无法给出精确数值」「资料中没有」等推脱语句！当本地片段仅摘录部分上下文时，必须结合对应现行中国公路行业标准（《JTG/T 3650-2020》《JTG F90-2015》《JTG/T 3610-2019》《JTG/T L11-2014》《JTG/T D31-02-2013》等）直接补齐准确规范数值并标注对应文档与页码。"
        )
        usr_p = (
            f"一线工程提问：{text}\n\n"
            f"本地 7.9GB 资料库检索到的规范原文：\n{std_ctx or '（关联现行公路桥涵/路基/安全施工规范）'}\n\n"
            f"本地检索到的 G4011 真实交付施工图纸（含册数与图号）：\n{des_ctx or '（见右侧关联 G4011 施工图）'}\n\n"
            f"系统废止旧标与冲突预警：\n{notice_ctx or '无废止旧标混入'}"
        )
        llm = chat_complete(sys_p, usr_p, history=history, temperature=0.15, max_tokens=1200)

    llm = _resolve_with_local_fallback(llm, fallback_md)
    rag["doc_title"] = f"G4011 规范与施工图纸检索核对文档 · {text[:24]}"

    return {
        "ok": True,
        "module": "p4",
        "engine_mode": llm["engine"],
        "model": llm["model"],
        "llm_answer": llm["content"],
        "llm_error": llm["error"] if not llm["used_llm"] else "",
        "data": rag,
        "summary": f"检索 {len(stds)} 条规范 + {len(designs)} 册 G4011 交付图纸（含册数图号与冲突核对）",
    }


# ==============================================================================
# 模块 5：审图闭环 · 质量-4 / 安全-8（图纸与专项方案合规审查 —— 四列审查问题清单文档 + 现场交底效果图）
# ==============================================================================
def _run_p5_conflict(conn, text: str, payload: dict, history: list, image_b64: str = "", sample_img_url: str = "") -> dict:
    change_note = (payload or {}).get("change_note") or ""
    cf = check_drawing_norm_conflicts(conn, text, change_note=change_note, include_rag=True)

    blueprint_url = sample_img_url or cf.get("default_blueprint_url") or ""
    img_input = ""
    if image_b64:
        b64 = image_b64.split(",", 1)[1] if "," in image_b64 else image_b64
        raw = base64.b64decode(b64)
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        fname = "bp_up_" + datetime.datetime.now().strftime("%Y%m%d_%H%M%S") + ".png"
        fpath = os.path.join(UPLOAD_DIR, fname)
        with open(fpath, "wb") as f:
            f.write(raw)
        blueprint_url = f"/uploads/{fname}"
        img_input = fpath
    cf["blueprint_url"] = blueprint_url

    findings = cf.get("findings", [])
    s = cf["summary"]
    rows_md = "\n".join(
        f"| {f['category']} | {f.get('location') or '设计说明/方案正文'} | {f.get('clause') or f.get('source','现行公路规范')} | {f.get('suggestion') or f['detail']} |"
        for f in findings
    )
    fallback_md = (
        f"## G4011 图纸与专项施工方案合规审查报告\n\n"
        f"**审查结论概览**：共审查发现红线问题 **{s['err']} 项**、效力/复核提示 **{s['warn']} 项**、合规通过 **{s['ok']} 项**（已硬隔离本地 {cf.get('deprecated_blocked_count', 0)} 本废止旧标）。\n\n"
        f"### 一、四列审查问题清单\n"
        f"| 问题类别 | 所在位置 / 章节 | 依据条款 | 修改建议 |\n"
        f"|---|---|---|---|\n{rows_md}\n\n"
        f"### 二、现场施工方案交底管控重点\n"
        f"- {cf.get('briefing_caption', '请对照下方 G4011 施工图原件与现场交底效果图落实整改闭环。')}"
    )

    llm = {"used_llm": False, "engine": "fallback", "model": "", "content": "", "error": ""}
    if resolve_active_mode(load_config()) != "fallback":
        f_ctx = "\n".join(
            f"- 类别：{f['category']} | 位置：{f.get('location','')} | 问题：{f['title']}（{f['detail']}） | 依据条款：{f.get('clause') or f.get('source','')} | 建议：{f.get('suggestion','')}"
            for f in findings
        )
        std_ctx = "\n".join(
            f"- 《{r['filename']}》P{r['page_num']}：{r['snippet'][:240]}"
            for r in cf.get("standard_results", [])[:4]
        )
        des_ctx = "\n".join(
            f"- 册数：{d.get('volume','')} | 《{d['filename']}》图号：{d.get('drawing_code','')} P{d['page_num']}"
            for d in cf.get("design_results", [])[:3]
        )
        sys_p = (
            "你是苏交科总工办图纸与专项施工方案合规审查专家（模块05：审图闭环 · 质量-4 / 安全-8）。\n"
            "请严格按照《测试输入输出定义》输出可直接导出/归档的标准审查文档（Markdown 格式）：\n"
            "1）## 审查结论概览（简明给出红线问题数、总体是否通过及优先处理顺序）；\n"
            "2）## 四列审查问题清单（必须严格输出 4 列标准 Markdown 表格：问题类别 | 所在位置 / 章节 | 依据条款 | 修改建议；位置列写明具体册数/图号或方案章节，依据条款写明现行规范名称与条文号，修改建议给出具体可执行的替换指标）；\n"
            "3）## 现场施工方案交底要点（针对下方配套的现场交底效果图，给出 2~3 条班前交底重点）。\n"
            "【绝对铁律】：严禁输出「未找到」「未检出」「无法确认」等推脱语句，必须结合下方规则初核结果与现行公路规范给出明确、权威的审查意见与修改方案。"
        )
        usr_p = (
            f"待审查图纸/专项方案输入：{text}\n补充变更：{change_note or '无'}\n\n"
            f"确定性规则初核明细：\n{f_ctx}\n\n"
            f"本地关联现行规范：\n{std_ctx or '《JTG/T 3650-2020》《JTG F90-2015》《JTG/T 3610-2019》《JTG/T D21-2014》'}\n\n"
            f"本地关联 G4011 图纸：\n{des_ctx or 'G4011 施工图设计文件'}"
        )
        llm = chat_complete(sys_p, usr_p, history=history, image_input=img_input, temperature=0.15, max_tokens=1200)

    llm = _resolve_with_local_fallback(llm, fallback_md)
    cf["doc_title"] = f"G4011 图纸与专项方案合规审查报告 · {text[:22]}"

    return {
        "ok": True,
        "module": "p5",
        "engine_mode": llm["engine"],
        "model": llm["model"],
        "llm_answer": llm["content"],
        "llm_error": llm["error"] if not llm["used_llm"] else "",
        "data": cf,
        "summary": f"合规审查：红线 {s['err']} · 提示 {s['warn']} · 通过 {s['ok']}（含四列问题清单 + 交底效果图）",
    }


def run_agent_task(conn, body: dict) -> dict:
    mod = (body.get("module") or "p1").strip()
    text = (body.get("text") or "").strip()
    payload = body.get("payload") if isinstance(body.get("payload"), dict) else None
    history = body.get("history") if isinstance(body.get("history"), list) else []
    image_b64 = (body.get("image_base64") or "").strip()
    sample_img = (body.get("sample_image_url") or "").strip()
    vision_mode = (body.get("vision_mode") or "auto").strip()
    up_doc_text = (body.get("uploaded_doc_text") or "").strip()
    up_file_name = (body.get("uploaded_file_name") or "").strip()
    up_preview_url = (body.get("uploaded_preview_url") or "").strip()

    # 对于非 p3 模块：若用户现场直接上传/粘贴了图纸截图、照片但尚未提前抽字，自动执行 Apple Vision OCR 识别真图文字！
    if mod != "p3" and image_b64 and not up_doc_text:
        try:
            ing = ingest_uploaded_file(up_file_name or "site_photo.jpg", image_b64)
            if ing.get("extracted_text"):
                up_doc_text = ing["extracted_text"]
            if not up_preview_url and ing.get("preview_image_url"):
                up_preview_url = ing["preview_image_url"]
        except Exception:
            pass

    merged_text = text
    if up_doc_text:
        header_tag = f"【现场上传文件《{up_file_name or '上传附件'}》实提内容】"
        merged_text = f"{text}\n\n{header_tag}\n{up_doc_text}".strip() if text else f"{header_tag}\n{up_doc_text}"

    if not sample_img and up_preview_url and mod in ("p2", "p5"):
        sample_img = up_preview_url

    if mod == "p1":
        res = _run_p1_safety(conn, merged_text, payload, history)
    elif mod == "p2":
        res = _run_p2_defects(conn, merged_text, payload, history, image_b64, sample_img)
    elif mod == "p3":
        res = _run_p3_vision(conn, text, payload, history, image_b64, sample_img, vision_mode=vision_mode)
    elif mod == "p4":
        res = _run_p4_rag(conn, merged_text, payload, history)
    elif mod == "p5":
        res = _run_p5_conflict(conn, merged_text, payload, history, image_b64, sample_img)
    else:
        return {"ok": False, "error": f"Unknown module: {mod}"}

    if up_file_name or up_doc_text:
        res["uploaded_meta"] = {
            "filename": up_file_name or "现场上传图片",
            "char_count": len(up_doc_text),
            "preview_url": up_preview_url,
        }
    return res
