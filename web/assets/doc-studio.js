/**
 * 苏交科 2026 VI · 全平台统一「工程文档在线编辑与导出工作台」(doc-studio.js)
 * 支持：
 * 1. 分屏对照 / 富文本直接改 / 专注源码 / A4 预览 四种视图切换
 * 2. 在线修改标题、工程项目、编制人、总工复核、文档编号、签认盖章栏及配图勾选
 * 3. 一键导出矢量 PDF（纯净 A4 打印流）、可二次编辑 Word (.doc) 与 Markdown (.md)
 */
(function () {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function ensureStudioStyles() {
    if (document.getElementById('sb-docstudio-css')) return;
    const st = document.createElement('style');
    st.id = 'sb-docstudio-css';
    st.textContent = `
      #sb-doc-studio-modal .ds-shell {
        width: min(1320px, 96vw);
        height: min(880px, 93vh);
        background: #0F1A2E;
        color: #F1F5F9;
        border: 1px solid rgba(255,255,255,0.14);
        border-radius: 16px;
        box-shadow: 0 28px 70px rgba(5, 10, 24, 0.65);
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .ds-top {
        padding: 12px 18px;
        background: #13223D;
        border-bottom: 1px solid rgba(255,255,255,0.1);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }
      .ds-modes {
        display: inline-flex;
        background: #0B1528;
        padding: 3px;
        border-radius: 9px;
        border: 1px solid rgba(255,255,255,0.09);
        gap: 2px;
      }
      .ds-mode-btn {
        border: none;
        background: transparent;
        color: #94A3B8;
        font-size: 12px;
        font-weight: 700;
        padding: 5px 11px;
        border-radius: 6px;
        cursor: pointer;
      }
      .ds-mode-btn.active {
        background: #004EA2;
        color: #FFFFFF;
      }
      .ds-btn {
        border: 1px solid rgba(255,255,255,0.16);
        background: rgba(255,255,255,0.06);
        color: #F8FAFC;
        font-size: 12px;
        font-weight: 700;
        padding: 6px 12px;
        border-radius: 8px;
        cursor: pointer;
      }
      .ds-btn:hover { background: rgba(255,255,255,0.13); }
      .ds-btn-pri { background: #1D78FA; border-color: #1D78FA; color: #fff; }
      .ds-btn-pri:hover { background: #004EA2; }
      .ds-btn-gold { background: rgba(172, 130, 92, 0.24); border-color: #AC825C; color: #F5D7B8; }
      .ds-btn-gold:hover { background: rgba(172, 130, 92, 0.38); }

      .ds-meta-bar {
        padding: 10px 18px;
        background: #111E36;
        border-bottom: 1px solid rgba(255,255,255,0.08);
        display: grid;
        grid-template-columns: 2fr 1.6fr 1fr 1fr 1.2fr;
        gap: 10px;
      }
      @media (max-width: 960px) { .ds-meta-bar { grid-template-columns: 1fr 1fr; } }
      .ds-field label {
        display: block;
        font-size: 11px;
        color: #94A3B8;
        margin-bottom: 3px;
      }
      .ds-field input {
        width: 100%;
        background: #0B1528;
        border: 1px solid rgba(255,255,255,0.12);
        color: #F8FAFC;
        border-radius: 7px;
        padding: 6px 9px;
        font-size: 12.5px;
      }
      .ds-toolbar {
        padding: 8px 18px;
        background: #0F1A2E;
        border-bottom: 1px solid rgba(255,255,255,0.08);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .ds-tool-chip {
        border: 1px solid rgba(255,255,255,0.12);
        background: #162644;
        color: #E2E8F0;
        font-size: 11.5px;
        font-weight: 600;
        padding: 4px 9px;
        border-radius: 6px;
        cursor: pointer;
      }
      .ds-tool-chip:hover { border-color: #38BDF8; color: #fff; }

      .ds-body {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: 1fr 1.08fr;
      }
      .ds-body.mode-code { grid-template-columns: 1fr; }
      .ds-body.mode-code .ds-preview-pane { display: none; }
      .ds-body.mode-preview, .ds-body.mode-wysiwyg { grid-template-columns: 1fr; }
      .ds-body.mode-preview .ds-edit-pane, .ds-body.mode-wysiwyg .ds-edit-pane { display: none; }

      .ds-edit-pane {
        display: flex;
        flex-direction: column;
        border-right: 1px solid rgba(255,255,255,0.09);
        min-height: 0;
      }
      .ds-textarea {
        flex: 1;
        width: 100%;
        resize: none;
        border: none;
        outline: none;
        background: #0B1424;
        color: #E2E8F0;
        padding: 16px 18px;
        font-family: "SF Mono", "Menlo", "PingFang SC", monospace;
        font-size: 13px;
        line-height: 1.7;
      }
      .ds-img-strip {
        padding: 9px 14px;
        background: #111E36;
        border-top: 1px solid rgba(255,255,255,0.08);
        display: flex;
        align-items: center;
        gap: 10px;
        overflow-x: auto;
      }
      .ds-img-item {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        background: #17294A;
        border: 1px solid rgba(255,255,255,0.14);
        padding: 4px 9px 4px 6px;
        border-radius: 8px;
        font-size: 11.5px;
        color: #E2E8F0;
        cursor: pointer;
        white-space: nowrap;
      }
      .ds-img-item img {
        width: 38px;
        height: 26px;
        object-fit: cover;
        border-radius: 4px;
        background: #fff;
      }

      .ds-preview-pane {
        background: #1A2740;
        overflow-y: auto;
        padding: 22px;
        display: flex;
        justify-content: center;
        align-items: flex-start;
      }
      .ds-a4 {
        --bg-page: #FFFFFF;
        --bg-card: #FFFFFF;
        --bg-soft: #F8FAFC;
        --bg-subtle: #F1F5F9;
        --text-main: #171616;
        --text-body: #334155;
        --text-muted: #64748B;
        --border-main: #CBD5E1;
        --border-soft: #E2E8F0;
        --jsti-blue: #004EA2;
        --jsti-gold: #AC825C;
        width: min(760px, 100%);
        min-height: 920px;
        background: #FFFFFF;
        color: #171616;
        border-radius: 6px;
        padding: 32px 36px 42px;
        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.38);
        font-family: "PingFang SC", "Source Han Sans CN", "Microsoft YaHei", sans-serif;
        line-height: 1.68;
        font-size: 13.5px;
      }
      .ds-a4 .md-h2, .ds-a4 h2 {
        font-size: 15px;
        font-weight: 800;
        color: #004EA2 !important;
        margin: 16px 0 8px;
        padding-left: 9px;
        border-left: 3.5px solid #AC825C;
      }
      .ds-a4 .md-p, .ds-a4 .md-list, .ds-a4 li, .ds-a4 td {
        color: #1E293B !important;
      }
      .ds-a4 strong {
        color: #0F172A !important;
      }
      .ds-a4[contenteditable="true"] {
        outline: 2px solid #1D78FA;
      }
      .ds-a4-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding-bottom: 10px;
        border-bottom: 2.5px solid #004EA2;
        margin-bottom: 18px;
      }
      .ds-a4 h1.ds-doc-title {
        margin: 0 0 6px;
        font-size: 21px;
        font-weight: 800;
        color: #171616;
        line-height: 1.35;
      }
      .ds-a4 .ds-doc-sub {
        font-size: 12px;
        color: #64748B;
        margin-bottom: 16px;
      }
      .ds-a4 table {
        width: 100%;
        border-collapse: collapse;
        margin: 10px 0 14px;
        font-size: 12.5px;
      }
      .ds-a4 th, .ds-a4 td {
        border: 1px solid #CBD5E1;
        padding: 7px 9px;
        text-align: left;
        vertical-align: top;
      }
      .ds-a4 th {
        background: #F1F5F9;
        color: #0F172A;
        font-weight: 700;
      }
      .ds-a4 h2 {
        font-size: 15.5px;
        font-weight: 800;
        color: #004EA2;
        margin: 18px 0 8px;
        padding-left: 9px;
        border-left: 3.5px solid #AC825C;
      }
      .ds-a4 h3 {
        font-size: 14px;
        font-weight: 700;
        color: #1E293B;
        margin: 13px 0 6px;
      }
      .ds-sign-box {
        margin-top: 26px;
        padding-top: 14px;
        border-top: 1.5px dashed #CBD5E1;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 12px;
        font-size: 12px;
        color: #334155;
      }
      .ds-sign-cell {
        border: 1px solid #E2E8F0;
        border-radius: 6px;
        padding: 10px 12px;
        background: #FAFBFD;
      }
    `;
    document.head.appendChild(st);
  }

  function buildPrintableHtml(state, bodyHtml) {
    const origin = location.origin;
    const absBody = String(bodyHtml || '').replace(/src="\/([^"]+)"/g, `src="${origin}/$1"`);
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${esc(state.title)}</title>
<style>
  @page { size: A4; margin: 14mm 15mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #171616; background: #fff; font-family: "PingFang SC", "Microsoft YaHei", sans-serif; font-size: 13px; line-height: 1.65; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .head { display: flex; justify-content: space-between; align-items: center; padding-bottom: 9px; border-bottom: 2.5px solid #004EA2; margin-bottom: 16px; }
  h1 { margin: 0 0 5px; font-size: 20px; font-weight: 800; color: #171616; }
  .sub { font-size: 11.5px; color: #64748B; margin-bottom: 14px; }
  h2 { font-size: 15px; font-weight: 800; color: #004EA2; margin: 16px 0 7px; padding-left: 8px; border-left: 3.5px solid #AC825C; }
  h3 { font-size: 13.5px; font-weight: 700; margin: 12px 0 5px; }
  table { width: 100%; border-collapse: collapse; margin: 9px 0 13px; font-size: 12px; page-break-inside: auto; }
  tr { page-break-inside: avoid; }
  th, td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #F1F5F9; font-weight: 700; }
  .fig-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-top: 14px; }
  .fig-card { border: 1px solid #CBD5E1; border-radius: 6px; padding: 6px; page-break-inside: avoid; }
  .fig-card img { width: 100%; max-height: 220px; object-fit: contain; display: block; }
  .fig-cap { font-size: 11px; color: #475569; margin-top: 4px; text-align: center; font-weight: 600; }
  .sign-box { margin-top: 22px; padding-top: 12px; border-top: 1.5px dashed #CBD5E1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 11.5px; page-break-inside: avoid; }
  .sign-cell { border: 1px solid #CBD5E1; border-radius: 5px; padding: 9px 11px; }
</style>
</head>
<body>
${absBody}
</body>
</html>`;
  }

  function installDocStudio() {
    if (!window.SB) return;
    ensureStudioStyles();

    window.SB.openDocStudio = function (opts = {}) {
      let modal = document.getElementById('sb-doc-studio-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'sb-doc-studio-modal';
        modal.className = 'modal-backdrop';
        document.body.appendChild(modal);
      }

      const today = new Date().toISOString().slice(0, 10);
      const randNo = String(Math.floor(10 + Math.random() * 89));
      const initMd = String(opts.markdown || '').trim();
      const images = (opts.images || []).filter(x => x && x.src).map((x, idx) => ({
        id: idx,
        src: x.src,
        label: x.label || `现场附图 ${idx + 1}`,
        checked: x.checked !== false
      }));

      const state = {
        moduleLabel: opts.moduleLabel || '智能建造工程交付文档',
        title: opts.title || 'G4011 扬溧高速智能建造 AI 专项交付报告',
        project: opts.project || 'G4011 扬溧高速镇江南互通至丹徒枢纽段改扩建工程',
        author: opts.author || '现场技术/安全负责人',
        reviewer: opts.reviewer || '项目总工程师',
        docCode: opts.docCode || `JSTI-G4011-${today.replace(/-/g, '')}-${randNo}`,
        markdown: initMd,
        initMarkdown: initMd,
        withStamp: true,
        viewMode: 'split', // split | wysiwyg | code | preview
        images
      };

      modal.innerHTML = `
        <div class="ds-shell" onclick="event.stopPropagation()">
          <div class="ds-top">
            <div>
              <div style="font-size:10.5px;font-weight:800;letter-spacing:0.14em;color:#E2BA96;font-family:Roboto,sans-serif;">— EDITABLE DOCUMENT STUDIO · PDF / WORD / MD —</div>
              <div style="font-size:16px;font-weight:800;margin-top:1px;">工程文档在线编辑与导出工作台</div>
            </div>
            <div class="ds-modes">
              <button type="button" class="ds-mode-btn active" data-dsmode="split">分屏对照</button>
              <button type="button" class="ds-mode-btn" data-dsmode="wysiwyg">富文本直接改</button>
              <button type="button" class="ds-mode-btn" data-dsmode="code">专注源码</button>
              <button type="button" class="ds-mode-btn" data-dsmode="preview">A4 预览</button>
            </div>
            <div style="display:flex;gap:7px;flex-wrap:wrap;">
              <button type="button" class="ds-btn ds-btn-pri" id="ds-exp-pdf">导出 PDF ↓</button>
              <button type="button" class="ds-btn ds-btn-gold" id="ds-exp-word">导出 Word (.doc) ↓</button>
              <button type="button" class="ds-btn" id="ds-exp-md">导出 MD</button>
              <button type="button" class="ds-btn" id="ds-exp-print">打印</button>
              <button type="button" class="ds-btn" id="ds-close">关闭</button>
            </div>
          </div>

          <div class="ds-meta-bar">
            <div class="ds-field"><label>文档标题</label><input id="ds-in-title" value="${esc(state.title)}" /></div>
            <div class="ds-field"><label>所属工程项目</label><input id="ds-in-proj" value="${esc(state.project)}" /></div>
            <div class="ds-field"><label>编制 / 审查人</label><input id="ds-in-auth" value="${esc(state.author)}" /></div>
            <div class="ds-field"><label>复核 / 总工</label><input id="ds-in-rev" value="${esc(state.reviewer)}" /></div>
            <div class="ds-field"><label>文档编号</label><input id="ds-in-code" value="${esc(state.docCode)}" /></div>
          </div>

          <div class="ds-toolbar">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="ds-tool-chip" data-ins="\\n## 新增章节标题\\n">H2 章节</button>
              <button type="button" class="ds-tool-chip" data-ins="\\n### 新增小节\\n">H3 小节</button>
              <button type="button" class="ds-tool-chip" data-ins="**重点加粗内容**">加粗</button>
              <button type="button" class="ds-tool-chip" data-ins="\\n- 现场核查要点 1\\n- 现场核查要点 2\\n">要点列表</button>
              <button type="button" class="ds-tool-chip" data-ins="\\n| 检查项 | 标准要求 | 现场结论 |\\n|---|---|---|\\n| 示例项 | 符合现行规范 | 合格 |\\n">插入表格</button>
              <button type="button" class="ds-tool-chip" data-ins="\\n> 【规范强制要求】须严格按《JTG F90-2015》及有效设计变更执行。\\n">规范提示块</button>
              <button type="button" class="ds-tool-chip" style="color:#F5D7B8;border-color:rgba(172,130,92,0.5);" data-ins="\\n## 现场整改与总工审批意见\\n- **立行立改要求**：限期 2 小时内整改完毕并上传复拍照片销项。\\n- **总工复核意见**：同意按上述审查措施执行。\\n">+ 整改/审批意见栏</button>
              <button type="button" class="ds-tool-chip" id="ds-reset-md">恢复初稿</button>
            </div>
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#CBD5E1;cursor:pointer;">
              <input type="checkbox" id="ds-chk-stamp" checked style="accent-color:#1D78FA;" />
              <span>附签认盖章栏 · 实时同步预览</span>
            </label>
          </div>

          <div class="ds-body" id="ds-body">
            <div class="ds-edit-pane">
              <textarea class="ds-textarea" id="ds-md-area"></textarea>
              ${state.images.length ? `
                <div class="ds-img-strip">
                  <span style="font-size:11.5px;color:#94A3B8;flex-shrink:0;">附带配图：</span>
                  ${state.images.map((im, i) => `
                    <label class="ds-img-item">
                      <input type="checkbox" data-imgidx="${i}" ${im.checked ? 'checked' : ''} style="accent-color:#1D78FA;" />
                      <img src="${im.src}" alt="${esc(im.label)}" />
                      <span>${esc(im.label)}</span>
                    </label>
                  `).join('')}
                </div>
              ` : ''}
            </div>
            <div class="ds-preview-pane">
              <div class="ds-a4" id="ds-a4-sheet"></div>
            </div>
          </div>
        </div>
      `;

      const ta = modal.querySelector('#ds-md-area');
      const sheet = modal.querySelector('#ds-a4-sheet');
      ta.value = state.markdown;

      const renderA4 = () => {
        if (state.viewMode === 'wysiwyg' && document.activeElement === sheet) return;
        const checkedImgs = state.images.filter(x => x.checked);
        const figsHtml = checkedImgs.length ? `
          <h2>附：现场实测框选与工程图纸留证</h2>
          <div class="fig-grid" style="display:grid;grid-template-columns:repeat(${checkedImgs.length === 1 ? 1 : 2},minmax(0,1fr));gap:12px;margin-top:10px;">
            ${checkedImgs.map(im => `
              <div class="fig-card" style="border:1px solid #CBD5E1;border-radius:6px;padding:8px;background:#FAFBFD;">
                <img src="${im.src}" alt="${esc(im.label)}" style="width:100%;max-height:240px;object-fit:contain;display:block;border-radius:4px;background:#fff;" />
                <div class="fig-cap" style="font-size:11.5px;color:#475569;margin-top:6px;text-align:center;font-weight:600;">${esc(im.label)}</div>
              </div>
            `).join('')}
          </div>
        ` : '';

        const stampHtml = state.withStamp ? `
          <div class="ds-sign-box sign-box">
            <div class="ds-sign-cell sign-cell">
              <div style="font-weight:700;color:#0F172A;">编制 / 现场巡检人</div>
              <div style="margin-top:6px;">签名：${esc(state.author)}</div>
              <div style="margin-top:4px;color:#64748B;">日期：${today}</div>
            </div>
            <div class="ds-sign-cell sign-cell">
              <div style="font-weight:700;color:#0F172A;">安全 / 质量总监复核</div>
              <div style="margin-top:6px;">意见：已核对规范条文与现场证据</div>
              <div style="margin-top:4px;color:#64748B;">日期：${today}</div>
            </div>
            <div class="ds-sign-cell sign-cell">
              <div style="font-weight:700;color:#0F172A;">项目总工程师签认（盖章）</div>
              <div style="margin-top:6px;">签批：${esc(state.reviewer)}</div>
              <div style="margin-top:4px;color:#64748B;">状态：□ 准予放行  □ 限期整改</div>
            </div>
          </div>
        ` : '';

        sheet.innerHTML = `
          <div class="ds-a4-head head" style="flex-wrap:wrap;gap:8px;">
            <div style="display:flex;align-items:center;gap:9px;white-space:nowrap;">
              <img src="/assets/brand/jsti-logo-transparent.png" alt="JSTI" style="height:18px;width:auto;" />
              <span style="font-size:12px;font-weight:800;color:#004EA2;">苏交科 · ${esc(state.moduleLabel)}</span>
            </div>
            <div style="font-size:11px;color:#64748B;font-family:Roboto,monospace;white-space:nowrap;">${esc(state.docCode)} · ${today}</div>
          </div>
          <h1 class="ds-doc-title">${esc(state.title)}</h1>
          <div class="ds-doc-sub sub">工程项目：${esc(state.project)} ｜ 编制：${esc(state.author)} ｜ 复核：${esc(state.reviewer)}</div>
          <div class="ds-prose">${SB.renderMarkdown(state.markdown)}</div>
          ${figsHtml}
          ${stampHtml}
        `;
      };

      renderA4();
      this.openModal('sb-doc-studio-modal');

      ta.addEventListener('input', () => {
        state.markdown = ta.value;
        renderA4();
      });

      ['title', 'proj', 'auth', 'rev', 'code'].forEach(k => {
        const mapKey = { title: 'title', proj: 'project', auth: 'author', rev: 'reviewer', code: 'docCode' }[k];
        modal.querySelector(`#ds-in-${k}`).addEventListener('input', (e) => {
          state[mapKey] = e.target.value;
          renderA4();
        });
      });

      modal.querySelector('#ds-chk-stamp').addEventListener('change', (e) => {
        state.withStamp = e.target.checked;
        renderA4();
      });

      modal.querySelectorAll('[data-imgidx]').forEach(chk => {
        chk.addEventListener('change', () => {
          state.images[+chk.dataset.imgidx].checked = chk.checked;
          renderA4();
        });
      });

      modal.querySelectorAll('[data-ins]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ins = btn.dataset.ins.replace(/\\n/g, '\n');
          const start = ta.selectionStart || ta.value.length;
          const end = ta.selectionEnd || ta.value.length;
          ta.value = ta.value.slice(0, start) + ins + ta.value.slice(end);
          state.markdown = ta.value;
          renderA4();
          ta.focus();
        });
      });

      modal.querySelector('#ds-reset-md').addEventListener('click', () => {
        ta.value = state.initMarkdown;
        state.markdown = state.initMarkdown;
        renderA4();
      });

      modal.querySelectorAll('[data-dsmode]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.viewMode = btn.dataset.dsmode;
          modal.querySelectorAll('[data-dsmode]').forEach(b => b.classList.toggle('active', b === btn));
          const bodyEl = modal.querySelector('#ds-body');
          bodyEl.className = 'ds-body' + (state.viewMode === 'split' ? '' : ` mode-${state.viewMode}`);
          sheet.contentEditable = state.viewMode === 'wysiwyg' ? 'true' : 'false';
          if (state.viewMode === 'wysiwyg') sheet.focus();
        });
      });

      const exportNativePdf = async (openInNewTab = false) => {
        const pdfBtn = modal.querySelector('#ds-exp-pdf');
        const origTxt = pdfBtn.textContent;
        pdfBtn.textContent = '正在生成 PDF…';
        pdfBtn.disabled = true;
        try {
          const html = buildPrintableHtml(state, sheet.innerHTML);
          const r = await SB.post('/api/export/pdf', { html, title: state.title });
          if (!r || !r.ok || !r.pdf_base64) {
            alert('PDF 导出失败：' + ((r && r.error) || '未知错误'));
            return;
          }
          if (openInNewTab && r.pdf_url) {
            window.open(r.pdf_url, '_blank');
            return;
          }
          const bin = atob(r.pdf_base64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], { type: 'application/pdf' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `${state.docCode}_${state.title.replace(/[\\/:*?"<>|]/g, '_')}.pdf`;
          a.click();
          pdfBtn.textContent = `已导出 (${r.page_count || 1}页) ✓`;
          setTimeout(() => { pdfBtn.textContent = origTxt; }, 1800);
        } finally {
          pdfBtn.disabled = false;
          if (pdfBtn.textContent === '正在生成 PDF…') pdfBtn.textContent = origTxt;
        }
      };

      modal.querySelector('#ds-exp-pdf').addEventListener('click', () => exportNativePdf(false));
      modal.querySelector('#ds-exp-print').addEventListener('click', () => exportNativePdf(true));

      modal.querySelector('#ds-exp-word').addEventListener('click', () => {
        const wordHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(state.title)}</title></head><body>${buildPrintableHtml(state, sheet.innerHTML)}</body></html>`;
        const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${state.docCode}_${state.title.replace(/[\\/:*?"<>|]/g, '_')}.doc`;
        a.click();
      });

      modal.querySelector('#ds-exp-md').addEventListener('click', () => {
        const fullMd = `# ${state.title}\n\n> 项目：${state.project} ｜ 编号：${state.docCode} ｜ 编制：${state.author} ｜ 复核：${state.reviewer}\n\n${state.markdown}`;
        const blob = new Blob([fullMd], { type: 'text/markdown;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${state.docCode}.md`;
        a.click();
      });

      modal.querySelector('#ds-close').addEventListener('click', () => {
        this.closeModal('sb-doc-studio-modal');
      });
      modal.onclick = () => this.closeModal('sb-doc-studio-modal');
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installDocStudio);
  } else {
    installDocStudio();
  }
})();
