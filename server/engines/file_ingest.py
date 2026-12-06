"""
现场演示全格式实时文件解析引擎 (file_ingest.py)：
支持现场临时上传任意真实文件：
- PDF (.pdf)：调用 macOS 原生 PDFKit 提取文本；若为扫描件/CAD图纸，自动回退 Apple Vision OCR 提取图面文字，并渲染第 1 页高清预览图。
- Word (.docx)：纯标准库解析 word/document.xml 正文与表格文字。
- 纯文本 (.txt / .md / .csv / .json)：UTF-8 / GB18030 自适应读取。
- 现场图片 / 截图 (.jpg / .jpeg / .png / .webp)：调用 pdf_engine ocr-image 实时提取图片中的图纸说明、变更单文字或标识牌内容。
"""
import base64
import datetime
import json
import os
import subprocess
import xml.etree.ElementTree as ET
import zipfile

PLATFORM_ROOT = os.environ.get(
    "PLATFORM_ROOT",
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
)
UPLOAD_DIR = os.path.join(PLATFORM_ROOT, "data", "uploads")
PDF_ENGINE = os.path.join(PLATFORM_ROOT, "tools", "bin", "pdf_engine")


def _extract_docx_text(path: str) -> str:
    lines = []
    try:
        with zipfile.ZipFile(path) as z:
            if "word/document.xml" not in z.namelist():
                return ""
            xml_bytes = z.read("word/document.xml")
        root = ET.fromstring(xml_bytes)
        ns_w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
        for elem in root.iter():
            if elem.tag == ns_w + "p":
                texts = [t.text for t in elem.iter(ns_w + "t") if t.text]
                if texts:
                    lines.append("".join(texts).strip())
    except Exception:
        return ""
    return "\n".join(x for x in lines if x)


def ingest_uploaded_file(file_name: str, file_base64: str) -> dict:
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    safe_orig = os.path.basename(file_name or "uploaded_file").strip()
    ext = os.path.splitext(safe_orig)[1].lower()
    if not ext:
        ext = ".jpg"

    b64 = file_base64.split(",", 1)[1] if "," in (file_base64 or "") else (file_base64 or "")
    raw = base64.b64decode(b64)

    stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S_%f")[:19]
    saved_name = f"live_{stamp}{ext}"
    saved_path = os.path.join(UPLOAD_DIR, saved_name)
    with open(saved_path, "wb") as f:
        f.write(raw)

    file_url = f"/uploads/{saved_name}"
    preview_image_url = ""
    extracted_text = ""
    page_count = 1
    kind = "other"

    if ext in (".jpg", ".jpeg", ".png", ".webp", ".bmp"):
        kind = "image"
        preview_image_url = file_url
        try:
            res = subprocess.run([PDF_ENGINE, "ocr-image", saved_path], capture_output=True, text=True, timeout=20)
            if res.returncode == 0:
                meta = json.loads(res.stdout)
                extracted_text = (meta.get("vision_text") or "").strip()
        except Exception:
            pass

    elif ext == ".pdf":
        kind = "pdf"
        preview_png = f"live_{stamp}_p1.png"
        preview_path = os.path.join(UPLOAD_DIR, preview_png)
        try:
            r_ext = subprocess.run([PDF_ENGINE, "extract", saved_path, "12"], capture_output=True, text=True, timeout=25)
            if r_ext.returncode == 0:
                d = json.loads(r_ext.stdout)
                page_count = int(d.get("page_count") or 1)
                extracted_text = "\n\n".join(f"[第{p['page']}页] {p['text']}" for p in d.get("pages", []))
            r_ren = subprocess.run([PDF_ENGINE, "render", saved_path, "1", preview_path, "1.6"], capture_output=True, text=True, timeout=20)
            if r_ren.returncode == 0 and os.path.exists(preview_path):
                preview_image_url = f"/uploads/{preview_png}"
            # 若 PDF 为纯扫描件或 CAD 无内置文字，自动对第 1~2 页做 Apple Vision OCR
            if len(extracted_text.strip()) < 30:
                ocr_parts = []
                for pno in range(1, min(page_count, 3) + 1):
                    r_ocr = subprocess.run([PDF_ENGINE, "ocr", saved_path, str(pno)], capture_output=True, text=True, timeout=25)
                    if r_ocr.returncode == 0:
                        vt = (json.loads(r_ocr.stdout).get("vision_text") or "").strip()
                        if vt:
                            ocr_parts.append(f"[第{pno}页 OCR] {vt}")
                if ocr_parts:
                    extracted_text = "\n\n".join(ocr_parts)
        except Exception:
            pass

    elif ext == ".docx":
        kind = "docx"
        extracted_text = _extract_docx_text(saved_path)

    elif ext in (".txt", ".md", ".csv", ".json"):
        kind = "text"
        for enc in ("utf-8", "gb18030", "latin-1"):
            try:
                extracted_text = raw.decode(enc)
                break
            except Exception:
                continue

    return {
        "ok": True,
        "filename": safe_orig,
        "kind": kind,
        "size_kb": round(len(raw) / 1024.0, 1),
        "page_count": page_count,
        "file_url": file_url,
        "saved_path": saved_path,
        "preview_image_url": preview_image_url,
        "extracted_text": extracted_text[:12000],
        "char_count": len(extracted_text.strip()),
    }
