"""
模块 01（安全交底）三风格 × 五版本视频库清单引擎：
动态扫描 data/generated_videos/ 下的真实 MP4 与关键帧封面，
实时返回就绪状态、文件大小、播放地址与智能推荐默认切片。
"""
import json
import os
import re

PLATFORM_ROOT = os.environ.get(
    "PLATFORM_ROOT",
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
)
VIDEOS_DIR = os.path.join(PLATFORM_ROOT, "data", "generated_videos")
POSTERS_DIR = os.path.join(VIDEOS_DIR, "posters")
ENHANCED_META_PATH = os.path.join(VIDEOS_DIR, "enhanced_meta.json")

STYLES = [
    {
        "id": "realistic",
        "name": "真人化实景",
        "short": "真人化",
        "desc": "中国高速工地纪录片实拍质感 · 班前会最直观",
        "badge": "实景纪录片",
    },
    {
        "id": "stickman",
        "name": "火柴人警示",
        "short": "火柴人",
        "desc": "浅米白极简手绘 · 左红叉违章 vs 右绿勾规范",
        "badge": "正反强对比",
    },
    {
        "id": "animation",
        "name": "3D 动画演示",
        "short": "3D 动画",
        "desc": "BIM 透明剖面与规范数值透视科普",
        "badge": "工程科普 3D",
    },
]

VERSIONS = [
    {
        "id": "v1",
        "code": "V1",
        "short": "V1 高处作业",
        "title": "高处作业｜26m 盘扣支架防坠落",
        "site": "丹徒枢纽 E 匝道桥 26m 现浇盘扣支架",
        "norm": "JTG F90-2015 §5.7 / §5.9",
        "template_id": "high_scaffold",
    },
    {
        "id": "v2",
        "code": "V2",
        "short": "V2 起重吊装",
        "title": "起重吊装｜警戒隔离与 25cm 试吊",
        "site": "上党互通 C 匝道汽车吊预制梁吊装区",
        "norm": "JTG F90-2015 §6.3 十不吊",
        "template_id": "crane_lift",
    },
    {
        "id": "v3",
        "code": "V3",
        "short": "V3 有限空间",
        "title": "有限空间｜谷阳地道箱室通风测气",
        "site": "谷阳服务区下穿地道 / 箱涵有限空间",
        "norm": "JTG F90-2015 先通风再检测后作业",
        "template_id": "confined_space",
    },
    {
        "id": "v4",
        "code": "V4",
        "short": "V4 临时用电",
        "title": "临时用电｜三级配电一机一闸一漏一箱",
        "site": "G4011 全线施工现场临时配电区",
        "norm": "JGJ 46 / JTG F90-2015 §4.6",
        "template_id": "temp_electric",
    },
    {
        "id": "v5",
        "code": "V5",
        "short": "V5 改扩建保通",
        "title": "改扩建保通｜临边导改与防撞水马隔离",
        "site": "G4011 扬溧高速四改八通车保通段",
        "norm": "JTG H30 / JTG F90-2015 保通安全",
        "template_id": "traffic_diversion",
    },
]

_FILE_PREFIX = {
    "realistic": "real",
    "stickman": "stick",
    "animation": "anim",
}

_SOURCE_HINT = {
    ("realistic", "v1"): "LibTV 生成中（Seedance 2.5 · 480P）",
    ("realistic", "v2"): "LibTV 生成中（Seedance 2.5 · 480P）",
    ("animation", "v1"): "LibTV 生成中（Seedance 2.5 · 480P）",
    ("animation", "v2"): "LibTV 生成中（Seedance 2.5 · 480P）",
}


def _load_enhanced_meta() -> dict:
    if not os.path.isfile(ENHANCED_META_PATH):
        return {}
    try:
        with open(ENHANCED_META_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def build_video_library() -> dict:
    items = []
    style_counts = {s["id"]: {"ready": 0, "total": len(VERSIONS)} for s in STYLES}
    ready_total = 0
    enh_meta = _load_enhanced_meta()

    for st in STYLES:
        sid = st["id"]
        pref = _FILE_PREFIX[sid]
        for ver in VERSIONS:
            vid = ver["id"]
            fname = f"{pref}_{vid}.mp4"
            fpath = os.path.join(VIDEOS_DIR, fname)
            ready = os.path.isfile(fpath) and os.path.getsize(fpath) > 50_000
            size_mb = round(os.path.getsize(fpath) / (1024 * 1024), 2) if ready else 0.0
            ver_ts = int(os.path.getmtime(fpath)) if ready else 0
            em = enh_meta.get(fname) or {}

            poster_name = f"{pref}_{vid}.jpg"
            poster_path = os.path.join(POSTERS_DIR, poster_name)
            poster_url = f"/generated-videos/posters/{poster_name}" if os.path.isfile(poster_path) else ""

            if ready:
                ready_total += 1
                style_counts[sid]["ready"] += 1

            res_label = em.get("resolution_label") or "480P · 16:9"
            audio_label = em.get("audio_label") or "原生中文安全配音"
            source_label = em.get("source_label") or ("LibTV · Seedance 2.5" if ready else _SOURCE_HINT.get((sid, vid), "待生成"))

            items.append({
                "key": f"{sid}_{vid}",
                "style": sid,
                "style_name": st["name"],
                "version": vid,
                "code": ver["code"],
                "short": ver["short"],
                "title": f"{st['short']} · {ver['title']}",
                "scene_title": ver["title"],
                "site": ver["site"],
                "norm": ver["norm"],
                "template_id": ver["template_id"],
                "ready": ready,
                "filename": fname,
                "video_url": f"/generated-videos/{fname}?v={ver_ts}" if ready else "",
                "poster_url": poster_url,
                "size_mb": size_mb,
                "duration_sec": em.get("duration_sec") or 8,
                "resolution": res_label,
                "audio": audio_label,
                "enhanced": bool(em.get("upscaled")),
                "source": source_label,
            })

    styles_out = []
    for st in STYLES:
        sc = style_counts[st["id"]]
        styles_out.append({**st, "ready_count": sc["ready"], "total_count": sc["total"]})

    return {
        "ready_count": ready_total,
        "total_count": len(items),
        "styles": styles_out,
        "versions": VERSIONS,
        "items": items,
    }


def pick_default_clip(library: dict, text: str = "", template_id: str = "") -> dict:
    """根据用户对话意图与当前成片状态，推荐最匹配且已就绪的 (style, version)。"""
    t = text or ""

    # 1. 识别版本 V1-V5（优先按明确 template_id 或文本关键词精准锁定单个对应主题）
    if template_id == "temp_electric" or re.search(r"临时用电|配电箱|漏保|一机一闸|触电|电工|拉闸", t):
        ver = "v4"
    elif template_id == "traffic_diversion" or re.search(r"保通|交通导改|水马|锥桶|跨道|通车|改扩建|拼宽", t):
        ver = "v5"
    elif template_id == "confined_space" or re.search(r"有限空间|地道|箱室|通风|气体|刷漆|下洞|下井", t):
        ver = "v3"
    elif template_id == "crane_lift" or re.search(r"吊装|汽车吊|起吊|大梁|司索|试吊", t):
        ver = "v2"
    else:
        ver = "v1"

    # 2. 识别偏好风格
    if re.search(r"火柴人|漫画|简笔", t):
        pref_style = "stickman"
    elif re.search(r"动画|3D|三维|科普|BIM", t, re.IGNORECASE):
        pref_style = "animation"
    elif re.search(r"真人|实拍|实景|纪录片", t):
        pref_style = "realistic"
    else:
        pref_style = "realistic"

    by_key = {item["key"]: item for item in library.get("items", [])}

    # 优先精确命中且已就绪
    exact = by_key.get(f"{pref_style}_{ver}")
    if exact and exact["ready"]:
        return {"style": pref_style, "version": ver}

    # 若当前风格该版本仍在排队，但火柴人/其它风格同版本已就绪，优先落到同版本已成片视频以便即刻播放
    for alt_style in ("stickman", "realistic", "animation"):
        cand = by_key.get(f"{alt_style}_{ver}")
        if cand and cand["ready"]:
            return {"style": alt_style, "version": ver}

    # 兜底返回第一条已就绪影片
    for item in library.get("items", []):
        if item["ready"]:
            return {"style": item["style"], "version": item["version"]}

    return {"style": pref_style, "version": ver}
