# 苏交科 JSTI · 智能建造 AI 质量安全管理五大应用平台（含提报方案演示总站 & 12 组 29 人实测成果）

<p align="left">
  <img src="./web/assets/brand/jsti-logo-transparent.png" alt="JSTI 苏交科集团" height="38" />
</p>

> **苏交科集团股份有限公司（STOCK `300284`）2026 企业 VI 定制版 · G4011 扬溧高速镇江南互通至丹徒枢纽段改扩建工程**  
> 基于 **`7.9 GB` / `1,180` 份真实工程设计成果与现行规范**（`38` 册 G4011 签章施工图 + `921` 本现行有效规范 + 自动硬隔离 `220` 本废止旧标），构建 **「1 套多模态中台 + 3 类确定性/视觉引擎 + 5 大工程智能体 + 在线可编辑矢量 A4 PDF 签章交付」** 一体化平台。

![苏交科智能建造AI提报方案与实机演示总门户](./docs/screenshots/01_pitch_portal_hero.png)

---

## 一、三大可视化门户与五大业务工作台路由

本地启动后默认监听 `8988`（或 `./start.sh` 默认 `8899`），全站已实现双向导航打通：

| 门户 / 模块 | 访问路径 | 核心定位与已验证能力 |
| :--- | :--- | :--- |
| **提报方案演示总站（汇报主入口）** | `/pitch.html` | 集成 `1+3+5` 五层架构、G4011 CAD 原页直览、**页内五模块内嵌实机演示舱**、**12 组 29 人视觉实测报告**、A4 PDF 导出展示与现场专家临时出题实测台 |
| **AI 智能体双模前台** | `/` (`index.html`) | 支持「多轮对话模式 ⇄ 工作流直出模式」，各模块独立上下文隔离，附件框支持现场直传 `图片 / PDF / Word / MD` |
| **专业工作台后台总览** | `/workbench.html` | 五大业务子系统数据看板、5 幅 G4011 真实施工图原页高清预览与 1,180 份本地档案速查 |
| **01 安全技术交底与教育动画** | `/modules/safety-briefing.html` | 15 条 1080P 三风格交底成片 + 4 幕 AR 旁白 + 现场上传危大方案自动抽要素 + 扫码考核留痕 |
| **02 质量通病一键查询与预防** | `/modules/quality-defects.html` | 桥梁/路基/软基五元组通病库 + 现场上传病害图/文档智能匹配 + 班前必查勾选表与预防卡导出 |
| **03 AI 视觉现场违规识别** | `/modules/vision-monitor.html` | **⚡智能切换（端侧 0.22s ⇄ 视觉大模型 IoU 锚点融合）**，支持安全帽（含颜色）/反光衣/安全带逐人框选与派单闭环 |
| **04 技术规范与设计图纸智搜** | `/modules/rag-assistant.html` | 921 本现行规范 + 38 册图纸双轨召回，220 本废止标硬隔离，支持上传图纸截图/PDF 实时 OCR 联查 |
| **05 图纸变更冲突核查与审图** | `/modules/conflict-check.html` | 支持现场上传专项施工方案 PDF/Word 全文扫雷废止旧标，按《JTG/T D21-2017》确定性复算线形几何指标 |

| AI 智能体双模前台（`index.html`） | 在线可编辑 A4 PDF 导出工作台（`SB.openDocStudio`） |
| :---: | :---: |
| ![AI智能体对话前台](./docs/screenshots/02_ai_agent_frontend.png) | ![在线编辑与PDF导出工作台](./docs/screenshots/04_editable_doc_studio.png) |

---

## 二、核心测试结论与 12 组 29 人视觉识别实测成果

> 完整专项测试报告与大图对比请查阅：[`docs/VISION_BENCHMARK_AND_EXPORT_REPORT.md`](./docs/VISION_BENCHMARK_AND_EXPORT_REPORT.md)

### 1. 四方案量化准确率与耗时横评

| 评测引擎方案 | 测试样本范围 | 人员召回率 | 安全帽准确率 | 反光背心准确率 | 帽+衣双维全对率 | 单图平均耗时 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| 修复前旧版端侧 Vision（单整图） | 复杂实拍 `U1~U3` + `G1~G3`（6 张 / 18 人） | 61.1% (11/18) | 61.1% | 61.1% | **55.6%** (10/18) | 0.11 s |
| 修复后端侧 Apple Vision（4 分块 + 亮蓝帽/肤色校准） | 复杂实拍 `U1~U3` + `G1~G3`（6 张 / 18 人） | 72.2% (13/18) | 72.2% | 72.2% | **72.2%** (13/18) | **0.22 s** |
| **⚡智能切换融合模式（推荐默认 · 视觉大模型 + 端侧锚点）** | 复杂实拍 `U1~U3` + `G1~G3`（6 张 / 18 人） | **100.0%** | **100.0%** | **100.0%** | **100.0% (18/18)** | 9.6 s（离线 0.22 s 兜底） |
| **样本库基准集验收（`S1~S6` 双引擎一致性）** | 标准监控集（6 张 / 11 人） | **100.0%** | **100.0%** | **100.0%** | **100.0% (11/11)** | 0.22 s ~ 8.5 s |

### 2. 高难度现场实拍左右框选对比实证

![U3 室内满堂脚手架6人多层遮挡实测对比](./web/assets/pitch-bench/u3_scaffold_6p.jpg)

| U2 · 爬梯仰拍灯具安装（亮蓝帽+灰衣未穿反光背心） | G3 · 桥面钢筋网大俯角 4 人深度弯腰作业 |
| :---: | :---: |
| ![U2 爬梯灯具对比](./web/assets/pitch-bench/u2_ladder_lamp.jpg) | ![G3 桥面钢筋对比](./web/assets/pitch-bench/g3_bridge_rebar.jpg) |

---

## 三、工程文档在线编辑与原生矢量 A4 PDF 签章交付

全站前后台全部 5 大模块均已接入统一的 `SB.openDocStudio` 在线文档工作台与 `POST /api/export/pdf` 后端原生 `WebKit + CoreGraphics` 矢量 PDF 引擎：
- **所见即所得双模改稿**：支持「分屏对照」、「富文本纸面直接改」、「专注 Markdown 源码」、「A4 预览」，可现场修改标题、工程名称、单据编号、编制/总工姓名并勾选留证配图。
- **零弹窗崩溃、零空白尾页**：由 `tools/bin/pdf_engine html-to-pdf` 自动内联苏交科双色 Logo 与高清框选图，一键直出多页标准 A4 `.pdf`、可编辑 `.doc` 与 `.md`。
- **真实导出 PDF 样张**：[`docs/exports/JSTI_G4011_现场AI视觉安全巡检与整改通知单_样张.pdf`](./docs/exports/JSTI_G4011_现场AI视觉安全巡检与整改通知单_样张.pdf)

<p align="center">
  <img src="./docs/screenshots/05_exported_vector_a4_pdf.png" alt="原生导出的苏交科矢量A4巡检通知单" width="680" />
</p>

---

## 四、快速启动指南

### 1. 环境要求
- **操作系统**：macOS（内置原生 `PDFKit + Vision + WebKit + CoreGraphics` 加速二进制 `tools/bin/pdf_engine`）与 Python 3.9+（零第三方 `pip` 依赖，开箱即跑）。
- **可选挂载 7.9 GB 原始工程资料库**：将 `AI审图资料` 软链接或放置于 `data/AI审图资料`（仓库已内置 `data/smart_construction.db` 全量索引、`web/assets/cad-previews/` 及 `data/page_cache/` 15 幅核心图纸预渲染缓存，未挂载大文件包亦可完整运行演示）。

### 2. 一键启动
```bash
# 方式 A：指定端口直接启动（推荐 8988）
python3 server/app.py 8988

# 方式 B：使用启动脚本（支持自动编译 tools/pdf_engine.swift）
PORT=8988 ./start.sh
```
启动后浏览器打开：
- **提报方案演示总站**：`http://127.0.0.1:8988/pitch.html`
- **AI 对话智能体前台**：`http://127.0.0.1:8988/`
- **专业工作台后台**：`http://127.0.0.1:8988/workbench.html`

---

## 五、仓库目录结构

```text
smart-construction-platform/
├── README.md                                  # 项目总览、12组29人实测成果与快速启动说明
├── start.sh                                   # 动态路径自检、Swift 原生引擎编译与服务启动脚本
├── web/
│   ├── pitch.html                             # 【汇报主入口】苏交科 2026 VI 提报方案与实机演示总站
│   ├── index.html                             # AI 智能体双模前台（对话模式 ⇄ 工作流直出模式）
│   ├── workbench.html                         # 五大专业工作台后台总览
│   ├── modules/                               # 01~05 独立工程业务子系统页面
│   └── assets/
│       ├── brand/                             # 苏交科 2026 官方双色/反白 Logo 与互通立交视觉底图
│       ├── cad-previews/                      # G4011 扬溧高速 5 幅签章 CAD 施工图高清预览
│       ├── pitch-bench/                       # 12组29人视觉识别左右框选对比大图与导出工作台实景
│       ├── doc-studio.js                      # 在线可编辑工程文档与原生矢量 A4 PDF / Word 导出组件
│       ├── agent-ui.js                        # 前台多模态智能体交互与 Bento 结果卡片渲染器
│       ├── common.js                          # 公共顶栏、需求溯源弹窗、源文件清单与 PDF 原页查看器
│       └── theme.css                          # 苏交科 2026 画册纸白 / 深海夜览双主题设计系统
├── server/
│   ├── app.py                                 # 零依赖多线程 HTTP 服务（含 /api/upload/ingest 与 /api/export/pdf）
│   └── engines/
│       ├── vision_vlm.py                      # ⚡智能切换双模视觉引擎（VLM 逐人坐标 + Apple Vision IoU 锚点融合）
│       ├── file_ingest.py                     # 现场 PDF / Word / 图片多模态实时解析与 2.2x OCR 引擎
│       ├── rag_engine.py                      # 1,180 份工程档案混合检索与 220 本废止规范硬隔离引擎
│       ├── conflict_engine.py                 # 图纸变更与现行规范冲突核查引擎
│       ├── audit_engine.py                    # JTG/T D21-2017 互通线形确定性复算与专项方案审查引擎
│       ├── agent_router.py                    # 五大场景意图路由与多模态证据组装中枢
│       └── llm_client.py                      # 云端 API / 本机 Ollama / 本地确定性引擎三通道适配器
├── tools/
│   ├── pdf_engine.swift                       # macOS 原生 PDFKit + Vision 4分块检测 + WebKit 矢量 A4 PDF 源码
│   └── bin/pdf_engine                         # 预编译原生加速可执行文件
├── data/
│   ├── smart_construction.db                  # 已治理 SQLite 全文索引与业务闭环库（已清除一切硬编码绝对路径）
│   ├── page_cache/                            # 15 幅高频 G4011 CAD 施工图与核心规范原页预渲染 PNG
│   ├── test_samples/                          # 五大模块现场实测样本图集
│   └── generated_videos/                      # 15 条 1080P 三风格 AI 安全交底教学成片
└── docs/
    ├── VISION_BENCHMARK_AND_EXPORT_REPORT.md  # 12组29人视觉识别专项测试结论与矢量 PDF 导出完整报告
    ├── TECH_DESIGN.md                         # 平台总体技术架构设计文档
    ├── REQUIREMENTS_SOURCE.md                 # 原始 Excel 场景应用建议清单逐字溯源文档
    ├── exports/                               # 原生导出的苏交科矢量 A4 签章报告 PDF 样张
    └── screenshots/                           # 提报总站、AI前台、专业后台与 PDF 导出工作台实机截图
```
