#!/usr/bin/env python3
"""
智能建造 AI 五大应用本地平台 —— 7.9GB 本地资料治理与 SQLite FTS5 知识库构建脚本
"""
import json
import os
import re
import sqlite3
import subprocess
import time
import zipfile
import xml.etree.ElementTree as ET

PLATFORM_ROOT = os.environ.get(
    "PLATFORM_ROOT",
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
)
SOURCE_ROOT = os.environ.get(
    "SOURCE_ROOT",
    os.path.realpath(os.path.join(PLATFORM_ROOT, "data", "AI审图资料")),
)
DB_PATH = os.path.join(PLATFORM_ROOT, "data", "smart_construction.db")
PDF_ENGINE = os.path.join(PLATFORM_ROOT, "tools", "bin", "pdf_engine")

# 重点需要抽取页级全文索引的核心本地真实 PDF（兼顾现行规范、G4011核心施工图及3本废止对比样本）
PRIORITY_EXTRACT_SPECS = [
    # 核心现行规范（抽取更多页以覆盖高频条文）
    ("JTG F90-2015 公路工程施工安全技术规范.pdf", 80),
    ("JTT 1516-2024 公路工程脚手架与支架施工安全技术规程.pdf", 60),
    ("JTT 1508-2024 公路工程施工现场安全防护技术要求.pdf", 50),
    ("JTT 1498-2024 公路工程施工安全监测与预警系统技术要求.pdf", 40),
    ("JTGT 3650-2020 公路桥涵施工技术规范.pdf", 90),
    ("JTGT 3610-2019 公路路基施工技术规范.pdf", 70),
    ("JTGT D21-2014 公路立体交叉设计细则.pdf", 80),
    ("JTG D20-2017 公路路线设计规范.pdf", 60),
    ("JTG B01-2014 公路工程技术标准.pdf", 60),
    ("JTGT D31-02-2013 公路软土地基路堤设计与施工技术细则.pdf", 50),
    ("DB32 T 2283-2024 公路工程水泥搅拌桩成桩质量检测规程.pdf", 40),
    ("JTG 5120-2021 公路桥涵养护规范.pdf", 40),
    ("JTGT L11-2014 高速公路改扩建设计细则.pdf", 50),
    # 故意抽取 3 本代表性废止规范，用于在模块4开关“废止标过滤”时演示真实拦截效果
    ("JTJ 041-2000 公路桥涵施工技术规范 （废止）.pdf", 35),
    ("JTG F10-2006 公路路基施工技术规范 （废止）.pdf", 35),
    ("JTJ 076-1995 公路工程施工安全技术规程（废止）.pdf", 35),
    ("JTG F801-2004 公路工程质量检验评定标准第一册(土建工程)  （废止）.pdf", 35),
    # 核心 G4011 施工图设计文件（抽取目录、设计说明与关键图表页）
    ("01 说明、路线 第一册 第一分册.pdf", 35),
    ("03 路基说明及设计 第二册 第一分册.pdf", 30),
    ("05 路基、特殊路基 第二册 第三分册.pdf", 20),
    ("08 桥梁说明、龚家湾大桥、长山灌渠中桥、徐吴中桥、小金河大桥、涵洞 第三册 第一分册.pdf", 30),
    ("10 河道补偿、维修加固、站岗支线上跨顶升、上党C匝道顶升、更换支座、护栏提升 第三册 第三分册.pdf", 25),
    ("11 镇江南互通、嶂山中桥 第四册 第一分册.pdf", 25),
    ("12 上党互通 第四册 第二分册.pdf", 30),
    ("13 丹徒枢纽路线、路基表 第四册 第三分册.pdf", 25),
    ("16 丹徒枢纽E匝道桥 第四册 第六分册.pdf", 25),
    ("17 丹徒枢纽M匝道1号桥1 第四册 第七分册.pdf", 20),
    ("22 谷阳服务区下穿地道 第四册 第十二分册.pdf", 20),
    ("23 绿化、其他工程、施工组织 第五册.pdf", 30),
]

DEPRECATED_REPLACEMENT_MAP = {
    "JTJ 041-2000": "JTG/T 3650-2020 公路桥涵施工技术规范",
    "JTG/T F50-2011": "JTG/T 3650-2020 公路桥涵施工技术规范",
    "JTG F10-2006": "JTG/T 3610-2019 公路路基施工技术规范",
    "JTJ 076-1995": "JTG F90-2015 公路工程施工安全技术规范",
    "JTG D20-2006": "JTG D20-2017 公路路线设计规范",
    "JTG B01-2003": "JTG B01-2014 公路工程技术标准",
    "JTG D30-2004": "JTG D30-2015 公路路基设计规范",
    "JTG D60-2004": "JTG D60-2015 公路桥涵设计通用规范",
    "JTG D81-2006": "JTG D81-2017 公路交通安全设施设计规范",
    "JTG H30-2004": "JTG H30-2015 公路养护安全作业规程",
    "JTG F801-2004": "JTG F80/1-2017 公路工程质量检验评定标准（⚠️ 本地库缺失，需补充）",
    "JTG F802-2004": "JTG 2182-2020 公路工程质量检验评定标准第二册机电工程",
}


def cjk_tokenize(text: str) -> str:
    """将中文字符转为单字+双字 bigram，同时完整保留英文、数字、小数、桩号(K30+030)和标准号"""
    if not text:
        return ""
    tokens = []
    # 1. 保留完整非空白的英文/数字/标准号/桩号词块
    for m in re.finditer(r"[A-Za-z0-9]+(?:[./+\-_][A-Za-z0-9]+)*", text):
        tokens.append(m.group(0).lower())
    # 2. 对中文连续串做单字与双字切片
    for seg in re.findall(r"[\u4e00-\u9fff]+", text):
        n = len(seg)
        if n == 1:
            tokens.append(seg)
        else:
            for i in range(n - 1):
                tokens.append(seg[i:i+2])
            for ch in seg:
                tokens.append(ch)
    return " ".join(tokens)


def extract_std_code(filename: str) -> str:
    m = re.match(r"^([A-Za-z]{1,6}(?:[\s/\-_]+[A-Za-z0-9.]+){1,4})", filename)
    if m:
        return re.sub(r"\s+", " ", m.group(1)).strip()
    return ""


def infer_project_tags(rel_path: str, filename: str) -> str:
    tags = set()
    f = filename.lower()
    if "交付物" in filename:
        tags.add("p5")
    if "成果-g4011" in rel_path.lower():
        tags.add("p4")
        if any(k in filename for k in ["施工组织", "施工方案", "顶升", "E匝道", "下穿地道"]):
            tags.add("p1")
        if any(k in filename for k in ["路基", "桥梁", "顶升", "支座", "丹徒枢纽"]):
            tags.add("p2")
        if any(k in filename for k in ["主线桥", "M匝道", "龚家湾", "施工组织", "顶升"]):
            tags.add("p3")
        if any(k in filename for k in ["互通", "丹徒枢纽路线", "路线", "路线交叉"]):
            tags.add("p5")
    if "规范标准库" in rel_path:
        tags.add("p4")
        if any(k in f for k in ["f90", "1516", "1508", "1514", "1375", "3811", "安全"]):
            tags.add("p1")
        if any(k in f for k in ["3650", "3610", "d31-02", "2283", "5120", "5150", "l11", "软土", "改扩建"]):
            tags.add("p2")
        if any(k in f for k in ["1508", "1498", "1507", "f90", "1516"]):
            tags.add("p3")
        if any(k in f for k in ["d21", "d20", "b01", "5431", "f90", "1516"]):
            tags.add("p5")
    return ",".join(sorted(tags))


def find_replacement(filename: str, std_code: str) -> str:
    for old_k, new_v in DEPRECATED_REPLACEMENT_MAP.items():
        norm_old = old_k.replace("/", "").replace(" ", "").lower()
        if norm_old in filename.replace("/", "").replace(" ", "").lower():
            return new_v
    return "请核查交通运输部/国标委最新现行替代版本"


def init_schema(conn: sqlite3.Connection):
    cur = conn.cursor()
    cur.executescript("""
    DROP TABLE IF EXISTS documents;
    DROP TABLE IF EXISTS doc_pages;
    DROP TABLE IF EXISTS doc_pages_fts;
    DROP TABLE IF EXISTS quality_defects;
    DROP TABLE IF EXISTS defect_check_logs;
    DROP TABLE IF EXISTS briefing_templates;
    DROP TABLE IF EXISTS briefing_records;
    DROP TABLE IF EXISTS vision_alerts;
    DROP TABLE IF EXISTS audit_items;
    DROP TABLE IF EXISTS audit_scans;

    CREATE TABLE documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rel_path TEXT UNIQUE NOT NULL,
        filename TEXT NOT NULL,
        category TEXT NOT NULL,
        sub_category TEXT NOT NULL,
        std_code TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        replaced_by TEXT,
        size_mb REAL NOT NULL,
        page_count INTEGER DEFAULT 0,
        indexed_pages INTEGER DEFAULT 0,
        project_tags TEXT
    );

    CREATE TABLE doc_pages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doc_id INTEGER NOT NULL,
        page_num INTEGER NOT NULL,
        content TEXT NOT NULL,
        FOREIGN KEY(doc_id) REFERENCES documents(id)
    );

    CREATE VIRTUAL TABLE doc_pages_fts USING fts5(
        doc_id UNINDEXED,
        page_num UNINDEXED,
        filename_tokens,
        body_tokens,
        tokenize='unicode61'
    );

    CREATE TABLE quality_defects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        risk_level TEXT NOT NULL,
        applicable_sites TEXT NOT NULL,
        history_case TEXT NOT NULL,
        causes_json TEXT NOT NULL,
        preventions_json TEXT NOT NULL,
        checklist_json TEXT NOT NULL,
        std_ref TEXT NOT NULL,
        ref_doc_keyword TEXT,
        ref_page INTEGER DEFAULT 1
    );

    CREATE TABLE defect_check_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        defect_id INTEGER NOT NULL,
        inspector TEXT NOT NULL,
        site_name TEXT NOT NULL,
        checked_items_json TEXT NOT NULL,
        total_items INTEGER NOT NULL,
        created_at TEXT NOT NULL
    );

    CREATE TABLE briefing_templates (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        work_type TEXT NOT NULL,
        site_name TEXT NOT NULL,
        source_docs TEXT NOT NULL,
        hazards_json TEXT NOT NULL,
        controls_json TEXT NOT NULL,
        frames_json TEXT NOT NULL,
        quiz_json TEXT NOT NULL,
        approved INTEGER DEFAULT 0,
        approver TEXT DEFAULT '',
        approved_at TEXT DEFAULT ''
    );

    CREATE TABLE briefing_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        template_id TEXT NOT NULL,
        worker_name TEXT NOT NULL,
        team_name TEXT NOT NULL,
        score INTEGER NOT NULL,
        passed INTEGER NOT NULL,
        created_at TEXT NOT NULL
    );

    CREATE TABLE vision_alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        alert_code TEXT NOT NULL,
        camera_id TEXT NOT NULL,
        site_name TEXT NOT NULL,
        rule_name TEXT NOT NULL,
        track_id TEXT NOT NULL,
        confidence REAL NOT NULL,
        severity TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        image_url TEXT DEFAULT '',
        handler_note TEXT DEFAULT '',
        created_at TEXT NOT NULL
    );

    CREATE TABLE audit_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        case_key TEXT NOT NULL,
        case_title TEXT NOT NULL,
        basis TEXT NOT NULL,
        check_point TEXT NOT NULL,
        location TEXT NOT NULL,
        ai_result TEXT NOT NULL,
        severity TEXT NOT NULL,
        reason TEXT NOT NULL,
        reviewer_status TEXT NOT NULL DEFAULT 'pending',
        reviewer_note TEXT DEFAULT ''
    );

    CREATE TABLE audit_scans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        plan_name TEXT NOT NULL,
        findings_count INTEGER NOT NULL,
        findings_json TEXT NOT NULL,
        created_at TEXT NOT NULL
    );
    """)
    conn.commit()


def index_all_documents(conn: sqlite3.Connection):
    cur = conn.cursor()
    doc_map = {}
    for dp, _, fn in os.walk(SOURCE_ROOT):
        for f in sorted(fn):
            if f.startswith("."):
                continue
            full = os.path.join(dp, f)
            rel = os.path.relpath(full, SOURCE_ROOT)
            parts = rel.split(os.sep)
            if parts[0].startswith("成果-"):
                cat = "工程设计成果"
                sub = parts[1] if len(parts) > 2 else "其他"
            elif parts[0] == "规范标准库":
                cat = "规范标准库"
                sub = "/".join(parts[1:-1]) if len(parts) > 2 else "其他"
            else:
                cat = "审图交付物"
                sub = "审核报告范例"

            status = "deprecated" if "废止" in f else "active"
            std_code = extract_std_code(f) if cat == "规范标准库" else ""
            replaced = find_replacement(f, std_code) if status == "deprecated" else ""
            size_mb = round(os.path.getsize(full) / (1024 * 1024), 2)
            tags = infer_project_tags(rel, f)

            cur.execute("""
                INSERT INTO documents (rel_path, filename, category, sub_category, std_code, status, replaced_by, size_mb, project_tags)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (rel, f, cat, sub, std_code, status, replaced, size_mb, tags))
            doc_id = cur.lastrowid
            doc_map[f] = (doc_id, full, f)

            # 把文件名本身也索引到 FTS (page_num=0 表示文件级元信息命中)
            cur.execute("""
                INSERT INTO doc_pages_fts (doc_id, page_num, filename_tokens, body_tokens)
                VALUES (?, 0, ?, ?)
            """, (doc_id, cjk_tokenize(f + " " + sub + " " + std_code), cjk_tokenize(f)))

    conn.commit()
    return doc_map


def extract_priority_pdfs(conn: sqlite3.Connection, doc_map: dict):
    cur = conn.cursor()
    total_pages_indexed = 0
    for target_name, max_pages in PRIORITY_EXTRACT_SPECS:
        info = doc_map.get(target_name)
        if not info:
            # 容错：按模糊匹配查找
            for k, v in doc_map.items():
                if target_name[:12] in k:
                    info = v
                    break
        if not info:
            print(f"[SKIP] 未找到优先文件: {target_name}")
            continue
        doc_id, full_path, fname = info
        t0 = time.time()
        try:
            res = subprocess.run(
                [PDF_ENGINE, "extract", full_path, str(max_pages)],
                capture_output=True, text=True, timeout=45
            )
            if res.returncode != 0:
                print(f"[WARN] 解析失败 {fname}: {res.stderr[:120]}")
                continue
            payload = json.loads(res.stdout)
            page_count = payload.get("page_count", 0)
            pages = payload.get("pages", [])
            fname_tok = cjk_tokenize(fname)
            for p in pages:
                pnum = p["page"]
                txt = p["text"]
                cur.execute("INSERT INTO doc_pages (doc_id, page_num, content) VALUES (?, ?, ?)", (doc_id, pnum, txt))
                cur.execute(
                    "INSERT INTO doc_pages_fts (doc_id, page_num, filename_tokens, body_tokens) VALUES (?, ?, ?, ?)",
                    (doc_id, pnum, fname_tok, cjk_tokenize(txt))
                )
            cur.execute("UPDATE documents SET page_count=?, indexed_pages=? WHERE id=?", (page_count, len(pages), doc_id))
            total_pages_indexed += len(pages)
            print(f"[INDEXED] {fname[:42]:42s} | 总页:{page_count:4d} | 已索引:{len(pages):3d} 页 ({time.time()-t0:.2f}s)")
        except Exception as e:
            print(f"[ERR] {fname}: {e}")
    conn.commit()
    return total_pages_indexed


def seed_real_audit_docx(conn: sqlite3.Connection):
    """真实读取本地《交付物-珥陵互通主线及匝道线形指标审核报告.docx》写入审图主表"""
    docx_path = os.path.join(SOURCE_ROOT, "交付物-珥陵互通主线及匝道线形指标审核报告.docx")
    cur = conn.cursor()
    rows_loaded = 0
    if os.path.exists(docx_path):
        with zipfile.ZipFile(docx_path) as z:
            tree = ET.fromstring(z.read("word/document.xml"))
        ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        for tbl in tree.findall(".//w:tbl", ns):
            trs = tbl.findall(".//w:tr", ns)
            for r in trs[1:]:
                cells = ["".join(t.text for t in c.findall(".//w:t", ns) if t.text).strip() for c in r.findall(".//w:tc", ns)]
                if len(cells) >= 4:
                    pt, loc, res, reason = cells[0], cells[1], cells[2], cells[3]
                    sev = "ok" if res == "合格" else ("warn" if "提示" in res else "err")
                    cur.execute("""
                        INSERT INTO audit_items (case_key, case_title, basis, check_point, location, ai_result, severity, reason)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """, (
                        "erling_interchange",
                        "本地真实交付物解析｜珥陵互通主线及匝道线形指标审核报告（扬州至乐清高速丹金段）",
                        "《公路立体交叉设计细则》（JTG/T D21—2014）5.5条、8.2条、8.3条",
                        pt, loc, res, sev, reason
                    ))
                    rows_loaded += 1

    # 补充第二组：G4011 丹徒枢纽 E 匝道桥盘扣支架危大专项施工方案核查样本
    scaffold_items = [
        ("编制依据规范现行有效性核查", "专项方案第1.2节 P3", "不合格（引用废止标准）", "err", "方案引用已废止的《JTG/T F50-2011》，本地规范库检索提示应立即替换为现行《JTG/T 3650-2020 公路桥涵施工技术规范》。"),
        ("≥24m 落地式钢管脚手架壁厚抽检 (JTG F90 5.7.21)", "专项方案第4.3节 P18", "合格", "ok", "丹徒枢纽 E 匝道桥支架最大搭设高度 26.2m ≥ 24m，方案已明确进场抽检钢管壁厚及扣件抗滑性能，并以实测壁厚作为设计计算依据。"),
        ("方案正文与附件计算书立杆间距一致性", "方案正文 P22 vs 附件计算书 P6", "冲突预警（偏于不安全）", "err", "正文标注箱梁腹板下立杆加密区纵横间距 0.6m×0.9m，但附件支架计算书荷载验算模型按 0.6m×0.6m 输入，存在严重跨文件不一致！"),
        ("脚手架地基防排水与雨后复验要求 (JTG F90 5.7.25)", "专项方案第5.1节 P25", "合格", "ok", "方案已明确基础 C20 硬化并设两侧 30×30cm 排水沟，遇洪水或大雨浸泡后须重新检验地基基础。"),
        ("安全防护栏杆与脚手板防探头板 (JTG F90 5.7.20 / JTT 1516)", "专项方案第6.2节 P30", "合格（提示）", "warn", "已注明作业层满铺脚手板严禁探头板及 1.2m 护栏，提示补充夜间警示灯及登高梯上端固定验收照片留痕节点。")
    ]
    for pt, loc, res, sev, reason in scaffold_items:
        cur.execute("""
            INSERT INTO audit_items (case_key, case_title, basis, check_point, location, ai_result, severity, reason)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            "dantu_scaffold_plan",
            "G4011 丹徒枢纽 E 匝道桥现浇箱梁盘扣支架危大专项方案核查",
            "《公路工程施工安全技术规范》(JTG F90-2015)、《公路工程脚手架与支架施工安全技术规程》(JTT 1516-2024)",
            pt, loc, res, sev, reason
        ))
    conn.commit()
    return rows_loaded


def seed_domain_tables(conn: sqlite3.Connection):
    cur = conn.cursor()

    # 1. 质量-18 通病五元组
    defects = [
        ("路基拓宽", "改扩建新老路基拼接带差异沉降与路面纵向反射裂缝", "改扩建头号通病",
         "G4011 镇江南至丹徒段双侧/单侧拼宽全线（13.081km）",
         "既有高速运营多年固结完成，新拼宽路基工后沉降大；若老路边坡清表不彻底或台阶开挖一次暴露过长遇雨软化、结合部欠压，通车1年内极易沿拼接缝产生纵向贯通裂缝。",
         ["老路边坡草皮腐殖土清表深度不足30cm，形成软弱夹层", "拼接台阶未遵循随挖随填原则，遇雨水浸泡软化老路基", "新老结合部重型压路机靠边碾压不到位，土工格栅张拉松弛"],
         ["老路边坡清表 ≥30cm 后自下而上分级开挖台阶（宽 ≥1.0~1.5m，内倾 2%~4%），开挖一级立即填筑压实一级", "结合面按设计满铺双向高强钢塑土工格栅并加密 U 型钉锚固", "拼接带 2m 范围内增加高速液压夯实机补强，上路床压实度提高至 ≥96% 控制"],
         ["老路边坡清表 ≥30cm 已由监理旁站拍照留痕", "台阶宽度与内倾 2%~4% 坡度符合设计及变更单要求且无积水", "双向钢塑土工格栅拉紧无褶皱、搭接宽度与 U 型钉间距合格", "每层松铺厚度 ≤25cm，灌砂法实测压实度 ≥96%"],
         "《公路路基施工技术规范》(JTGT 3610-2019) 第4.10节；施工图 03册《路基说明及设计》",
         "JTGT 3610-2019", 25),
        ("桥梁工程", "现浇预应力箱梁腹板竖向/斜向收缩裂缝与蜂窝麻面", "高发重点防控",
         "丹徒枢纽 E/M/N 匝道现浇连续箱梁、龚家湾大桥",
         "同类苏南高速互通现浇箱梁拆模后腹板距支点1/4跨出现0.12mm竖向收缩纹，系支架非弹性变形未预压消除、腹板波纹管密集区漏振及带模保湿养护不足所致。",
         ["支架未按 1.1~1.2 倍设计荷载分级预压，浇筑期局部沉降拉裂初凝混凝土", "腹板预应力波纹管与钢筋密集，粗集料卡阻漏振或振捣棒碰偏波纹管", "夏季混凝土入模温度 >30℃ 且拆模过早、蓄水保湿养护不足 14d"],
         ["盘扣支架严格分级等载预压消除非弹性变形，按实测弹性变形精准设置预拱度", "严格控制 C50 I类混凝土碎石压碎指标 ≤10%，腹板分层浇筑厚度 ≤30cm，高频振捣密实", "终凝后全断面土工布覆盖滴灌保湿养护 ≥14d，强度与弹性模量双达设计 90% 方可张拉"],
         ["盘扣支架预压沉降观测报告已闭环签认，底模预拱度复测合格", "波纹管定位钢筋间距 ≤80cm（曲线段 ≤50cm），防崩钢筋无遗漏", "钢筋保护层高强梅花形垫块 ≥4个/m²，严禁使用砂浆薄垫块", "备用振捣棒、防雨棚与保湿覆盖材料已现场就位"],
         "《公路桥涵施工技术规范》(JTGT 3650-2020) 表6.4.1 / 第16章；施工图 16册《丹徒枢纽E匝道桥》",
         "JTGT 3650-2020", 50),
        ("桥梁工程", "桥梁支座偏位、垫石顶面高差超标与局部脱空", "重点防控",
         "上党互通 C 匝道顶升更换支座、镇江南互通跨线桥",
         "既有桥梁同步顶升更换支座中，个别墩顶垫石使用普通砂浆找平受压碎裂，或落梁后未逐个塞尺核验，通车后支座局部脱空引发梁体偏载开裂。",
         ["支座垫石顶面四角高差超过 2mm，违规采用普通水泥砂浆抹面找平", "未结合安装当日环境气温计算预偏量，单向滑动支座安装方向放反", "现浇梁浇筑前防尘围板包裹不严，漏浆凝固锁死不锈钢滑动面"],
         ["垫石必须用钢模一次成型或采用高强无收缩灌浆料/环氧砂浆精平，四角高差严格 ≤1~2mm", "全站仪放样支座十字中心线，双人核对支座型号、滑动方向与当日温度预偏量", "落梁就位后用塞尺逐个检查支座四边承压密贴度，严禁脱空或初始剪切变形"],
         ["垫石混凝土强度达标，水准仪复测顶面四角高差 ≤2mm", "支座型号、固定/滑动方向与《支座布置图》100% 核对签字", "不锈钢滑板清洁涂满硅脂，防尘罩包裹严密无破损"],
         "《公路桥涵施工技术规范》(JTGT 3650-2020) 第20章；施工图 10册《上党C匝道顶升及更换支座》",
         "10 河道补偿", 3),
        ("软基处理", "软土地基水泥搅拌桩 / CFG 桩缩颈、断桩与桩身强度不均", "隐蔽工程高危",
         "丹徒枢纽匝道软基段、河塘沟浜路基拼宽段",
         "苏南河网淤泥质软土含水率高，部分机手为赶进尺违规调快提钻速度或断浆后未复打搭接，28d 取芯检测发现下部6m以下呈泥团状完全无强度。",
         ["未先完成工艺试桩锁定参数即大面积开工，水灰比不适应高含水淤泥土", "提钻速度过快（>0.8m/min）、输浆管堵塞断浆恢复时未下沉复搅", "缺少桩机物联网深度/流量/电流实时监控，存在少打桩长或偷减水泥"],
         ["大面积开工前必须完成 ≥5 根工艺试桩并获批复，锁定四搅两喷、提钻速度与每米喷浆量", "全数桩机接入物联网监管平台锁死深度与水泥用量，超差自动告警停机", "因故停浆恢复施工必须将钻头下沉至断浆面以下 ≥0.5m 重新喷浆接桩"],
         ["工艺试桩总结报告已获总监办审批，参数录入物联网监控终端", "水泥浆比重计与流量计在检定有效期内，后台浆池持续搅拌无沉淀", "实测桩位偏差 ≤5cm，钻杆垂直度偏差 ≤1.0%"],
         "《公路软土地基路堤设计与施工技术细则》(JTGT D31-02-2013)；江苏地标《DB32 T 2283-2024 水泥搅拌桩检测规程》",
         "DB32 T 2283-2024", 1),
        ("桥梁工程", "预应力孔道压浆不密实、泌水空洞导致钢绞线锈蚀", "耐久核心隐患",
         "丹徒枢纽主线桥、各匝道预应力现浇箱梁、小金河大桥",
         "冬季或高温季节违规使用普通水泥浆而非专用高性能压浆料，或排气孔冒浓浆前提前封堵，波纹管高点形成空洞积水导致预应力钢束锈断。",
         ["压浆料水胶比控制不严、搅拌时间不足，3h 自由泌水率超标", "压浆前孔道未彻底清理积水杂物，未采用真空辅助压浆工艺", "未坚持同一孔道连续一次压满并稳压保压（0.5~0.7MPa 稳压不少于 3min）"],
         ["严格使用出厂检验合格的专用成品压浆剂，控制水胶比 0.26~0.28、流动度 10~17s", "张拉完成后 48h 内实施智能真空辅助压浆，出浆口流出与进浆口同等稠度浓浆后关闭", "保压稳压阶段压力保持 0.5~0.7MPa 不少于 3~5min，同步制作标准抗压/抗折试件"],
         ["预应力张拉双控记录已复核签认且距终张拉未超 48 小时", "真空泵负压表、压力表标定有效，浆液实测流动度与温度合格", "每工作班留置不少于 3 组 40×40×160mm 压浆试件"],
         "《公路桥涵施工技术规范》(JTGT 3650-2020) 第7.9节 孔道压浆与封锚",
         "JTGT 3650-2020", 3)
    ]
    for d in defects:
        cur.execute("""
            INSERT INTO quality_defects (category, title, risk_level, applicable_sites, history_case, causes_json, preventions_json, checklist_json, std_ref, ref_doc_keyword, ref_page)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (d[0], d[1], d[2], d[3], d[4], json.dumps(d[5], ensure_ascii=False), json.dumps(d[6], ensure_ascii=False), json.dumps(d[7], ensure_ascii=False), d[8], d[9], d[10]))

    # 2. 安全-1 交底模板
    templates = [
        ("high_scaffold", "高处作业｜丹徒枢纽 E 匝道桥 26m 盘扣支架安全交底", "高处作业", "丹徒枢纽 E 匝道桥 (K33+200)",
         "03施设/16 丹徒枢纽E匝道桥 + JTG F90-2015 第5.7节 (P31) + JTT 1516-2024",
         ["26m 高处临边坠落", "脚手板探头板倾覆", "钢管壁厚不足失稳", "暴雨浸泡地基沉降"],
         ["搭设高度 26m ≥ 24m，钢管扣件必须抽样检测壁厚及力学性能（JTG F90-2015 5.7.21条）", "作业层脚手板必须满铺绑牢严禁探头板，临边设 1.2m 护栏 + 18cm 踢脚板（5.7.20条）", "高处作业须佩戴五点式双钩安全带，严格执行高挂低用系挂于独立生命绳", "支架基础设完善排水沟，遇暴雨浸泡后必须重新检验地基基础（5.7.25条）"],
         [
             {"tag": "分镜1：入场资质与≥24m钢管抽检", "sub": "本工点盘扣支架高26米，已超过24米高危红线！架子工必须持特种作业证上岗，进场钢管与扣件必须经壁厚及力学性能抽检合格。"},
             {"tag": "分镜2：满铺脚手板严禁探头板", "sub": "支架基础四周设置排水沟防积水；作业层脚手板必须铺平绑牢，严禁出现任何探头板，临边设1.2米防护栏杆！"},
             {"tag": "分镜3：双钩安全带高挂低用", "sub": "登高梯上端必须固定牢靠；箱梁翼缘临边作业时，五点式双钩安全带必须交替高挂在上方独立生命绳上，严禁低挂高用！"},
             {"tag": "分镜4：大风暴雨停工与雨后复验", "sub": "遇六级及以上大风或雷雨天气立即停止高处作业撤离；雨后复工前必须由技术员与安全员联合复验支架地基与扣件紧固度！"}
         ],
         {"q": "依据《JTG F90-2015》第5.7.21条，丹徒枢纽 E 匝道桥 26m 落地式钢管脚手架搭设前必须落实哪项强制措施？",
          "options": ["A. 仅目测钢管无严重锈蚀即可按经验参数搭设", "B. 因高度 ≥24m，必须对钢管、扣件抽样检测壁厚及力学性能，并以实测壁厚作为设计计算依据", "C. 临边行走不便时可临时解开双钩安全带快速通过"], "ans": 1}),
        ("crane_lift", "起重吊装｜上党互通 C 匝道同步顶升及汽车吊作业交底", "起重吊装", "上党互通 C 匝道桥",
         "03施设/10 上党C匝道顶升及更换支座 + JTG F90-2015 + JTT 1508-2024",
         ["支腿基础塌陷倾覆", "吊物悬空下方站人", "无证司索指挥混乱", "钢丝绳断丝超标断裂"],
         ["汽车吊支腿必须全伸并铺设路基箱厚钢板，严禁在沟槽或松软回填边坡边缘站位", "起重回转半径内拉设物理警戒线，配置唯一专职持证信号司索工指挥", "正式起吊前必须执行离地 20~30cm 静载试吊 5 分钟，核验制动器与支腿稳定", "同步顶升全程启用位移与油压双控，偏差超限立即锁死急停"],
         [
             {"tag": "分镜1：支腿垫钢板与警戒区封闭", "sub": "50吨汽车吊远离松软边坡站位，四条支腿全部伸出并垫设厚钢板；回转半径拉设红白隔离警戒带，无关人员一律清场。"},
             {"tag": "分镜2：索具核验与20cm静载试吊", "sub": "起吊前核对钢丝绳无断股变形、吊钩防脱棘爪完好；起钩离地20至30厘米悬停试吊，确认机身稳定与制动可靠！"},
             {"tag": "分镜3：严禁吊物下方穿行停留", "sub": "全程服从唯一持证司索工哨音与手势指挥；严禁任何作业人员在悬空构件下方穿行、停留或徒手扶正重物！"},
             {"tag": "分镜4：落梁稳固与顶升双控", "sub": "构件缓慢落位临时支撑稳固后方可摘钩；上党C匝道同步顶升阶段严控千斤顶位移同步差，异常立即急停锁死。"}
         ],
         {"q": "大型构件起吊正式起升前，正确的试吊核查流程是什么？",
          "options": ["A. 直接高速吊至安装高程再观察支腿", "B. 起吊离地 20~30cm 悬停静载试吊，确认机身稳定、支腿无沉降、制动与索具可靠后再正式起升", "C. 只要力矩限制器未报警即可跳过试吊"], "ans": 1}),
        ("confined_space", "有限空间｜谷阳下穿地道与钢箱梁箱室内作业交底", "有限空间", "谷阳服务区下穿地道 / 钢箱梁箱室",
         "03施设/22 谷阳服务区下穿地道 + JTG F90-2015 + 有限空间安全规定",
         ["密闭箱室缺氧窒息(O₂<19.5%)", "涂装溶剂与焊接CO中毒", "可燃气体积聚爆燃", "无防护盲目入舱施救"],
         ["铁律：严格执行“先通风（机械强制通风≥30min）、再检测、后作业”", "四合一气体仪检测氧含量（19.5%~23.5%）、CO、H₂S 及可燃气体合格签字入舱，每2h复测", "人孔外必须设专职监护人全程值守清点进出人数，舱内使用 ≤12V/24V 安全防爆灯具", "报警仪鸣笛立即撤离；遇险严禁无正压式空气呼吸器盲目下舱施救"],
         [
             {"tag": "分镜1：审批作业票与强制送风30分", "sub": "进入钢箱梁密闭箱室前必须办理有限空间作业许可票，架设轴流风机向箱底持续强制送风不少于30分钟！"},
             {"tag": "分镜2：四合一气体分层检测签字", "sub": "严禁凭鼻子闻气味判断！用四合一检测仪分层测氧含量19.5%至23.5%及有毒可燃气体合格，记录签字后方可下舱。"},
             {"tag": "分镜3：安全低压照明与孔外专人监护", "sub": "舱内作业持续送风并使用12V防爆安全照明；人孔外专职监护人寸步不离，保持对讲畅通并清点进出人员。"},
             {"tag": "分镜4：气体报警撤离与科学救援", "sub": "便携报警仪一旦响起立刻停止作业全员撤离！若发生昏迷，严禁无防护盲目入舱抢救，须佩戴正压空气呼吸器救援。"}
         ],
         {"q": "进入钢箱梁箱室等有限空间前，必须无条件执行的核心作业顺序是？",
          "options": ["A. 先进去查看照明情况再决定是否开启风机", "B. 先通风（≥30min）、再检测（氧含量与有毒可燃气体达标）、后作业，且孔外专人监护", "C. 佩戴普通防尘口罩即可直接进入缺氧密闭箱室"], "ans": 1})
    ]
    for t in templates:
        cur.execute("""
            INSERT INTO briefing_templates (id, title, work_type, site_name, source_docs, hazards_json, controls_json, frames_json, quiz_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (t[0], t[1], t[2], t[3], t[4], json.dumps(t[5], ensure_ascii=False), json.dumps(t[6], ensure_ascii=False), json.dumps(t[7], ensure_ascii=False), json.dumps(t[8], ensure_ascii=False)))

    # 初始 2 条班前测验留痕
    cur.execute("INSERT INTO briefing_records (template_id, worker_name, team_name, score, passed, created_at) VALUES (?,?,?,?,?,?)",
                ("high_scaffold", "张建国", "丹徒枢纽桥梁一班", 100, 1, "2026-12-03 07:18:22"))
    cur.execute("INSERT INTO briefing_records (template_id, worker_name, team_name, score, passed, created_at) VALUES (?,?,?,?,?,?)",
                ("crane_lift", "李志强", "上党顶升吊装班组", 100, 1, "2026-12-03 07:25:10"))

    # 3. 安全-6 视觉识别初始告警记录
    alerts = [
        ("AL-261204-01", "CAM-DT-04", "丹徒枢纽 M匝道1号桥现浇临边", "未佩戴安全帽 + 越过临边防护缺失电子围栏", "Track #14", 0.91, "UNSAFE", "pending", "", "", "2026-12-04 08:42:18"),
        ("AL-261204-02", "CAM-GJW-02", "龚家湾大桥 50t汽车吊作业区", "作业人员闯入吊装回转半径多边形禁区", "Track #08", 0.86, "UNSAFE", "pending", "", "", "2026-12-04 08:36:05"),
        ("AL-261204-03", "CAM-DT-04", "丹徒枢纽 M匝道1号桥现浇临边", "已戴黄色安全帽，未穿反光背心", "Track #03", 0.76, "PARTIAL", "fixed", "", "已通知班组长现场补穿反光衣并复拍销项", "2026-12-04 08:15:40"),
        ("AL-261204-04", "CAM-SD-01", "上党互通 C匝道顶升作业平台", "疑似反光条遮挡误判未穿反光衣", "Track #11", 0.68, "PARTIAL", "false_positive", "", "逆光误报，已自动加入 FiftyOne 困难样本池", "2026-12-04 07:58:12")
    ]
    for a in alerts:
        cur.execute("""
            INSERT INTO vision_alerts (alert_code, camera_id, site_name, rule_name, track_id, confidence, severity, status, image_url, handler_note, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, a)

    conn.commit()


def main():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    os.makedirs(os.path.join(PLATFORM_ROOT, "data", "page_cache"), exist_ok=True)
    os.makedirs(os.path.join(PLATFORM_ROOT, "data", "uploads"), exist_ok=True)

    print("1) 初始化 SQLite 数据库与 FTS5 索引表...")
    conn = sqlite3.connect(DB_PATH)
    init_schema(conn)

    print("2) 全量扫描本地 7.9GB AI审图资料目录...")
    doc_map = index_all_documents(conn)
    cur = conn.cursor()
    total_docs = cur.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
    dep_docs = cur.execute("SELECT COUNT(*) FROM documents WHERE status='deprecated'").fetchone()[0]
    print(f"   扫描完成：共 {total_docs} 个文件，其中现行有效 {total_docs - dep_docs} 个，废止旧标 {dep_docs} 个")

    print("3) 调用原生 Swift PDFKit 批量提取核心规范与 G4011 施工图页级文本...")
    indexed_pages = extract_priority_pdfs(conn, doc_map)
    print(f"   页级正文索引构建完成：共索引 {indexed_pages} 页真实工程图纸与规范正文")

    print("4) 真实解析本地《珥陵互通审核报告.docx》并初始化五大业务数据表...")
    audit_rows = seed_real_audit_docx(conn)
    seed_domain_tables(conn)
    print(f"   真实解析《珥陵互通审核报告.docx》{audit_rows} 条审查要点完成！")
    conn.close()
    print(f"\n✅ 知识库构建完成：{DB_PATH}")


if __name__ == "__main__":
    main()
