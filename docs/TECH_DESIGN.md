# 智能建造 AI 五大应用本地平台 · 技术设计文档（V1.0）

> **项目定位**：面向 `G4011 扬溧高速镇江南互通至丹徒枢纽段改扩建工程` 的智能建造 AI 本地原型与验证平台。  
> **本地数据底座**：`/Users/wy/Desktop/智能建造/AI审图资料`（共 **7.9 GB / 1,180 个文件**：38 册工程设计成果 + 1,141 本规范标准库 + 1 份互通审图交付物范例）。  
> **运行方式**：本地一键启动 Web 服务（`http://127.0.0.1:8899`），首页呈现 **5 大核心模块入口卡片**，点击后分别进入 5 个独立业务子系统，全部基于本地真实资料与 SQLite 数据库持久化运行。

---

## 一、总体架构与双层演进策略

本平台严格遵循**“1 套工程多模态中台底座 + 3 类专用引擎 + 5 大业务子系统”**的标准化分层架构，同时针对本机 Apple Silicon macOS 环境做了**零重型依赖、真数据可运行**的轻量化落地实现，并预留平滑升级至生产集群的接口映射：

| 架构层级 | 本地可运行原型实现（本仓库落地） | 生产级集群推荐技术栈（GitHub 开源对标） | 参考开源项目来源 |
| :--- | :--- | :--- | :--- |
| **L1 数据与治理层** | `build_knowledge_base.py`：全量扫描 1,180 文件，自动识别并隔离 **220 本 `（废止）` 旧标**，建立版本谱系 | `PostgreSQL` 版本谱系 + `Playwright` 交通部标准自动追踪 | [infiniflow/ragflow](https://github.com/infiniflow/ragflow) |
| **L2 文档与视觉解析层** | macOS 原生编译二进制 `tools/bin/pdf_engine`（基于 `PDFKit` + `Vision`）：原生矢量抽字、任意页 2x 高清 PNG 渲染、Apple Vision 视觉重识别 OCR 对比 | `MinerU` / `Docling` + `PaddleOCR (PP-StructureV3)` + `ezdxf` | [opendatalab/MinerU](https://github.com/opendatalab/MinerU)<br>[docling-project/docling](https://github.com/docling-project/docling)<br>[PaddlePaddle/PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) |
| **L3 存储与混合索引层** | `SQLite 3 + FTS5 (BM25)` + 领域元数据过滤 + 轻量条文互引关系表 + `page_cache/` 高清原页缓存 | `PostgreSQL + pgvector` / `Qdrant` + `LightRAG` + `MinIO` | [HKUDS/LightRAG](https://github.com/HKUDS/LightRAG)<br>[FlagOpen/FlagEmbedding](https://github.com/FlagOpen/FlagEmbedding) |
| **L4 引擎 A：交底动画** | 结构化风险要素抽取 + 4 幕参数化 Canvas 动态安全动画 + 浏览器中文语音旁白 + 扫码答题与总工签审入库 | `OpenMAIC` + `Remotion` / `Manim` + `CosyVoice` + `FFmpeg` | [THU-MAIC/OpenMAIC](https://github.com/THU-MAIC/OpenMAIC)<br>[harry0703/MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo)<br>[remotion-dev/remotion](https://github.com/remotion-dev/remotion) |
| **L4 引擎 B：RAG 与规则审图** | `rag_engine.py`（废止硬过滤 + FTS5/BM25 + 工程同义词扩展 + 冲突对齐）+ `audit_engine.py`（`JTG/T D21-2014` 确定性数值引擎 + 220 本废止规范方案扫描器） | `Haystack` / `Dify` + `BGE-M3` + `BGE-Reranker-v2-m3` + `SymPy` / `Pint` / `jsonschema` + `Ragas` | [deepset-ai/haystack](https://github.com/deepset-ai/haystack)<br>[langgenius/dify](https://github.com/langgenius/dify)<br>[vibrantlabsai/ragas](https://github.com/vibrantlabsai/ragas) |
| **L4 引擎 C：现场视觉识别** | 多工点实时监控模拟 + 支持上传真实工地照片调用 `Vision VNDetectHumanRectanglesRequest` 人员检测 + 安全帽/反光衣色彩判定 + ROI 电子围栏 + 告警派单/误报入池 | `PaddleDetection (PP-YOLOE+, Apache-2.0)` + `ByteTrack` + `Supervision` + `Mosquitto MQTT` + `CVAT/FiftyOne` | [PaddlePaddle/PaddleDetection](https://github.com/PaddlePaddle/PaddleDetection)<br>[roboflow/supervision](https://github.com/roboflow/supervision)<br>[ifzhang/ByteTrack](https://github.com/ifzhang/ByteTrack) |
| **L5 前端交互门户** | 清爽高对比度蓝白/深色双模多页应用（`web/index.html` 5 大模块卡片首页 + 5 个独立子页面 + 本地真实 PDF 原页高清弹窗预览） | `Vue 3 / React` + `Keycloak` RBAC 标段权限隔离 | — |

---

## 二、五大模块与本地 7.9GB 真实源文件映射关系

| 模块入口 | 对应编号 | 核心落地功能（本平台实装） | 绑定的本地真实源文件（`AI审图资料/`） |
| :--- | :--- | :--- | :--- |
| **模块 1：AI安全技术交底 / 安全教育动画** | 安全-1 (C3) | 关联本地安全规范与施工组织，抽取高处/吊装/有限空间危险源与控制条文，生成 4 幕动态安全动画 + 中文语音旁白 + 班前测验判分与总工签审入库 | `03施设/23 施工组织`、`16 丹徒枢纽E匝道桥`、`10 上党C匝道顶升`、`22 谷阳下穿地道`；`JTG F90-2015`、`JTT 1516-2024`、`JTT 1508-2024`、`JTT 1375.2-2025` |
| **模块 2：质量通病一键查询与班前预防** | 质量-18 (C20) | 按桥梁/路基拓宽/软基处理/路面检索五元组通病知识，支持现场必查清单勾选存库、新增项目通病案例、一键导出班前预防交底卡 | `03施设/03 路基`、`05 特殊路基`、`08 桥梁`、`15~19 丹徒枢纽桥`；`JTGT 3650-2020`、`JTGT 3610-2019`、`JTGT D31-02-2013`、`DB32 T 2283-2024`、`JTG 5120-2021` |
| **模块 3：AI视觉现场违规识别** | 安全-6 (C8) | 3 路工点模拟视频流 + **真实上传工地图片调用 macOS Vision 人物检测与 PPE 安全帽/反光衣分析 + 多边形禁区越界判断** + 派单整改/误报入池持久化 | 规则与布点依据：`JTT 1508-2024`、`JTT 1498-2024`、`JTT 1507-2024`、`JTG F90-2015`；`03施设/15,17,18 丹徒枢纽桥`、`08 龚家湾大桥` |
| **模块 4：AI辅助查询技术规范与设计图纸** | 质量-8 (C10) | 检索本地全部 1,180 个文件与重点规范/施工图真实页级索引；支持**开关废止标过滤**直观对比、变更单冲突核查、**点击条文直接高清渲染本地真实 PDF 原页**、以及**Vision 视觉重识别修复隐藏 OCR 乱码演示** | 全量 38 册 `G4011` 图纸 + 全量 1,141 本规范（921 本现行 + 220 本废止隔离）；重点建立页级全文索引覆盖 18 本核心施工图与规范 |
| **模块 5：图纸与专项方案AI合规审查** | 审图闭环<br>(质量-4/安全-8) | 真实解析本地《珥陵互通审核报告.docx》全量 9 条审查表；提供 **JTG/T D21-2014 确定性互通线形指标复算引擎** + **专项施工方案废止规范自动扫描器**（用本地 220 本废止库真实扫雷），支持总工逐条采纳签认入库 | `交付物-珥陵互通主线及匝道线形指标审核报告.docx`；`03施设/11 镇江南互通`、`12 上党互通`、`13 丹徒枢纽路线`；`JTGT D21-2014`、`JTG D20-2017`、`JTG B01-2014`、`JTG F90-2015` |

---

## 三、本地知识库治理与混合检索关键设计

1. **废止规范准入隔离（解决 19.3% 过期污染）**：入库脚本自动解析 1,141 本规范文件名中的标准编号（如 `JTG F90-2015`、`JTJ 041-2000`）与 `废止` 标识，打标 `status = 'deprecated'`（共 220 本），建立“旧标 → 推荐现行替代标准”映射表。在线检索默认执行 `WHERE status = 'active'` 硬过滤，同时开放开关供演示对比。
2. **双模 PDF 解析与按需高清原页渲染**：
   * 建库阶段通过原生 `pdf_engine` 快速提取核心规范与 G4011 施工图目录及关键页文本，写入 `SQLite FTS5` 倒排索引。
   * 针对本地扫描版规范（如 `JTG F90-2015`、`JTGT 3650-2020`）内置隐藏 OCR 层的乱码问题（如 `10Ω → lOOa`、`≤10% → 三三 10`），提供 `/api/pdf/ocr` 接口实时调用 Apple `Vision VNRecognizeTextRequest`（简体中文高精度识别）现场重解析原页图像，直观展示净化对比效果。
   * 任意检索结果点击「查看原件第 X 页」时，调用 `/api/pdf/render?doc_id=...&page=...` 实时渲染对应本地 PDF 页面为高清 PNG 并缓存至 `data/page_cache/`。
3. **三项不可突破的工程红线**：
   * **确定性计算不交由大模型拍脑袋**：互通线形半径/纵坡/合成坡度/竖曲线判断全部由 `audit_engine.py` 对照 `JTG/T D21-2014` 表 5.5.1~8.3.3 精确计算。
   * **强制证据溯源**：所有规范问答和审图结论必须绑定 `doc_id`、文件名与页码，支持一键打开原页核对。
   * **人机协同留痕**：交底签审、通病检查表勾选、视觉告警派单/误报反馈、审图总工签认全部持久化到 SQLite，重启服务不丢失。

---

## 四、SQLite 数据模型与核心 REST API 契约

### 数据库表结构（`data/smart_construction.db`）
* `documents`：全量 1,180 个本地文件的元数据（`id`, `rel_path`, `filename`, `category`, `sub_category`, `std_code`, `status` [`active`/`deprecated`], `size_mb`, `page_count`, `project_tags`, `replaced_by`）
* `doc_pages` + `doc_pages_fts` (FTS5)：已抽取页级全文内容的规范与施工图页面，支持 BM25 排序与高亮片段提取
* `briefing_records`：安全-1 交底视频签审状态、班前扫码考核姓名/分数/时间留痕
* `quality_defects` + `defect_check_logs`：质量-18 通病五元组主表与现场班前勾选留痕记录
* `vision_alerts`：安全-6 违规识别事件流、上传图片检测结果、派单整改与误报回流状态
* `audit_items` + `audit_runs`：审图模块 5 的逐条审查结论、人工签认状态与方案扫描记录

### REST API 清单（`server/app.py`，默认端口 `8899`）
* `GET /api/overview`：首页 5 大模块实时统计指标与本地数据健康度
* `GET /api/documents`：按模块、分类、状态（现行/废止）检索本地 1,180 个真实源文件清单
* `GET /api/rag/search?q=...&include_deprecated=0&scope=all`：质量-8 混合检索 + 变更冲突提示 + 关联规范推荐
* `GET /api/pdf/render?doc_id=...&page=...`：实时渲染本地 PDF 指定页为高清 PNG
* `GET /api/pdf/ocr?doc_id=...&page=...`：对比 PDF 内置隐藏文本层 vs Apple Vision 高精度视觉重识别结果
* `GET/POST /api/briefing/...`：获取高危交底模板、提交总工签审、提交班前扫码答题记录
* `GET/POST /api/defects/...`：查询质量通病、保存现场检查打勾记录、新增项目通病
* `GET/POST /api/vision/...`：获取告警列表、状态流转（派单整改/标记误报）、`POST /api/vision/analyze` 上传真实工地图片执行视觉人物与安全装备分析
* `GET/POST /api/audit/...`：读取本地《珥陵互通审核报告.docx》全量解析结果、`POST /api/audit/calc-interchange` 确定性线形指标复算、`POST /api/audit/scan-plan` 扫描方案文本误引废止规范、`POST /api/audit/sign` 保存总工签认状态
