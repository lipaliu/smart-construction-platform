"""
质量-8：基于本地 7.9GB 资料 SQLite FTS5 + 元数据硬过滤 + 废止拦截 + 视觉原页渲染的混合检索引擎
"""
import json
import os
import re
import sqlite3
import subprocess

PLATFORM_ROOT = os.environ.get(
    "PLATFORM_ROOT",
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
)


def _resolve_source_root() -> str:
    env_src = os.environ.get("SOURCE_ROOT")
    if env_src:
        return env_src
    for candidate in (
        os.path.join(PLATFORM_ROOT, "data", "AI审图资料"),
        os.path.join(os.path.dirname(PLATFORM_ROOT), "AI审图资料"),
        os.path.expanduser("~/Downloads/AI审图资料"),
    ):
        if os.path.exists(candidate):
            return os.path.realpath(candidate)
    return os.path.join(PLATFORM_ROOT, "data", "AI审图资料")


SOURCE_ROOT = _resolve_source_root()
PDF_ENGINE = os.path.join(PLATFORM_ROOT, "tools", "bin", "pdf_engine")
PAGE_CACHE_DIR = os.path.join(PLATFORM_ROOT, "data", "page_cache")

# 工程口语 -> 专业术语扩展词典
SYNONYM_MAP = {
    "0号块": ["箱梁", "钢筋", "墩顶"],
    "脚手架": ["脚手架", "支架", "扣件", "钢管"],
    "支架": ["支架", "脚手架", "盘扣", "预压"],
    "压碎": ["压碎", "粗集料", "碎石"],
    "拼接": ["拼接", "拓宽", "台阶", "改扩建"],
    "软基": ["软土", "搅拌桩", "地基"],
    "护栏": ["护栏", "临边", "防护"],
    "互通": ["互通", "匝道", "立体交叉", "变速车道"],
    "油罐": ["储油罐", "防火间距", "接地"],
}


def cjk_query_tokens(query: str):
    """提取用于 FTS5 MATCH 的中英文关键 token"""
    tokens = []
    # 英文数字桩号标准号
    for m in re.finditer(r"[A-Za-z0-9]+(?:[./+\-_][A-Za-z0-9]+)*", query):
        tok = m.group(0).lower()
        if len(tok) >= 2 or tok.isdigit():
            tokens.append(tok)
    # 中文 bigram
    stop_words = {"什么", "多少", "怎么", "要求", "规定", "如何", "是否", "有无", "可以", "请问", "一下", "以及", "还是", "或者"}
    for seg in re.findall(r"[\u4e00-\u9fff]+", query):
        if len(seg) == 1:
            tokens.append(seg)
        elif len(seg) == 2:
            if seg not in stop_words:
                tokens.append(seg)
        else:
            for i in range(len(seg) - 1):
                bg = seg[i:i+2]
                if bg not in stop_words:
                    tokens.append(bg)
    # 扩展同义词
    extra = []
    for k, vals in SYNONYM_MAP.items():
        if k in query:
            for v in vals:
                if len(v) >= 2:
                    extra.append(v[:2])
    # 去重保序
    seen = set()
    final = []
    for t in tokens + extra:
        if t not in seen:
            seen.add(t)
            final.append(t)
    return final[:14]


def make_snippet(text: str, query_tokens: list, max_len: int = 360) -> str:
    if not text:
        return ""
    clean = re.sub(r"\s+", " ", text).strip()
    best_pos = 0
    for tok in query_tokens:
        idx = clean.lower().find(tok.lower())
        if idx >= 0:
            best_pos = max(0, idx - 60)
            break
    frag = clean[best_pos:best_pos + max_len]
    if best_pos > 0:
        frag = "..." + frag
    if best_pos + max_len < len(clean):
        frag += "..."
    return frag


def search_knowledge_base(conn: sqlite3.Connection, query: str, include_deprecated: bool = False, scope: str = "all", limit: int = 12):
    q = (query or "").strip()
    if not q:
        return {"query": "", "results": [], "blocked_deprecated_count": 0, "conflict_notices": [], "tokens": []}

    tokens = cjk_query_tokens(q)
    if not tokens:
        return {"query": q, "results": [], "blocked_deprecated_count": 0, "conflict_notices": [], "tokens": []}

    fts_expr = " OR ".join(f'"{t.replace(chr(34), "")}"' for t in tokens)

    where_clauses = ["doc_pages_fts MATCH ?"]
    params = [fts_expr]

    if not include_deprecated:
        where_clauses.append("d.status = 'active'")
    if scope == "design":
        where_clauses.append("d.category = '工程设计成果'")
    elif scope in ("standard", "standards"):
        where_clauses.append("d.category = '规范标准库'")

    sql = f"""
        SELECT
            d.id, d.filename, d.rel_path, d.category, d.sub_category,
            d.std_code, d.status, d.replaced_by, d.size_mb, d.page_count,
            doc_pages_fts.page_num,
            COALESCE(p.content, '') AS page_text,
            bm25(doc_pages_fts, 2.0, 1.0) AS rank_score
        FROM doc_pages_fts
        JOIN documents d ON d.id = doc_pages_fts.doc_id
        LEFT JOIN doc_pages p ON p.doc_id = doc_pages_fts.doc_id AND p.page_num = doc_pages_fts.page_num
        WHERE {' AND '.join(where_clauses)}
        ORDER BY (CASE WHEN doc_pages_fts.page_num > 0 THEN 0 ELSE 1 END), rank_score ASC
        LIMIT ?
    """
    params.append(limit * 3)
    cur = conn.cursor()
    rows = cur.execute(sql, params).fetchall()

    # 统计如果不过滤废止标，会被召回多少条废止记录（用于前端直观展示“本次拦截了多少条过期旧标”）
    blocked_dep_rows = cur.execute("""
        SELECT DISTINCT d.filename, d.replaced_by
        FROM doc_pages_fts
        JOIN documents d ON d.id = doc_pages_fts.doc_id
        WHERE doc_pages_fts MATCH ? AND d.status = 'deprecated'
        LIMIT 8
    """, (fts_expr,)).fetchall()

    # 对同一文档只保留得分最高的 2 页，保证结果多样性
    doc_hit_cnt = {}
    results = []
    for r in rows:
        doc_id = r[0]
        if doc_hit_cnt.get(doc_id, 0) >= 2:
            continue
        doc_hit_cnt[doc_id] = doc_hit_cnt.get(doc_id, 0) + 1
        page_num = r[10]
        page_text = r[11]
        snippet = make_snippet(page_text, tokens) if page_num > 0 else f"【文件级命中】{r[4]} / {r[1]}（总页数：{r[9] or '待按需渲染'}，支持点击直接预览原页）"
        # 粗略计算匹配关键词数量作为可读相关度
        match_hits = sum(1 for t in tokens if t in (r[1] + " " + page_text).lower())
        relevance = min(99, 55 + match_hits * 7)
        results.append({
            "doc_id": doc_id,
            "filename": r[1],
            "rel_path": r[2],
            "category": r[3],
            "sub_category": r[4],
            "std_code": r[5],
            "status": r[6],
            "replaced_by": r[7],
            "size_mb": r[8],
            "page_count": r[9],
            "page_num": page_num if page_num > 0 else 1,
            "is_page_match": page_num > 0,
            "snippet": snippet,
            "relevance": relevance,
        })
        if len(results) >= limit:
            break

    # 跨文件版本与规范冲突提示
    conflict_notices = []
    if not include_deprecated and blocked_dep_rows:
        sample_names = [f"{x[0]}（现行替代：{x[1]}）" for x in blocked_dep_rows[:3]]
        conflict_notices.append({
            "level": "info",
            "title": f"废止标准硬过滤已生效：本次自动拦截 {len(blocked_dep_rows)} 本相关废止旧标",
            "detail": "；".join(sample_names)
        })
    if any(k in q for k in ["质检", "评定", "允许偏差", "F80", "土建"]):
        conflict_notices.append({
            "level": "warn",
            "title": "本地规范库缺口预警：缺少现行《JTG F80/1-2017 公路工程质量检验评定标准第一册(土建工程)》",
            "detail": "实测本地规范库仅存 2004 废止版《JTG F801-2004》，建议补充现行 2017 版 PDF 入库后再用于最终分项评定。"
        })
    if any(k in q for k in ["台阶", "拼接", "拓宽", "路基"]):
        conflict_notices.append({
            "level": "warn",
            "title": "跨文件效力优先级提醒：施工图专用要求 / 设计变更单 > 现行通用规范下限",
            "detail": "现行《JTG/T 3610-2019》规定拼接台阶宽不宜小于 1.0m；若 G4011 软基拓宽段设计变更单提高至 1.5m 或增铺土工格栅，现场质检必须按更高标准变更单执行。"
        })

    # 构造双通道结果：保证“施工图纸”与“规范标准”互不挤压
    design_results = []
    standard_results = []
    for r in results:
        if r["category"] in ("工程设计成果", "审图交付物"):
            design_results.append(r)
        else:
            standard_results.append(r)

    # 若 scope=all 且施工图纸通道少于 3 条，单独补充召回最相关 G4011 施工图（优先具体图纸页而非封面）
    if scope in ("all", "design") and len(design_results) < 4:
        existing_design_ids = {x["doc_id"] for x in design_results}
        d_rows = cur.execute("""
            SELECT
                d.id, d.filename, d.rel_path, d.category, d.sub_category,
                d.std_code, d.status, d.replaced_by, d.size_mb, d.page_count,
                doc_pages_fts.page_num, COALESCE(p.content, '') AS page_text
            FROM doc_pages_fts
            JOIN documents d ON d.id = doc_pages_fts.doc_id
            LEFT JOIN doc_pages p ON p.doc_id = doc_pages_fts.doc_id AND p.page_num = doc_pages_fts.page_num
            WHERE doc_pages_fts MATCH ? AND d.status = 'active' AND d.category = '工程设计成果'
            ORDER BY (CASE WHEN doc_pages_fts.page_num >= 3 THEN 0 ELSE 1 END), bm25(doc_pages_fts, 2.0, 1.0) ASC
            LIMIT 12
        """, (fts_expr,)).fetchall()
        # 如果按词未命中（比如纯规范词“压碎指标”），按专业关键词兜底推荐 G4011 核心施工图
        if not d_rows:
            fallback_kw = "桥梁" if any(k in q for k in ["碎石", "混凝土", "压碎", "箱梁", "钢筋", "脚手架", "支架", "桥"]) else (
                "路基" if any(k in q for k in ["路基", "台阶", "软土", "搅拌桩", "拼接", "拓宽"]) else "互通"
            )
            d_rows = cur.execute("""
                SELECT id, filename, rel_path, category, sub_category, std_code, status, replaced_by, size_mb, page_count, 5, ''
                FROM documents
                WHERE status='active' AND category='工程设计成果' AND sub_category='03施设' AND filename LIKE ?
                ORDER BY size_mb DESC LIMIT 4
            """, (f"%{fallback_kw}%",)).fetchall()

        for dr in d_rows:
            if dr[0] in existing_design_ids:
                continue
            existing_design_ids.add(dr[0])
            # 对于施工图，若仅命中第1页封面，自动建议跳转到第5页（通常为真实构造图/平面图）方便看图
            raw_p = dr[10] if dr[10] and dr[10] > 0 else 5
            preview_p = 5 if (raw_p == 1 and (dr[9] or 0) >= 6) else raw_p
            snippet = make_snippet(dr[11], tokens) if dr[11] else f"【关联施工图】G4011 扬溧高速 {dr[4]} / {dr[1]}（点击直接高清查看第 {preview_p} 页工程图纸）"
            design_results.append({
                "doc_id": dr[0],
                "filename": dr[1],
                "rel_path": dr[2],
                "category": dr[3],
                "sub_category": dr[4],
                "std_code": dr[5],
                "status": dr[6],
                "replaced_by": dr[7],
                "size_mb": dr[8],
                "page_count": dr[9],
                "page_num": preview_p,
                "is_page_match": dr[10] > 0,
                "snippet": snippet,
                "relevance": 84,
            })
            if len(design_results) >= 4:
                break

    # 确保施工图纸预览优先落在真实 CAD 图形页（避开第 1~5 页封面/目录文字页），并补齐真实册数与图名图号（取自 7.9GB 施工图原件目录）
    DESIGN_GRAPHIC_PAGES = {
        29: 12,   # 16 丹徒枢纽E匝道桥 -> 箱梁一般构造图
        30: 15,   # 17 丹徒枢纽M匝道1号桥1 -> 桥型布置图(立面+平面)
        18: 120,  # 05 路基、特殊路基 -> 特殊路基处理平面布桩图
        17: 10,   # 04 横断面图 -> 路基横断面设计图
        25: 15,   # 12 上党互通 -> 纵断面图(主线右幅)
        24: 60,   # 11 镇江南互通 -> 匝道连接部标高数据图
        21: 70,   # 08 桥梁说明与大桥 -> 桥墩一般构造图
        16: 45,   # 03 路基说明及设计 -> 新旧路基衔接设计图/技术指标表
    }
    DESIGN_CATALOG_META = {
        14: ("第一册 第一分册", "总体说明与路线平纵面设计图", "S1-1 / S2-1"),
        16: ("第二册 第一分册", "路基设计说明与新旧路基衔接工程设计图", "S3-1 / S3-7"),
        17: ("第二册 第二分册", "路基横断面设计图", "S3-4 / S3-9"),
        18: ("第二册 第三分册", "特殊路基设计图及水泥搅拌桩平面布桩图", "S3-23 / S3-24"),
        20: ("第二册 第五分册", "路面结构与路基排水设计图", "S3-30 / S3-32"),
        21: ("第三册 第一分册", "桥梁设计说明、龚家湾大桥箱梁及支座垫石构造图", "S4-1 / S4-3"),
        23: ("第三册 第三分册", "上党C匝道顶升、更换支座及护栏提升施工图", "S4-10"),
        24: ("第四册 第一分册", "镇江南互通式立体交叉平面/纵断面及匝道连接部标高图", "S6-3 / S6-4-2"),
        25: ("第四册 第二分册", "上党互通式立体交叉平面/直线曲线及转角表/纵断面图", "S6-5-1 / S6-5-5"),
        26: ("第四册 第三分册", "丹徒枢纽路线平纵及路基设计表", "S6-7"),
        28: ("第四册 第五分册", "丹徒枢纽主线桥上部构造与墩台设计图", "S6-8"),
        29: ("第四册 第六分册", "丹徒枢纽E匝道桥第1联箱梁一般构造与普通钢筋构造图", "S6-9-3 / S6-9-6"),
        30: ("第四册 第七分册", "丹徒枢纽M匝道1号桥桥型布置与钢箱梁指导性施工步骤图", "S6-10-3 / S6-10-6"),
        31: ("第四册 第八分册", "丹徒枢纽M匝道1号桥下部构造与墩台配筋图", "S6-10-8"),
        35: ("第四册 第十二分册", "谷阳服务区下穿地道主体结构与防排水设计图", "S6-14-3"),
        36: ("第五册", "临时保通道路、作业区临时安全设施平面布置与施工组织设计", "S8 / S11"),
    }
    for dr in design_results:
        did = dr.get("doc_id")
        if did in DESIGN_GRAPHIC_PAGES and (dr.get("page_num") or 1) <= 5:
            dr["page_num"] = DESIGN_GRAPHIC_PAGES[did]
        meta = DESIGN_CATALOG_META.get(did)
        if meta:
            dr["volume"] = meta[0]
            dr["drawing_name"] = meta[1]
            dr["drawing_code"] = meta[2]
        else:
            dr["volume"] = dr.get("sub_category") or "G4011 施工图设计"
            dr["drawing_name"] = dr.get("filename", "").replace(".pdf", "")
            dr["drawing_code"] = f"P{dr.get('page_num', 1)}"

    # 若 scope=all/standard 且规范通道少于 3 条，补充召回相关现行规范
    if scope in ("all", "standard", "standards") and len(standard_results) < 3:
        existing_std_ids = {x["doc_id"] for x in standard_results}
        s_rows = cur.execute("""
            SELECT
                d.id, d.filename, d.rel_path, d.category, d.sub_category,
                d.std_code, d.status, d.replaced_by, d.size_mb, d.page_count,
                doc_pages_fts.page_num, COALESCE(p.content, '') AS page_text
            FROM doc_pages_fts
            JOIN documents d ON d.id = doc_pages_fts.doc_id
            LEFT JOIN doc_pages p ON p.doc_id = doc_pages_fts.doc_id AND p.page_num = doc_pages_fts.page_num
            WHERE doc_pages_fts MATCH ? AND d.category = '规范标准库' AND (? = 1 OR d.status = 'active')
            ORDER BY (CASE WHEN doc_pages_fts.page_num > 0 THEN 0 ELSE 1 END), bm25(doc_pages_fts, 2.0, 1.0) ASC
            LIMIT 8
        """, (fts_expr, 1 if include_deprecated else 0)).fetchall()
        for sr in s_rows:
            if sr[0] in existing_std_ids:
                continue
            existing_std_ids.add(sr[0])
            pnum = sr[10] if sr[10] > 0 else 1
            standard_results.append({
                "doc_id": sr[0],
                "filename": sr[1],
                "rel_path": sr[2],
                "category": sr[3],
                "sub_category": sr[4],
                "std_code": sr[5],
                "status": sr[6],
                "replaced_by": sr[7],
                "size_mb": sr[8],
                "page_count": sr[9],
                "page_num": pnum,
                "is_page_match": sr[10] > 0,
                "snippet": make_snippet(sr[11], tokens) if sr[11] else f"【现行规范】{sr[1]}",
                "relevance": 82,
            })
            if len(standard_results) >= 4:
                break

    return {
        "query": q,
        "tokens": tokens,
        "include_deprecated": include_deprecated,
        "scope": scope,
        "total": len(results),
        "blocked_deprecated_count": len(blocked_dep_rows),
        "blocked_deprecated_samples": [{"filename": x[0], "replaced_by": x[1]} for x in blocked_dep_rows[:5]],
        "conflict_notices": conflict_notices,
        "results": results,
        "design_results": design_results,
        "standard_results": standard_results,
    }


def render_pdf_page(conn: sqlite3.Connection, doc_id: int, page_num: int):
    cur = conn.cursor()
    row = cur.execute("SELECT rel_path, filename, page_count FROM documents WHERE id=?", (doc_id,)).fetchone()
    if not row:
        return {"error": "Document not found"}
    full_path = os.path.join(SOURCE_ROOT, row[0])
    if not os.path.exists(full_path) or not full_path.lower().endswith(".pdf"):
        return {"error": "Only PDF files support page rendering"}

    p = max(1, int(page_num))
    os.makedirs(PAGE_CACHE_DIR, exist_ok=True)
    cache_name = f"doc_{doc_id}_p{p}.png"
    cache_path = os.path.join(PAGE_CACHE_DIR, cache_name)

    page_count = row[2] or 0
    if not os.path.exists(cache_path):
        res = subprocess.run([PDF_ENGINE, "render", full_path, str(p), cache_path, "1.8"], capture_output=True, text=True, timeout=30)
        if res.returncode != 0:
            return {"error": "PDF render failed", "detail": res.stderr}
        meta = json.loads(res.stdout)
        page_count = meta.get("page_count", page_count)
        if page_count and not row[2]:
            cur.execute("UPDATE documents SET page_count=? WHERE id=?", (page_count, doc_id))
            conn.commit()
    elif page_count == 0:
        # 获取总页数
        res = subprocess.run([PDF_ENGINE, "extract", full_path, "1"], capture_output=True, text=True, timeout=15)
        if res.returncode == 0:
            page_count = json.loads(res.stdout).get("page_count", 1)

    return {
        "ok": True,
        "doc_id": doc_id,
        "filename": row[1],
        "rel_path": row[0],
        "page": p,
        "page_count": page_count,
        "image_url": f"/cache/{cache_name}"
    }


def ocr_compare_pdf_page(conn: sqlite3.Connection, doc_id: int, page_num: int):
    cur = conn.cursor()
    row = cur.execute("SELECT rel_path, filename FROM documents WHERE id=?", (doc_id,)).fetchone()
    if not row:
        return {"error": "Document not found"}
    full_path = os.path.join(SOURCE_ROOT, row[0])
    if not os.path.exists(full_path) or not full_path.lower().endswith(".pdf"):
        return {"error": "PDF not found"}

    res = subprocess.run([PDF_ENGINE, "ocr", full_path, str(max(1, int(page_num)))], capture_output=True, text=True, timeout=45)
    if res.returncode != 0:
        return {"error": "Vision OCR failed", "detail": res.stderr}
    data = json.loads(res.stdout)
    data["filename"] = row[1]
    data["doc_id"] = doc_id
    return data
