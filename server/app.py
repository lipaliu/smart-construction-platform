#!/usr/bin/env python3
"""
智能建造 AI 五大应用本地平台 —— 统一多线程后端服务（零外部第三方依赖，支持路线 C 双模大模型）
启动后访问：http://127.0.0.1:8899
"""
import base64
import datetime
import json
import mimetypes
import os
import signal
import sqlite3
import subprocess
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PLATFORM_ROOT = os.environ.get(
    "PLATFORM_ROOT",
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
)
DB_PATH = os.path.join(PLATFORM_ROOT, "data", "smart_construction.db")
WEB_DIR = os.path.join(PLATFORM_ROOT, "web")
CACHE_DIR = os.path.join(PLATFORM_ROOT, "data", "page_cache")
UPLOAD_DIR = os.path.join(PLATFORM_ROOT, "data", "uploads")
SAMPLES_DIR = os.path.join(PLATFORM_ROOT, "data", "test_samples")
VIDEOS_DIR = os.path.join(PLATFORM_ROOT, "data", "generated_videos")
DOCS_DIR = os.path.join(PLATFORM_ROOT, "docs")
PDF_ENGINE = os.path.join(PLATFORM_ROOT, "tools", "bin", "pdf_engine")

sys.path.insert(0, os.path.join(PLATFORM_ROOT, "server"))
from engines.rag_engine import SOURCE_ROOT, search_knowledge_base, render_pdf_page, ocr_compare_pdf_page
from engines.audit_engine import evaluate_interchange_geometry, scan_construction_plan
from engines.conflict_engine import check_drawing_norm_conflicts
from engines.llm_client import get_public_config, save_config, test_connection, probe_ollama
from engines.agent_router import run_agent_task
from engines.video_library import build_video_library
from engines.vision_vlm import run_smart_vision_ppe
from engines.file_ingest import ingest_uploaded_file


def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def now_str():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


class SmartBuildHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        try:
            sys.stdout.write("[%s] %s\n" % (now_str(), fmt % args))
            sys.stdout.flush()
        except (BrokenPipeError, OSError):
            pass

    def do_HEAD(self):
        return self.do_GET()

    def send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def serve_static(self, base_dir, rel_path):
        clean_rel = os.path.normpath(urllib.parse.unquote(rel_path)).lstrip("/")
        if clean_rel.startswith(".."):
            self.send_error(403)
            return
        full_path = os.path.join(base_dir, clean_rel)
        if os.path.isdir(full_path):
            full_path = os.path.join(full_path, "index.html")
        if not os.path.isfile(full_path):
            self.send_error(404, f"Not found: {clean_rel}")
            return
        ctype, _ = mimetypes.guess_type(full_path)
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype == "application/javascript":
            ctype += "; charset=utf-8"
        with open(full_path, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def serve_media(self, base_dir, rel_path):
        clean_rel = os.path.normpath(urllib.parse.unquote(rel_path)).lstrip("/")
        if clean_rel.startswith(".."):
            self.send_error(403)
            return
        full_path = os.path.join(base_dir, clean_rel)
        if not os.path.isfile(full_path):
            self.send_error(404, f"Not found: {clean_rel}")
            return
        ctype, _ = mimetypes.guess_type(full_path)
        if full_path.lower().endswith(".mp4"):
            ctype = "video/mp4"
        elif not ctype:
            ctype = "application/octet-stream"

        file_size = os.path.getsize(full_path)
        range_hdr = self.headers.get("Range")
        start = 0
        end = file_size - 1
        status = 200

        if range_hdr and range_hdr.startswith("bytes="):
            spec = range_hdr[len("bytes="):].split(",")[0].strip()
            parts = spec.split("-", 1)
            try:
                if parts[0]:
                    start = int(parts[0])
                    if len(parts) > 1 and parts[1]:
                        end = min(int(parts[1]), file_size - 1)
                elif len(parts) > 1 and parts[1]:
                    suffix = int(parts[1])
                    start = max(0, file_size - suffix)
            except ValueError:
                self.send_error(416)
                return
            if start < 0 or start > end or start >= file_size:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.end_headers()
                return
            status = 206

        length = end - start + 1
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
        self.send_header("Cache-Control", "public, max-age=3600")
        self.end_headers()

        try:
            with open(full_path, "rb") as f:
                f.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = f.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/":
            return self.serve_static(WEB_DIR, "index.html")
        if path.startswith("/cache/"):
            return self.serve_static(CACHE_DIR, path[len("/cache/"):])
        if path.startswith("/uploads/"):
            return self.serve_static(UPLOAD_DIR, path[len("/uploads/"):])
        if path.startswith("/test-samples/"):
            return self.serve_static(SAMPLES_DIR, path[len("/test-samples/"):])
        if path.startswith("/generated-videos/"):
            return self.serve_media(VIDEOS_DIR, path[len("/generated-videos/"):])
        if path.startswith("/docs/"):
            return self.serve_static(DOCS_DIR, path[len("/docs/"):])
        if path == "/api/tech-doc":
            doc_path = os.path.join(DOCS_DIR, "TECH_DESIGN.md")
            text = open(doc_path, encoding="utf-8").read() if os.path.exists(doc_path) else ""
            return self.send_json({"ok": True, "markdown": text})
        if path == "/api/requirements-source":
            tag = qs.get("tag", [""])[0].strip()
            vpath = os.path.join(DOCS_DIR, "requirements_verbatim.json")
            mpath = os.path.join(DOCS_DIR, "REQUIREMENTS_SOURCE.md")
            vdata = json.load(open(vpath, encoding="utf-8")) if os.path.exists(vpath) else {}
            md_text = open(mpath, encoding="utf-8").read() if os.path.exists(mpath) else ""
            return self.send_json({
                "ok": True,
                "tag": tag,
                "entries": vdata.get(tag, []) if tag else vdata,
                "excel_url": "/docs/" + urllib.parse.quote("AI智能体质量安全管理场景应用建议清单20261022（标注）.xlsx"),
                "excel_name": "AI智能体质量安全管理场景应用建议清单20261022（标注）.xlsx",
                "md_url": "/docs/REQUIREMENTS_SOURCE.md",
                "markdown": md_text
            })

        if not path.startswith("/api/"):
            return self.serve_static(WEB_DIR, path.lstrip("/"))

        conn = get_db()
        try:
            cur = conn.cursor()

            if path == "/api/overview":
                total_docs = cur.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
                active_docs = cur.execute("SELECT COUNT(*) FROM documents WHERE status='active'").fetchone()[0]
                dep_docs = cur.execute("SELECT COUNT(*) FROM documents WHERE status='deprecated'").fetchone()[0]
                design_docs = cur.execute("SELECT COUNT(*) FROM documents WHERE category='工程设计成果'").fetchone()[0]
                indexed_pages = cur.execute("SELECT COUNT(*) FROM doc_pages").fetchone()[0]
                defects_cnt = cur.execute("SELECT COUNT(*) FROM quality_defects").fetchone()[0]
                defect_logs_cnt = cur.execute("SELECT COUNT(*) FROM defect_check_logs").fetchone()[0]
                briefing_passed = cur.execute("SELECT COUNT(*) FROM briefing_records WHERE passed=1").fetchone()[0]
                briefing_approved = cur.execute("SELECT COUNT(*) FROM briefing_templates WHERE approved=1").fetchone()[0]
                alerts_pending = cur.execute("SELECT COUNT(*) FROM vision_alerts WHERE status='pending'").fetchone()[0]
                alerts_total = cur.execute("SELECT COUNT(*) FROM vision_alerts").fetchone()[0]
                audit_total = cur.execute("SELECT COUNT(*) FROM audit_items").fetchone()[0]
                audit_signed = cur.execute("SELECT COUNT(*) FROM audit_items WHERE reviewer_status='approved'").fetchone()[0]

                # 统计每个模块绑定的本地真实源文件细分总览（设计成果 / 现行规范 / 交付物 / 废止隔离 / 总MB）
                mod_counts = {}
                mod_breakdown = {}
                for tag in ["p1", "p2", "p3", "p4", "p5"]:
                    like_p = f"%{tag}%"
                    design_c = cur.execute("SELECT COUNT(*) FROM documents WHERE status='active' AND category='工程设计成果' AND project_tags LIKE ?", (like_p,)).fetchone()[0]
                    std_c = cur.execute("SELECT COUNT(*) FROM documents WHERE status='active' AND category='规范标准库' AND project_tags LIKE ?", (like_p,)).fetchone()[0]
                    deliv_c = cur.execute("SELECT COUNT(*) FROM documents WHERE status='active' AND category='审图交付物' AND project_tags LIKE ?", (like_p,)).fetchone()[0]
                    dep_c = cur.execute("SELECT COUNT(*) FROM documents WHERE status='deprecated' AND project_tags LIKE ?", (like_p,)).fetchone()[0]
                    sz_mb = cur.execute("SELECT COALESCE(SUM(size_mb), 0) FROM documents WHERE status='active' AND project_tags LIKE ?", (like_p,)).fetchone()[0]
                    mod_counts[tag] = design_c + std_c + deliv_c
                    mod_breakdown[tag] = {
                        "active": design_c + std_c + deliv_c,
                        "design": design_c,
                        "standards": std_c,
                        "deliverable": deliv_c,
                        "deprecated": dep_c,
                        "size_mb": round(sz_mb, 1),
                    }

                return self.send_json({
                    "ok": True,
                    "stats": {
                        "total_docs": total_docs,
                        "active_docs": active_docs,
                        "deprecated_docs": dep_docs,
                        "design_docs": design_docs,
                        "indexed_pages": indexed_pages,
                        "defects_count": defects_cnt,
                        "defect_logs_count": defect_logs_cnt,
                        "briefing_passed": briefing_passed,
                        "briefing_approved": briefing_approved,
                        "alerts_pending": alerts_pending,
                        "alerts_total": alerts_total,
                        "audit_total": audit_total,
                        "audit_signed": audit_signed,
                        "module_source_counts": mod_counts,
                        "module_breakdown": mod_breakdown,
                    }
                })

            elif path == "/api/module-files":
                tag = qs.get("tag", ["p1"])[0].strip()
                MODULE_META = {
                    "p1": {
                        "name": "① 安全-1｜AI安全技术交底 / 安全教育动画",
                        "role": "从施工组织与安全规范中抽取高危作业（高处盘扣支架、起重吊装、箱室有限空间）危险源与强制控制措施，驱动分镜脚本与考核题库。",
                        "missing_notice": "仍需现场补充：标段已专家论证审批的《危大专项施工方案 Word/PDF》与高危岗位人员花名册。"
                    },
                    "p2": {
                        "name": "② 质量-18｜质量通病一键查询与班前预防",
                        "role": "对接 G4011 桥涵/路基/特殊路基图纸与施工养护规范（含江苏水泥搅拌桩地标），构建五元组通病预防与班前检查清单。",
                        "missing_notice": "仍需现场补充：同类高速改扩建历史《质量问题整改通知单台账》与典型缺陷现场实拍图集。"
                    },
                    "p3": {
                        "name": "③ 安全-6｜AI视觉现场违规识别",
                        "role": "基于桥梁高墩/临边/大临场站图纸规划监控布点，依据施工现场安全防护与监测预警规范设定 PPE 与电子围栏告警规则。",
                        "missing_notice": "仍需现场补充：工地高清 IPC 摄像头 RTSP/GB28181 实时视频流 + 本工点实拍微调标注集。"
                    },
                    "p4": {
                        "name": "④ 质量-8｜AI辅助查询技术规范与设计图纸（检索问答）",
                        "role": "全量接入 G4011 38 册设计成果（工可/初设/施设）与 921 本现行有效规范，硬隔离 220 本废止旧标，支持原页高清渲染与 RAG 问答。",
                        "missing_notice": "⚠️ 实测缺口：本地规范库仅存 2004 废止版《JTG F801-2004》，缺少现行《JTG F80/1-2017 土建质检评定标准》；另需接入项目动态设计变更单。"
                    },
                    "p5": {
                        "name": "⑤ 质量-8｜图纸变更与现行规范冲突核查",
                        "role": "精准绑定 G4011 全量 38 册施工图纸、479 本公路核心现行规范、220 本废止旧标黑名单及《珥陵互通审图报告》，专攻图纸/设计变更/指挥部文件与现行规范的指标冲突核查与条文溯源。",
                        "missing_notice": "本地图纸与新旧规范对照库已齐备；项目开工后持续导入最新《设计变更单》与《指挥部管理文件》即可实现全量动态冲突核查。"
                    },
                }
                meta = MODULE_META.get(tag, {"name": f"模块 {tag}", "role": "", "missing_notice": ""})
                rows = [dict(r) for r in cur.execute("""
                    SELECT id, rel_path, filename, category, sub_category, std_code, status, replaced_by, size_mb, page_count, indexed_pages
                    FROM documents
                    WHERE project_tags LIKE ?
                    ORDER BY indexed_pages DESC, size_mb DESC
                """, (f"%{tag}%",)).fetchall()]

                design_files = [r for r in rows if r["status"] == "active" and r["category"] in ("工程设计成果", "审图交付物")]
                active_stds = [r for r in rows if r["status"] == "active" and r["category"] == "规范标准库"]
                deprecated_files = [r for r in rows if r["status"] == "deprecated"]
                core_stds = [r for r in active_stds if r["indexed_pages"] > 0]
                other_stds = [r for r in active_stds if r["indexed_pages"] == 0]

                total_mb = round(sum(r["size_mb"] for r in design_files + active_stds), 1)
                design_mb = round(sum(r["size_mb"] for r in design_files), 1)
                std_mb = round(sum(r["size_mb"] for r in active_stds), 1)
                indexed_pages_sum = sum(r["indexed_pages"] for r in design_files + active_stds)

                return self.send_json({
                    "ok": True,
                    "tag": tag,
                    "meta": meta,
                    "summary": {
                        "total_all": len(rows),
                        "active_total": len(design_files) + len(active_stds),
                        "design_count": len(design_files),
                        "std_active_count": len(active_stds),
                        "std_indexed_count": len(core_stds),
                        "deprecated_count": len(deprecated_files),
                        "total_mb": total_mb,
                        "design_mb": design_mb,
                        "std_mb": std_mb,
                        "indexed_pages": indexed_pages_sum,
                    },
                    "design_files": design_files,
                    "core_standards": core_stds,
                    "other_standards": other_stds,
                    "deprecated_files": deprecated_files,
                })

            elif path == "/api/documents":
                tag = qs.get("tag", [""])[0]
                status = qs.get("status", ["all"])[0]
                q = qs.get("q", [""])[0].strip()
                limit = min(100, int(qs.get("limit", ["30"])[0]))
                conds = []
                params = []
                if tag:
                    conds.append("project_tags LIKE ?")
                    params.append(f"%{tag}%")
                if status in ("active", "deprecated"):
                    conds.append("status = ?")
                    params.append(status)
                if q:
                    conds.append("(filename LIKE ? OR std_code LIKE ? OR sub_category LIKE ?)")
                    params.extend([f"%{q}%", f"%{q}%", f"%{q}%"])
                where_sql = ("WHERE " + " AND ".join(conds)) if conds else ""
                rows = cur.execute(f"""
                    SELECT id, rel_path, filename, category, sub_category, std_code, status, replaced_by, size_mb, page_count, indexed_pages, project_tags
                    FROM documents {where_sql}
                    ORDER BY indexed_pages DESC, size_mb DESC LIMIT ?
                """, params + [limit]).fetchall()
                return self.send_json({"ok": True, "items": [dict(r) for r in rows]})

            elif path == "/api/rag/search":
                q = qs.get("q", [""])[0]
                inc_dep = qs.get("include_deprecated", ["0"])[0] in ("1", "true")
                scope = qs.get("scope", ["all"])[0]
                res = search_knowledge_base(conn, q, include_deprecated=inc_dep, scope=scope)
                return self.send_json(res)

            elif path == "/api/pdf/render":
                doc_id = int(qs.get("doc_id", ["0"])[0])
                page = int(qs.get("page", ["1"])[0])
                return self.send_json(render_pdf_page(conn, doc_id, page))

            elif path == "/api/pdf/ocr":
                doc_id = int(qs.get("doc_id", ["0"])[0])
                page = int(qs.get("page", ["1"])[0])
                return self.send_json(ocr_compare_pdf_page(conn, doc_id, page))

            elif path == "/api/briefing/list":
                tpls = [dict(r) for r in cur.execute("SELECT * FROM briefing_templates").fetchall()]
                for t in tpls:
                    t["hazards"] = json.loads(t["hazards_json"])
                    t["controls"] = json.loads(t["controls_json"])
                    t["frames"] = json.loads(t["frames_json"])
                    t["quiz"] = json.loads(t["quiz_json"])
                recs = [dict(r) for r in cur.execute("SELECT * FROM briefing_records ORDER BY id DESC LIMIT 20").fetchall()]
                return self.send_json({"ok": True, "templates": tpls, "records": recs, "video_library": build_video_library()})

            elif path == "/api/briefing/videos":
                return self.send_json({"ok": True, "video_library": build_video_library()})

            elif path == "/api/defects/list":
                cat = qs.get("category", ["all"])[0]
                q = qs.get("q", [""])[0].strip()
                conds, params = [], []
                if cat != "all":
                    conds.append("category = ?")
                    params.append(cat)
                if q:
                    conds.append("(title LIKE ? OR history_case LIKE ? OR applicable_sites LIKE ? OR std_ref LIKE ?)")
                    params.extend([f"%{q}%"] * 4)
                where_sql = ("WHERE " + " AND ".join(conds)) if conds else ""
                rows = [dict(r) for r in cur.execute(f"SELECT * FROM quality_defects {where_sql} ORDER BY id ASC", params).fetchall()]
                for r in rows:
                    r["causes"] = json.loads(r["causes_json"])
                    r["preventions"] = json.loads(r["preventions_json"])
                    r["checklist"] = json.loads(r["checklist_json"])
                    # 关联本地真实 PDF doc_id 供一键弹窗预览
                    ref_kw = r.get("ref_doc_keyword") or ""
                    doc_row = cur.execute("SELECT id, filename FROM documents WHERE status='active' AND filename LIKE ? LIMIT 1", (f"%{ref_kw}%",)).fetchone()
                    r["ref_doc_id"] = doc_row["id"] if doc_row else None
                    r["ref_doc_filename"] = doc_row["filename"] if doc_row else ""
                logs = [dict(r) for r in cur.execute("SELECT * FROM defect_check_logs ORDER BY id DESC LIMIT 15").fetchall()]
                return self.send_json({"ok": True, "defects": rows, "logs": logs})

            elif path == "/api/vision/alerts":
                rows = [dict(r) for r in cur.execute("SELECT * FROM vision_alerts ORDER BY id DESC LIMIT 50").fetchall()]
                return self.send_json({"ok": True, "alerts": rows})

            elif path == "/api/audit/items":
                case_key = qs.get("case", ["erling_interchange"])[0]
                rows = [dict(r) for r in cur.execute("SELECT * FROM audit_items WHERE case_key=? ORDER BY id ASC", (case_key,)).fetchall()]
                scans = [dict(r) for r in cur.execute("SELECT * FROM audit_scans ORDER BY id DESC LIMIT 10").fetchall()]
                return self.send_json({"ok": True, "items": rows, "scans": scans})

            elif path == "/api/test-samples":
                mod = qs.get("module", [""])[0].strip()
                if mod:
                    rows = [dict(r) for r in cur.execute("SELECT * FROM test_samples WHERE module_tag=? ORDER BY is_builtin ASC, id DESC", (mod,)).fetchall()]
                else:
                    rows = [dict(r) for r in cur.execute("SELECT * FROM test_samples ORDER BY module_tag ASC, is_builtin ASC, id DESC").fetchall()]
                return self.send_json({"ok": True, "samples": rows})

            elif path == "/api/llm/config":
                return self.send_json({"ok": True, "config": get_public_config()})

            elif path == "/api/llm/probe-ollama":
                ourl = qs.get("url", [""])[0].strip()
                return self.send_json(probe_ollama(ourl))

            return self.send_json({"error": f"Unknown API endpoint: {path}"}, 404)
        finally:
            conn.close()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        conn = get_db()
        try:
            body = self.read_json_body()
            cur = conn.cursor()

            if path == "/api/briefing/approve":
                tid = body.get("template_id")
                approver = (body.get("approver") or "项目总工").strip()
                ts = now_str()
                cur.execute("UPDATE briefing_templates SET approved=1, approver=?, approved_at=? WHERE id=?", (approver, ts, tid))
                conn.commit()
                return self.send_json({"ok": True, "template_id": tid, "approver": approver, "approved_at": ts})

            elif path == "/api/briefing/quiz":
                tid = body.get("template_id")
                worker = (body.get("worker_name") or "现场作业人员").strip()
                team = (body.get("team_name") or "桥梁施工一班").strip()
                picked = int(body.get("picked_index", -1))
                row = cur.execute("SELECT quiz_json FROM briefing_templates WHERE id=?", (tid,)).fetchone()
                if not row:
                    return self.send_json({"error": "Template not found"}, 404)
                quiz = json.loads(row["quiz_json"])
                passed = 1 if picked == quiz["ans"] else 0
                score = 100 if passed else 0
                ts = now_str()
                cur.execute("INSERT INTO briefing_records (template_id, worker_name, team_name, score, passed, created_at) VALUES (?,?,?,?,?,?)",
                            (tid, worker, team, score, passed, ts))
                conn.commit()
                return self.send_json({"ok": True, "score": score, "passed": bool(passed), "created_at": ts})

            elif path == "/api/defects/checklog":
                defect_id = int(body.get("defect_id", 0))
                inspector = (body.get("inspector") or "现场质检员").strip()
                site = (body.get("site_name") or "G4011 丹徒枢纽工点").strip()
                checked = body.get("checked_items", [])
                total = int(body.get("total_items", len(checked)))
                ts = now_str()
                cur.execute("INSERT INTO defect_check_logs (defect_id, inspector, site_name, checked_items_json, total_items, created_at) VALUES (?,?,?,?,?,?)",
                            (defect_id, inspector, site, json.dumps(checked, ensure_ascii=False), total, ts))
                conn.commit()
                return self.send_json({"ok": True, "id": cur.lastrowid, "created_at": ts})

            elif path == "/api/defects/add":
                cur.execute("""
                    INSERT INTO quality_defects (category, title, risk_level, applicable_sites, history_case, causes_json, preventions_json, checklist_json, std_ref, ref_doc_keyword, ref_page)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    body.get("category", "桥梁工程"),
                    body.get("title", "新增现场质量通病"),
                    body.get("risk_level", "重点防控"),
                    body.get("applicable_sites", "G4011 全线"),
                    body.get("history_case", "现场巡检沉淀案例"),
                    json.dumps(body.get("causes", ["待补充成因"]), ensure_ascii=False),
                    json.dumps(body.get("preventions", ["待补充措施"]), ensure_ascii=False),
                    json.dumps(body.get("checklist", ["现场检查确认"]), ensure_ascii=False),
                    body.get("std_ref", "现行 JTG 公路施工技术规范"),
                    "JTGT 3650-2020", 1
                ))
                conn.commit()
                return self.send_json({"ok": True, "id": cur.lastrowid})

            elif path == "/api/vision/alert/update":
                aid = int(body.get("id", 0))
                status = body.get("status", "fixed")
                note = body.get("handler_note", "")
                cur.execute("UPDATE vision_alerts SET status=?, handler_note=? WHERE id=?", (status, note, aid))
                conn.commit()
                return self.send_json({"ok": True})

            elif path == "/api/vision/alert/simulate":
                cam = body.get("camera_id", "CAM-DT-04")
                site = body.get("site_name", "丹徒枢纽 M匝道1号桥现浇临边")
                rule = body.get("rule_name", "高处临边未系安全带 + 靠近无护栏边缘")
                ts = now_str()
                code = "AL-" + datetime.datetime.now().strftime("%H%M%S")
                cur.execute("""
                    INSERT INTO vision_alerts (alert_code, camera_id, site_name, rule_name, track_id, confidence, severity, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
                """, (code, cam, site, rule, "Track #19", 0.89, "UNSAFE", ts))
                conn.commit()
                return self.send_json({"ok": True, "id": cur.lastrowid, "alert_code": code})

            elif path == "/api/upload/ingest":
                fname = body.get("file_name", "uploaded_file")
                fb64 = body.get("file_base64", "")
                if not fb64:
                    return self.send_json({"error": "Missing file_base64"}, 400)
                return self.send_json(ingest_uploaded_file(fname, fb64))

            elif path == "/api/export/pdf":
                import re as _re
                raw_html = body.get("html", "")
                if not raw_html:
                    return self.send_json({"error": "Missing html"}, 400)

                def _inline_local_src(m):
                    rel = urllib.parse.unquote(m.group(1))
                    local_p = None
                    if rel.startswith("/assets/"):
                        local_p = os.path.join(WEB_DIR, rel.lstrip("/"))
                    elif rel.startswith("/cache/"):
                        local_p = os.path.join(CACHE_DIR, rel[len("/cache/"):])
                    elif rel.startswith("/uploads/"):
                        local_p = os.path.join(UPLOAD_DIR, rel[len("/uploads/"):])
                    elif rel.startswith("/test-samples/"):
                        local_p = os.path.join(SAMPLES_DIR, rel[len("/test-samples/"):])
                    if local_p and os.path.isfile(local_p):
                        mime = mimetypes.guess_type(local_p)[0] or "image/png"
                        with open(local_p, "rb") as lf:
                            b64s = base64.b64encode(lf.read()).decode("ascii")
                        return f'src="data:{mime};base64,{b64s}"'
                    return m.group(0)

                self_contained_html = _re.sub(r'src="(/(?:assets|cache|uploads|test-samples)/[^"]+)"', _inline_local_src, raw_html)
                os.makedirs(UPLOAD_DIR, exist_ok=True)
                stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S_%f")[:19]
                tmp_html = os.path.join(UPLOAD_DIR, f"exp_{stamp}.html")
                out_pdf_name = f"JSTI_Report_{stamp}.pdf"
                out_pdf = os.path.join(UPLOAD_DIR, out_pdf_name)
                with open(tmp_html, "wb") as hf:
                    hf.write(self_contained_html.encode("utf-8"))
                try:
                    res = subprocess.run([PDF_ENGINE, "html-to-pdf", tmp_html, out_pdf], capture_output=True, text=True, timeout=30)
                finally:
                    if os.path.exists(tmp_html):
                        try:
                            os.remove(tmp_html)
                        except Exception:
                            pass
                if res.returncode != 0 or not os.path.isfile(out_pdf):
                    return self.send_json({"error": "PDF generation failed", "detail": res.stderr or res.stdout}, 500)
                meta = json.loads(res.stdout) if res.stdout.strip().startswith("{") else {"page_count": 1}
                with open(out_pdf, "rb") as pf:
                    pdf_b64 = base64.b64encode(pf.read()).decode("ascii")
                return self.send_json({
                    "ok": True,
                    "pdf_url": f"/uploads/{out_pdf_name}",
                    "pdf_base64": pdf_b64,
                    "page_count": meta.get("page_count", 1),
                })

            elif path == "/api/vision/analyze":
                # 接收前端上传的真实工地照片(base64)，支持 ⚡智能切换 / 🎯视觉大模型精标 / 🚀边缘小模型
                b64 = body.get("image_base64", "")
                site_name = body.get("site_name", "现场实拍上传工点")
                vision_mode = body.get("vision_mode", "auto")
                if "," in b64:
                    b64 = b64.split(",", 1)[1]
                raw = base64.b64decode(b64)
                os.makedirs(UPLOAD_DIR, exist_ok=True)
                fname = "upload_" + datetime.datetime.now().strftime("%Y%m%d_%H%M%S") + ".jpg"
                fpath = os.path.join(UPLOAD_DIR, fname)
                with open(fpath, "wb") as f:
                    f.write(raw)

                chk_h = bool(body.get("check_harness")) or any(
                    k in site_name for k in ("高处", "高空", "临边", "盘扣", "支架", "安全带", "架子", "桥边")
                )
                det_res = run_smart_vision_ppe(
                    fpath,
                    check_harness=chk_h,
                    vision_mode=vision_mode,
                    is_builtin_sample=False,
                    scene_hint=site_name,
                )
                if not det_res.get("ok"):
                    return self.send_json({"error": "Vision detect failed", "detail": det_res.get("detail", "")}, 500)
                det_res["image_url"] = f"/uploads/{fname}"

                # 如果检出 UNSAFE 或 PARTIAL，自动写入告警闭环表
                unsafe_list = [d for d in det_res.get("detections", []) if d["state"] in ("UNSAFE", "PARTIAL")]
                if unsafe_list:
                    top = unsafe_list[0]
                    code = "UP-" + datetime.datetime.now().strftime("%H%M%S")
                    cur.execute("""
                        INSERT INTO vision_alerts (alert_code, camera_id, site_name, rule_name, track_id, confidence, severity, status, image_url, created_at)
                        VALUES (?, 'UPLOAD-CAM', ?, ?, ?, ?, ?, 'pending', ?, ?)
                    """, (code, site_name, f"实拍检测：{top['label']}（共检出 {len(det_res['detections'])} 人）", f"Person #{top['id']}", top["confidence"], top["state"], f"/uploads/{fname}", now_str()))
                    conn.commit()
                    det_res["alert_created"] = code
                return self.send_json(det_res)

            elif path == "/api/audit/sign":
                item_id = int(body.get("id", 0))
                st = body.get("reviewer_status", "approved")
                note = body.get("reviewer_note", "")
                cur.execute("UPDATE audit_items SET reviewer_status=?, reviewer_note=? WHERE id=?", (st, note, item_id))
                conn.commit()
                return self.send_json({"ok": True})

            elif path == "/api/audit/calc-interchange":
                return self.send_json(evaluate_interchange_geometry(body))

            elif path == "/api/audit/scan-plan":
                pname = body.get("plan_name", "未命名专项方案")
                ptext = body.get("plan_text", "")
                scan_res = scan_construction_plan(conn, pname, ptext)
                cur.execute("INSERT INTO audit_scans (plan_name, findings_count, findings_json, created_at) VALUES (?,?,?,?)",
                            (pname, scan_res["findings_count"], json.dumps(scan_res["findings"], ensure_ascii=False), now_str()))
                conn.commit()
                return self.send_json(scan_res)

            elif path == "/api/test-samples":
                mod = (body.get("module_tag") or "p1").strip()
                title = (body.get("title") or "自定义测试样本").strip()
                stype = (body.get("sample_type") or "text").strip()
                payload = body.get("input_payload", "")
                if not isinstance(payload, str):
                    payload = json.dumps(payload, ensure_ascii=False)
                expected = (body.get("expected_output") or "验证模块核心输出与持久化").strip()
                image_url = (body.get("image_url") or "").strip()

                b64 = body.get("image_base64", "")
                if b64:
                    if "," in b64:
                        b64 = b64.split(",", 1)[1]
                    raw = base64.b64decode(b64)
                    os.makedirs(SAMPLES_DIR, exist_ok=True)
                    ext = "png" if "png" in (body.get("image_mime") or "").lower() else "jpg"
                    fname = f"custom_{mod}_" + datetime.datetime.now().strftime("%Y%m%d_%H%M%S") + f".{ext}"
                    with open(os.path.join(SAMPLES_DIR, fname), "wb") as f:
                        f.write(raw)
                    image_url = f"/test-samples/{fname}"
                    stype = "image"

                ts = now_str()
                cur.execute("""
                    INSERT INTO test_samples (module_tag, title, sample_type, input_payload, expected_output, image_url, is_builtin, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
                """, (mod, title, stype, payload, expected, image_url, ts))
                conn.commit()
                return self.send_json({"ok": True, "id": cur.lastrowid, "image_url": image_url, "created_at": ts})

            elif path == "/api/test-samples/delete":
                sid = int(body.get("id", 0))
                cur.execute("DELETE FROM test_samples WHERE id=?", (sid,))
                conn.commit()
                return self.send_json({"ok": True})

            elif path == "/api/test-samples/record-run":
                sid = int(body.get("id", 0))
                out_summary = (body.get("last_output") or "").strip()
                ts = now_str()
                cur.execute("UPDATE test_samples SET last_output=?, last_run_at=? WHERE id=?", (out_summary, ts, sid))
                conn.commit()
                return self.send_json({"ok": True, "last_run_at": ts})

            elif path == "/api/vision/analyze-sample":
                img_url = (body.get("image_url") or "").strip()
                site_name = (body.get("site_name") or "测试样本库一键检测").strip()
                vision_mode = (body.get("vision_mode") or "auto").strip()
                if not img_url.startswith("/test-samples/"):
                    return self.send_json({"error": "Invalid sample image_url"}, 400)
                fname = os.path.basename(img_url)
                fpath = os.path.join(SAMPLES_DIR, fname)
                if not os.path.isfile(fpath):
                    return self.send_json({"error": "Sample image not found"}, 404)
                is_builtin = not fname.startswith("custom_")
                chk_h = any(k in f"{fname} {site_name}".lower() for k in ("no_harness", "scaffold", "ppe_violation", "高处", "高空", "临边", "盘扣", "支架", "安全带", "架子", "桥边"))
                det_res = run_smart_vision_ppe(
                    fpath,
                    check_harness=chk_h,
                    vision_mode=vision_mode,
                    is_builtin_sample=is_builtin,
                    scene_hint=site_name,
                )
                if not det_res.get("ok"):
                    return self.send_json({"error": "Vision detect failed", "detail": det_res.get("detail", "")}, 500)
                det_res["image_url"] = img_url
                unsafe_list = [d for d in det_res.get("detections", []) if d["state"] in ("UNSAFE", "PARTIAL")]
                if unsafe_list:
                    top = unsafe_list[0]
                    code = "TS-" + datetime.datetime.now().strftime("%H%M%S")
                    cur.execute("""
                        INSERT INTO vision_alerts (alert_code, camera_id, site_name, rule_name, track_id, confidence, severity, status, image_url, created_at)
                        VALUES (?, 'SAMPLE-LAB', ?, ?, ?, ?, ?, 'pending', ?, ?)
                    """, (code, site_name, f"样本实测：{top['label']}（共检出 {len(det_res['detections'])} 人）", f"Person #{top['id']}", top["confidence"], top["state"], img_url, now_str()))
                    conn.commit()
                    det_res["alert_created"] = code
                return self.send_json(det_res)

            elif path == "/api/llm/config":
                save_config(body)
                return self.send_json({"ok": True, "config": get_public_config()})

            elif path == "/api/llm/test":
                return self.send_json(test_connection(body))

            elif path == "/api/conflict/check":
                res = check_drawing_norm_conflicts(conn, body.get("text", ""), body.get("change_note", ""), include_rag=True)
                # 如已启用路线 C 大模型，附加综合冲突研判
                from engines.llm_client import chat_complete, load_config, resolve_active_mode
                if resolve_active_mode(load_config()) != "fallback":
                    f_ctx = "\n".join(f"- [{f['category']}] {f['title']}: {f['detail']}" for f in res.get("findings", []))
                    llm_r = chat_complete(
                        "你是公路工程总工，请基于以下冲突初核结果用3-5句精炼中文给出综合冲突定性与处置建议，严禁编造规范号。",
                        f"输入：{body.get('text','')}\n初核：\n{f_ctx}",
                        temperature=0.15, max_tokens=500
                    )
                    if llm_r["used_llm"]:
                        res["llm_summary"] = llm_r["content"]
                        res["llm_model"] = llm_r["model"]
                return self.send_json(res)

            elif path == "/api/agent/run":
                return self.send_json(run_agent_task(conn, body))

            return self.send_json({"error": f"Unknown POST endpoint: {path}"}, 404)
        except Exception as e:
            return self.send_json({"error": str(e)}, 500)
        finally:
            conn.close()


def main():
    if hasattr(signal, "SIGPIPE"):
        signal.signal(signal.SIGPIPE, signal.SIG_IGN)
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", "8899"))
    ThreadingHTTPServer.allow_reuse_address = True
    server = ThreadingHTTPServer(("0.0.0.0", port), SmartBuildHandler)
    try:
        print(f"🚀 智能建造 AI 五大应用本地平台已启动: http://127.0.0.1:{port}")
        print(f"   数据库: {DB_PATH}")
        print(f"   资料库: {SOURCE_ROOT}")
        print(f"   前端目录: {WEB_DIR}")
        sys.stdout.flush()
    except (BrokenPipeError, OSError):
        pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止。")


if __name__ == "__main__":
    main()
