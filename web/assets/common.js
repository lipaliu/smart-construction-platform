/**
 * 苏交科 2026 VI 公共中台组件：
 * 1. 品牌顶栏 + Motion Shared-Layout 弹簧导航滑块
 * 2. 纤细线框建筑风格 SVG 图标库（全面告别 Emoji 廉价感）
 * 3. 需求介绍弹窗（每个模块独立按钮，简洁精准、不漏关键点）
 * 4. 清晰的「本项目本地源文件总览」点击式弹窗（彻底释放首屏空间，点开看全貌）
 * 5. 本地真实 PDF 原页高清渲染 + Apple Vision 视觉重识别对比弹窗
 */
(function () {
  if (localStorage.getItem('sb_theme') === 'dark') {
    document.documentElement.classList.add('dark');
  }
  if (!document.querySelector('script[src*="doc-studio.js"]')) {
    const sc = document.createElement('script');
    sc.src = '/assets/doc-studio.js';
    document.head.appendChild(sc);
  }
})();

// 1.5px 极细建筑线框 SVG 图标集（呼应苏交科 2026 画册视觉基因）
window.JSTI_ICONS = {
  briefing: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/><line x1="3" y1="20" x2="21" y2="20" stroke="var(--jsti-gold)"/></svg>`,
  defects: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z"/><polyline points="9 12 11 14 15 10"/></svg>`,
  vision: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`,
  rag: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="9" y1="8" x2="16" y2="8"/><line x1="9" y1="12" x2="14" y2="12"/></svg>`,
  audit: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><polyline points="8 16 10 18 14 14"/></svg>`,
  folder: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
  info: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="10" x2="12" y2="16"/><circle cx="12" cy="7" r="0.7" fill="currentColor"/></svg>`,
  doc: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
  lab: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><line x1="8" y1="14" x2="16" y2="14"/></svg>`,
  back: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`
};

// 四大项目原始需求权威字典（100% 逐字还原《AI智能体质量安全管理场景应用建议清单20261022（标注）.xlsx》）
window.MODULE_REQUIREMENTS = {
  p1: {
    code: '安全-1 ·「安全9项」C3',
    sheet: '安全9项',
    row: 3,
    en: 'SAFETY BRIEFING & ANIMATION',
    title: '安全-1｜AI安全技术交底 / 安全教育动画',
    scene: '探索针对高处作业、有限空间作业、起重吊装等高危工序，快速生成简易安全动画、短视频，用于班组班前交底、新工人进场安全教育，替代纯文字纸质交底。',
    understanding: '把已审批施工方案、风险清单和现场条件转成岗位化、场景化的安全交底内容。核心价值是让人员看得懂、记得住并可追溯；生成内容必须由项目经理或专项负责人确认，不能替代签字交底。',
    usage: '专项负责人选择作业类型并上传已审批方案，系统抽取工序、危险源、控制措施和应急要求，自动形成脚本、动画、字幕和测验；审核后供班前播放、APP学习、扫码确认及留痕。',
    devPlan: '建设“文档解析—风险要素抽取—交底模板—分镜生成—语音/字幕合成—人工审核—版本发布”链路。关联人员、班组、工点和方案版本，保留原文页码与引用；先覆盖吊装、支架、临电等高频工序，再扩展模板库。',
    techStack: '当前工具包：OpenMAIC、VoiceStudio、MarkItDown、Docling、Archify。开源技术：Blender、Godot、FFmpeg、PaddleOCR；知识检索采用Haystack＋FlagEmbedding，视频与脚本均保留版本及审核记录。'
  },
  p2: {
    code: '质量-18 ·「质量18项」C20',
    sheet: '质量18项',
    row: 20,
    en: 'QUALITY DEFECTS PREVENTION',
    title: '质量-18｜质量通病一键查询，提前做好预防',
    scene: '针对桥梁、路基、软基处理等施工工序，AI直接调出同类项目常见质量通病，自动给出预防办法和现场检查要点，班前交底直接拿来用，提前预判风险，少出质量问题。',
    understanding: '把项目历史问题、行业案例、规范要求和预防措施形成可检索的质量通病库，按构造物和施工阶段提前推送检查重点，并保留原始案例依据。',
    usage: '用户按工序、构件、症状或照片查询，系统返回相似案例、成因、预防措施、检查表和原文依据；开工前按计划自动推送风险卡，完工后沉淀处置效果。',
    devPlan: '建设通病分类体系、案例模板、文档/图片索引、相似检索、预防清单和反馈闭环。内容由专业人员审核，模型只基于授权知识回答；对图片相似检索先在重点缺陷类别试点。',
    techStack: '当前工具包：Docling、MarkItDown、Haystack、FlagEmbedding、LightRAG、Ragas、Phoenix、OpenMAIC。开源技术：pgvector/Qdrant、OpenCV、CLIP类视觉向量模型、MinIO。'
  },
  p3: {
    code: '安全-6 ·「安全9项」C8',
    sheet: '安全9项',
    row: 8,
    en: 'SITE VISION COMPLIANCE',
    title: '安全-6｜AI视觉现场违规识别',
    scene: '在桥梁、小构等人员密集施工区域布设高清摄像头，AI算法自动识别未戴安全帽、未系安全带、临边防护缺失等违规行为，迅速推送预警给现场管理人员，识别准确率稳定可靠，替代人工盯屏巡检，大幅降低漏检率。',
    understanding: '利用既有监控系统识别安全帽、反光背心、人员闯入、临边防护缺失和起重吊装危险区等可视觉判断事项。遵循先易后难，目标场景经样本验收后再承诺准确率。',
    usage: '接入摄像头或监控平台视频流，按全天或作业时段检测；命中规则后截取图片/短视频并立即通知，安全员在平台确认真伪、派发整改、反馈复核，误报进入样本池。',
    devPlan: '建设视频接入、抽帧、目标检测/跟踪、区域规则、事件去重、告警分发和闭环接口。先选择画面稳定、距离合适的点位做数据采集和标注，按场景分别评估精确率、召回率与漏报。',
    techStack: '当前工具包：无专用视觉模型，采用接口集成。开源技术：OpenCV、Ultralytics YOLO（需评估AGPL商用边界）或PaddleDetection、ByteTrack、FFmpeg、CVAT、FiftyOne、Mosquitto MQTT。'
  },
  p4: {
    code: '质量-8 ·「质量18项」C10',
    sheet: '质量18项',
    row: 10,
    en: 'STANDARDS & DRAWINGS RAG',
    title: '质量-8｜AI辅助查询技术规范与设计图纸（含公路规范、图纸及变更）',
    scene: '将施工标准化指南、设计图纸、行业规范构建为可检索知识库，技术人员用自然语言提问（如“0号块钢筋绑扎间距”）秒级返回图纸节点、规范条款和工艺要点；对接现行规范、施工图纸、设计变更、指挥部管理文件等资料，自动检索路基、桥梁、路面等相关技术指标、允许偏差，核对图纸与规范冲突，输出条文来源；用于质检、技术交底、质量问题核查；替代传统翻查纸质规范、标准。',
    understanding: '面向设计图纸、施工图、变更、规范、合同和方案提供带出处的问答与对象查询，并支持跨文件对比和冲突检查；答案必须显示文件名、版本、页码和原文依据。',
    usage: '用户在门户或APP按构件、里程、条款提问，系统检索相关文档并返回摘要、原文片段和可点击页码；跨文件问题展示各文件说法、版本关系和冲突点，无法确认时提示转人工。',
    devPlan: '建设文档接入与权限隔离、OCR/版面解析、图纸页分类、切片索引、混合检索、重排、证据引用、版本谱系和评测体系。按标段与角色控制检索范围，敏感内容不进入外部模型。',
    techStack: '当前工具包：Docling、LiteParse、PaddleOCR、MarkItDown、Haystack、FlagEmbedding、LightRAG、Ragas、Phoenix、Road Drawing Review KB。向量库采用pgvector或Qdrant。'
  },
  p5: {
    code: '质量-8（冲突核查）·「质量18项」C10',
    sheet: '质量18项',
    row: 10,
    en: 'DRAWING & NORM CONFLICT CHECK',
    title: '质量-8｜图纸变更与现行规范冲突核查（含公路规范、图纸及变更）',
    scene: '将施工标准化指南、设计图纸、行业规范构建为可检索知识库，技术人员用自然语言提问（如“0号块钢筋绑扎间距”）秒级返回图纸节点、规范条款和工艺要点；对接现行规范、施工图纸、设计变更、指挥部管理文件等资料，自动检索路基、桥梁、路面等相关技术指标、允许偏差，核对图纸与规范冲突，输出条文来源；用于质检、技术交底、质量问题核查；替代传统翻查纸质规范、标准。',
    understanding: '面向设计图纸、施工图、变更、规范、合同和方案提供带出处的问答与对象查询，并支持跨文件对比和冲突检查；答案必须显示文件名、版本、页码和原文依据。',
    usage: '用户在门户或APP按构件、里程、条款提问，系统检索相关文档并返回摘要、原文片段和可点击页码；跨文件问题展示各文件说法、版本关系和冲突点，无法确认时提示转人工。',
    devPlan: '建设文档接入与权限隔离、OCR/版面解析、图纸页分类、切片索引、混合检索、重排、证据引用、版本谱系和评测体系。按标段与角色控制检索范围，敏感内容不进入外部模型。',
    techStack: '当前工具包：Docling、LiteParse、PaddleOCR、MarkItDown、Haystack、FlagEmbedding、LightRAG、Ragas、Phoenix、Road Drawing Review KB。向量库采用pgvector或Qdrant。'
  }
};

window.SB = {
  /**
   * 统一模型展示名称（底层外部接口已在服务端脱敏，前端统一展示为「字节模型」）
   */
  maskModelLabel(rawModel, engineMode) {
    const s = String(rawModel || '').trim();
    if (!s) return engineMode === 'ollama' ? '离线模型' : '字节模型';
    if (s.startsWith('字节模型')) return s;
    if (/^(qwen|deepseek)/i.test(s)) return s;
    if (engineMode === 'cloud') {
      return s.includes('稳定通道') || s.includes('自动降级') ? '字节模型（稳定通道）' : '字节模型';
    }
    return s;
  },

  /**
   * 零依赖 XSS 安全 Markdown 富文本渲染器（支持表格、标题、粗体、列表、引用、代码块与状态徽章）
   */
  renderMarkdown(md) {
    const raw = String(md || '').replace(/\r\n/g, '\n').trim();
    if (!raw) return '';
    const escHtml = (t) => String(t || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const formatInline = (line) => {
      let s = escHtml(line);
      // 行内代码
      s = s.replace(/`([^`]+)`/g, '<code class="md-inline-code">$1</code>');
      // 兼容 **文本 ** 带空格的粗体写法
      s = s.replace(/\*\*([^*]+?)\*\*/g, (_, inner) => `<strong>${inner.trim()}</strong>`);
      // 关键判定高亮徽章
      s = s.replace(/【发现高危违规】/g, '<span class="md-tag-err">发现高危违规</span>');
      s = s.replace(/【现场穿戴合规】/g, '<span class="md-tag-ok">现场穿戴合规</span>');
      s = s.replace(/【存在红线冲突】/g, '<span class="md-tag-err">存在红线冲突</span>');
      return s;
    };

    const isTableSep = (line) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
    const splitRow = (line) => {
      let t = line.trim();
      if (t.startsWith('|')) t = t.slice(1);
      if (t.endsWith('|')) t = t.slice(0, -1);
      return t.split('|').map(c => c.trim());
    };

    const lines = raw.split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) { i++; continue; }

      // 围栏代码块
      if (trimmed.startsWith('```')) {
        const codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(escHtml(lines[i]));
          i++;
        }
        i++;
        out.push(`<pre class="md-code"><code>${codeLines.join('\n')}</code></pre>`);
        continue;
      }

      // 分隔线
      if (/^([-*_]){3,}$/.test(trimmed)) {
        out.push('<hr class="md-hr" />');
        i++;
        continue;
      }

      // Markdown 表格（当前行含 | 且下一行为 |---| 分隔行）
      if (trimmed.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const headers = splitRow(trimmed);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          rows.push(splitRow(lines[i]));
          i++;
        }
        const thHtml = headers.map(h => `<th>${formatInline(h)}</th>`).join('');
        const tbHtml = rows.map(r => {
          const cells = headers.map((_, ci) => `<td>${formatInline(r[ci] || '')}</td>`).join('');
          return `<tr>${cells}</tr>`;
        }).join('');
        out.push(`<div class="md-table-wrap"><table class="md-table"><thead><tr>${thHtml}</tr></thead><tbody>${tbHtml}</tbody></table></div>`);
        continue;
      }

      // 标准 # 标题
      const hm = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hm) {
        const lvl = hm[1].length;
        const cls = lvl <= 2 ? 'md-h2' : 'md-h3';
        out.push(`<div class="${cls}">${formatInline(hm[2])}</div>`);
        i++;
        continue;
      }

      // 整行纯加粗标题（如 **一、冲突清单与风险定性** 或 **模块05 冲突核查结论（...）**）
      const bm = trimmed.match(/^\*\*([^*]+?)\*\*$/);
      if (bm && bm[1].trim().length <= 56) {
        out.push(`<div class="md-section-title">${formatInline(bm[1].trim())}</div>`);
        i++;
        continue;
      }

      // 引用块
      if (trimmed.startsWith('>')) {
        const qLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          qLines.push(formatInline(lines[i].trim().replace(/^>\s?/, '')));
          i++;
        }
        out.push(`<blockquote class="md-quote">${qLines.join('<br />')}</blockquote>`);
        continue;
      }

      // 无序列表
      if (/^[-*•]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          items.push(`<li>${formatInline(lines[i].trim().replace(/^[-*•]\s+/, ''))}</li>`);
          i++;
        }
        out.push(`<ul class="md-list">${items.join('')}</ul>`);
        continue;
      }

      // 有序列表
      if (/^\d+[.)）、]\s*/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\d+[.)）、]\s*/.test(lines[i].trim())) {
          items.push(`<li>${formatInline(lines[i].trim().replace(/^\d+[.)）、]\s*/, ''))}</li>`);
          i++;
        }
        out.push(`<ol class="md-list">${items.join('')}</ol>`);
        continue;
      }

      // 普通段落（合并连续非特殊文本行）
      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith('```') &&
        !lines[i].trim().startsWith('#') &&
        !lines[i].trim().startsWith('>') &&
        !/^[-*•]\s+/.test(lines[i].trim()) &&
        !/^\d+[.)）、]\s*/.test(lines[i].trim()) &&
        !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) &&
        !/^\*\*([^*]+?)\*\*$/.test(lines[i].trim())
      ) {
        pLines.push(formatInline(lines[i].trim()));
        i++;
      }
      if (pLines.length) out.push(`<p>${pLines.join('<br />')}</p>`);
    }

    return `<div class="md-body">${out.join('')}</div>`;
  },

  async get(url) {
    const res = await fetch(url);
    return res.json();
  },
  async post(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    return res.json();
  },
  getColors() {
    const s = getComputedStyle(document.documentElement);
    return {
      bg: s.getPropertyValue('--bg-soft').trim() || '#FAFBFD',
      card: s.getPropertyValue('--bg-card').trim() || '#FFFFFF',
      subtle: s.getPropertyValue('--bg-subtle').trim() || '#EEF1F6',
      fg: s.getPropertyValue('--text-main').trim() || '#171616',
      muted: s.getPropertyValue('--text-muted').trim() || '#72706E',
      border: s.getPropertyValue('--border-main').trim() || '#CBD5E1',
      primary: s.getPropertyValue('--jsti-blue').trim() || '#004FA2',
      navy: s.getPropertyValue('--jsti-navy').trim() || '#1C3B82',
      gold: s.getPropertyValue('--jsti-gold').trim() || '#A68356',
      cyan: s.getPropertyValue('--jsti-cyan').trim() || '#118CCF',
      success: s.getPropertyValue('--success').trim() || '#2C6E49',
      warning: s.getPropertyValue('--warning').trim() || '#A66E22',
      danger: s.getPropertyValue('--danger').trim() || '#B43232'
    };
  },

  mountHeader(activeKey) {
    const navItems = [
      { key: 'home', href: '/workbench.html', label: '后台总览' },
      { key: 'p1', href: '/modules/safety-briefing.html', label: '01 安全交底' },
      { key: 'p2', href: '/modules/quality-defects.html', label: '02 质量通病' },
      { key: 'p3', href: '/modules/vision-monitor.html', label: '03 视觉识别' },
      { key: 'p4', href: '/modules/rag-assistant.html', label: '04 规范图纸' },
      { key: 'p5', href: '/modules/conflict-check.html', label: '05 冲突核查' }
    ];
    const isDark = document.documentElement.classList.contains('dark');
    const header = document.createElement('header');
    header.className = 'jsti-header';
    header.innerHTML = `
      <div class="jsti-header-inner">
        <a href="/workbench.html" class="jsti-brand">
          <span class="jsti-logo-mark">
            <img class="jsti-logo-img logo-light" src="/assets/brand/jsti-logo-transparent.png" alt="JSTI 苏交科" />
            <img class="jsti-logo-img logo-dark" src="/assets/brand/jsti-logo-darkmode.png" alt="JSTI 苏交科" />
          </span>
          <span class="jsti-brand-div"></span>
          <div style="display:flex;flex-direction:column;line-height:1.15;">
            <span style="font-weight:800;font-size:15px;letter-spacing:0.02em;">苏交科 · 智能建造工作台</span>
            <span style="font-size:10.5px;color:var(--jsti-gold);font-weight:700;letter-spacing:0.1em;font-family:Roboto,sans-serif;">STOCK 300284 · G4011 WORKBENCH</span>
          </div>
        </a>

        <nav class="jsti-nav" id="jsti-main-nav">
          <div class="jsti-nav-indicator"></div>
          ${navItems.map(n => `<a class="nav-link ${n.key === activeKey ? 'active' : ''}" href="${n.href}">${n.label}</a>`).join('')}
        </nav>

        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
          <a href="/pitch.html" class="btn btn-sm btn-gold" title="打开苏交科智能建造AI总体提报方案与实测总站">提报演示总站</a>
          <a href="/" class="btn btn-sm btn-primary" title="切换回前台对话式 AI 智能体界面">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <span>AI 对话前台</span>
          </a>
          <button id="sb-open-llm" class="btn btn-sm">模型配置</button>
          <button id="sb-open-doc" class="btn btn-sm">${JSTI_ICONS.doc}<span>技术架构</span></button>
          <button id="sb-theme-btn" class="btn btn-sm">${isDark ? '浅色画册' : '深海夜览'}</button>
        </div>
      </div>
    `;
    document.body.prepend(header);

    // 绑定 Motion Shared-Layout 弹簧滑块
    if (window.MotionKit) {
      const ctrl = MotionKit.bindSharedIndicator('#jsti-main-nav', '.nav-link', '.jsti-nav-indicator');
      if (ctrl) {
        header.querySelectorAll('.nav-link').forEach(a => {
          a.addEventListener('mouseenter', () => ctrl.update(a));
        });
        document.getElementById('jsti-main-nav').addEventListener('mouseleave', () => {
          const cur = header.querySelector('.nav-link.active');
          if (cur) ctrl.update(cur);
        });
      }
    }

    document.getElementById('sb-theme-btn').addEventListener('click', (e) => {
      const dark = document.documentElement.classList.toggle('dark');
      localStorage.setItem('sb_theme', dark ? 'dark' : 'light');
      e.target.textContent = dark ? '浅色画册' : '深海夜览';
      window.dispatchEvent(new Event('sb-theme-change'));
    });

    document.getElementById('sb-open-llm').addEventListener('click', () => this.openLlmConfigModal());
    document.getElementById('sb-open-doc').addEventListener('click', () => this.openTechDocModal());
    this.ensureModals();

    // 在 5 个子模块自动在顶栏挂载精致的「测试样本库」+「需求介绍」+「关联源文件 (N)」按钮
    if (['p1', 'p2', 'p3', 'p4', 'p5'].includes(activeKey)) {
      this.mountCompactModuleToolbar(activeKey);
    }
  },

  /**
   * 需求 1 & 需求 2 核心实现：
   * 彻底告别占满半屏的文件总览，在每个模块页头注入两个精致点击按钮：
   * 1) 「需求说明」-> 弹窗展示简洁且不漏关键点的项目需求卡片
   * 2) 「源文件清单 (N)」-> 点击后弹出清晰、层次分明的本地真实文件总览与检索
   */
  async mountCompactModuleToolbar(tag) {
    const slot = document.getElementById('module-action-slot');
    if (!slot) return;
    const reqBtn = document.createElement('button');
    reqBtn.className = 'btn btn-sm btn-gold';
    reqBtn.innerHTML = `${JSTI_ICONS.info}<span>需求介绍</span>`;
    reqBtn.addEventListener('click', () => this.openRequirementModal(tag));

    const sampleBtn = document.createElement('button');
    sampleBtn.className = 'btn btn-sm btn-primary';
    sampleBtn.id = 'sb-compact-samples-btn';
    sampleBtn.innerHTML = `${JSTI_ICONS.lab}<span>测试样本库</span>`;
    sampleBtn.addEventListener('click', () => this.openTestSamplesModal(tag));

    const fileBtn = document.createElement('button');
    fileBtn.className = 'btn btn-sm';
    fileBtn.id = 'sb-compact-files-btn';
    fileBtn.innerHTML = `${JSTI_ICONS.folder}<span>关联源文件</span>`;
    fileBtn.addEventListener('click', () => this.openModuleFilesModal(tag));

    slot.prepend(fileBtn);
    slot.prepend(reqBtn);
    slot.prepend(sampleBtn);

    // 异步更新测试样本数与源文件数徽标
    this.refreshSampleBadge(tag);
    try {
      const data = await this.get(`/api/module-files?tag=${encodeURIComponent(tag)}`);
      if (data.ok) {
        const s = data.summary;
        fileBtn.innerHTML = `${JSTI_ICONS.folder}<span>关联源文件 (${s.active_total})</span>`;
        this._moduleFilesCache = this._moduleFilesCache || {};
        this._moduleFilesCache[tag] = data;
      }
    } catch (_) {}
  },

  async refreshSampleBadge(tag) {
    try {
      const d = await this.get(`/api/test-samples?module=${encodeURIComponent(tag)}`);
      const btn = document.getElementById('sb-compact-samples-btn');
      if (btn && d.ok) {
        btn.innerHTML = `${JSTI_ICONS.lab}<span>测试样本库 (${(d.samples || []).length})</span>`;
      }
    } catch (_) {}
  },

  ensureModals() {
    if (document.getElementById('sb-pdf-modal')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <!-- 1. 需求介绍弹窗（简洁高质感、不漏关键点） -->
      <div id="sb-req-modal" class="modal-backdrop">
        <div class="modal-box" style="max-width:740px;">
          <div class="modal-head">
            <div>
              <div id="sb-req-eyebrow" class="eyebrow">REQUIREMENT BRIEF</div>
              <div id="sb-req-title" style="font-weight:800;font-size:18px;margin-top:3px;">模块需求介绍</div>
            </div>
            <button class="btn btn-sm" onclick="SB.closeModal('sb-req-modal')">关闭</button>
          </div>
          <div class="modal-body" id="sb-req-body"></div>
        </div>
      </div>

      <!-- 2. 本项目本地源文件详情弹窗（点击展开，极清晰） -->
      <div id="sb-modfiles-modal" class="modal-backdrop">
        <div class="modal-box" style="max-width:1060px;">
          <div class="modal-head">
            <div>
              <div class="eyebrow">LOCAL SOURCE INVENTORY</div>
              <div id="sb-mf-title" style="font-weight:800;font-size:17px;margin-top:2px;">本项目涉及本地源文件清单</div>
              <div id="sb-mf-sub" style="font-size:12.5px;color:var(--text-muted);margin-top:2px;"></div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <a id="sb-mf-enter" href="/" class="btn btn-sm btn-primary" style="display:none;">进入该模块</a>
              <button class="btn btn-sm" onclick="SB.closeModal('sb-modfiles-modal')">关闭</button>
            </div>
          </div>
          <div class="modal-body" id="sb-mf-body"></div>
        </div>
      </div>

      <!-- 3. 本地真实 PDF 原页高清预览 + Vision OCR 对比弹窗 -->
      <div id="sb-pdf-modal" class="modal-backdrop">
        <div class="modal-box" style="max-width:1080px;">
          <div class="modal-head">
            <div style="min-width:0;">
              <div class="eyebrow">ORIGINAL DOCUMENT VIEWER</div>
              <div id="sb-pdf-title" style="font-weight:800;font-size:15.5px;margin-top:2px;">PDF 原页预览</div>
              <div id="sb-pdf-sub" style="font-size:12px;color:var(--text-muted);font-family:monospace;"></div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button id="sb-pdf-prev" class="btn btn-sm">上一页</button>
              <span id="sb-pdf-page-ind" style="font-family:monospace;font-weight:700;font-size:13px;">P1</span>
              <button id="sb-pdf-next" class="btn btn-sm">下一页</button>
              <button id="sb-pdf-ocr-btn" class="btn btn-sm btn-gold">Vision 视觉重识对比</button>
              <button class="btn btn-sm" onclick="SB.closeModal('sb-pdf-modal')">关闭</button>
            </div>
          </div>
          <div class="modal-body" id="sb-pdf-body"></div>
        </div>
      </div>

      <!-- 4. 技术设计文档弹窗 -->
      <div id="sb-doc-modal" class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-head">
            <div>
              <div class="eyebrow">TECHNICAL ARCHITECTURE</div>
              <div style="font-weight:800;font-size:16px;margin-top:2px;">项目技术设计文档（docs/TECH_DESIGN.md）</div>
            </div>
            <button class="btn btn-sm" onclick="SB.closeModal('sb-doc-modal')">关闭</button>
          </div>
          <div class="modal-body">
            <pre id="sb-doc-content" style="white-space:pre-wrap;font-family:ui-monospace,Menlo,monospace;font-size:13px;line-height:1.75;margin:0;color:var(--text-body);"></pre>
          </div>
        </div>
      </div>

      <!-- 5. 现场测试样本库弹窗（真实工程业务输入，一键执行 & 支持上传图片/场景新增样本） -->
      <div id="sb-samples-modal" class="modal-backdrop">
        <div class="modal-box" style="max-width:1040px;">
          <div class="modal-head">
            <div>
              <div class="eyebrow">REAL SITE SCENARIOS · TEST LIBRARY</div>
              <div id="sb-ts-title" style="font-weight:800;font-size:17px;margin-top:2px;">现场测试样本库（模拟真实输入 / 一键核对输出）</div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button id="sb-ts-toggle-add" class="btn btn-sm btn-gold">+ 添加新测试样本</button>
              <button class="btn btn-sm" onclick="SB.closeModal('sb-samples-modal')">关闭</button>
            </div>
          </div>
          <div class="modal-body" id="sb-ts-body"></div>
        </div>
      </div>
      <!-- 6. 路线 C：双模大模型接入配置弹窗（云端 API / 本机 Ollama / 本地兜底） -->
      <div id="sb-llm-modal" class="modal-backdrop">
        <div class="modal-box" style="max-width:700px;">
          <div class="modal-head">
            <div>
              <div class="eyebrow">ROUTE C · HYBRID MODEL ENGINE</div>
              <div style="font-weight:800;font-size:17px;margin-top:2px;">大模型接入配置（云端 API / 本机 Ollama / 本地引擎）</div>
            </div>
            <button class="btn btn-sm" onclick="SB.closeModal('sb-llm-modal')">关闭</button>
          </div>
          <div class="modal-body" id="sb-llm-body"></div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    // 点击遮罩关闭弹窗
    ['sb-req-modal', 'sb-modfiles-modal', 'sb-pdf-modal', 'sb-doc-modal', 'sb-samples-modal', 'sb-llm-modal'].forEach(id => {
      document.getElementById(id).addEventListener('click', (e) => {
        if (e.target.id === id) this.closeModal(id);
      });
    });

    document.getElementById('sb-pdf-prev').addEventListener('click', () => {
      if (this._pdfState && this._pdfState.page > 1) {
        this.openPdfPreview(this._pdfState.docId, this._pdfState.page - 1);
      }
    });
    document.getElementById('sb-pdf-next').addEventListener('click', () => {
      if (this._pdfState && this._pdfState.page < (this._pdfState.pageCount || 9999)) {
        this.openPdfPreview(this._pdfState.docId, this._pdfState.page + 1);
      }
    });
    document.getElementById('sb-pdf-ocr-btn').addEventListener('click', async () => {
      if (!this._pdfState) return;
      const box = document.getElementById('sb-ocr-compare-box');
      if (box) box.innerHTML = '<div style="padding:12px;color:var(--jsti-blue);font-weight:600;">正在调用 Apple Vision 框架对当前页面执行高精度视觉重识别…</div>';
      const data = await this.get(`/api/pdf/ocr?doc_id=${this._pdfState.docId}&page=${this._pdfState.page}`);
      if (data.error) {
        if (box) box.innerHTML = `<div class="badge badge-err">OCR 失败：${data.error}</div>`;
        return;
      }
      if (box) {
        box.innerHTML = `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin-bottom:14px;">
            <div class="subcard" style="padding:14px;border-left:3px solid var(--danger);">
              <div style="font-weight:700;color:var(--danger);margin-bottom:6px;font-size:13px;">原 PDF 内置隐藏文本层（常见符号与断行畸变）</div>
              <pre style="white-space:pre-wrap;font-size:12px;max-height:240px;overflow:auto;margin:0;color:var(--text-body);">${(data.embedded_text || '(无内置文本层)').replace(/</g,'&lt;')}</pre>
            </div>
            <div class="subcard" style="padding:14px;border-left:3px solid var(--success);">
              <div style="font-weight:700;color:var(--success);margin-bottom:6px;font-size:13px;">Apple Vision 视觉重识别结果（2.2x 图像重解）</div>
              <pre style="white-space:pre-wrap;font-size:12px;max-height:240px;overflow:auto;margin:0;color:var(--text-body);">${(data.vision_text || '(未识别到文字)').replace(/</g,'&lt;')}</pre>
            </div>
          </div>
        `;
      }
    });
  },

  openModal(id) {
    this.ensureModals();
    document.getElementById(id).classList.add('open');
  },
  closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  },

  async openRequirementModal(tag) {
    const r = window.MODULE_REQUIREMENTS[tag];
    if (!r) return;
    this.openModal('sb-req-modal');
    document.getElementById('sb-req-eyebrow').textContent = `${r.en} · ${r.code}`;
    document.getElementById('sb-req-title').textContent = r.title;
    const body = document.getElementById('sb-req-body');
    const esc = (s) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const excelUrl = '/docs/' + encodeURIComponent('AI智能体质量安全管理场景应用建议清单20261022（标注）.xlsx');

    body.innerHTML = `
      <div style="display:grid;gap:14px;font-size:13.8px;line-height:1.7;">
        <!-- 原始需求文档链接栏 -->
        <div class="subcard" style="padding:12px 15px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="font-size:12.5px;color:var(--text-muted);">
            出处：<strong style="color:var(--text-main);">AI智能体质量安全管理场景应用建议清单20261022（标注）.xlsx</strong> ·《${esc(r.sheet)}》第 ${r.row} 行
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <a href="${excelUrl}" download class="btn btn-primary btn-sm">下载原始 Excel 清单</a>
            <button id="sb-open-req-md" class="btn btn-sm">完整溯源文档 (MD)</button>
            <button class="btn btn-sm" onclick="SB.openTechDocModal()">技术架构文档</button>
          </div>
        </div>

        <!-- 1. 应用场景（核心需求原文） -->
        <div class="subcard" style="padding:15px 18px;border-left:3.5px solid var(--jsti-blue);">
          <div style="font-size:12px;font-weight:800;color:var(--jsti-blue);letter-spacing:0.05em;margin-bottom:5px;">应用场景（${esc(r.code)} 原始需求）</div>
          <div style="color:var(--text-main);font-weight:500;">${esc(r.scene)}</div>
        </div>

        <!-- 2. 模块理解 -->
        <div class="subcard" style="padding:13px 16px;border-left:3px solid var(--jsti-gold);">
          <div style="font-size:12px;font-weight:800;color:var(--jsti-gold);margin-bottom:4px;">模块理解（D${r.row}）</div>
          <div style="color:var(--text-body);">${esc(r.understanding)}</div>
        </div>

        <!-- 3. 使用方式 -->
        <div class="subcard" style="padding:13px 16px;">
          <div style="font-size:12px;font-weight:800;color:var(--text-main);margin-bottom:4px;">使用方式（E${r.row}）</div>
          <div style="color:var(--text-body);">${esc(r.usage)}</div>
        </div>

        <!-- 4. 开发方案 -->
        <div class="subcard" style="padding:13px 16px;">
          <div style="font-size:12px;font-weight:800;color:var(--text-main);margin-bottom:4px;">开发方案（F${r.row}）</div>
          <div style="color:var(--text-body);">${esc(r.devPlan)}</div>
        </div>

        <!-- 5. 工具或技术 + 关联源文件直达 -->
        <div class="subcard" style="padding:13px 16px;display:grid;gap:10px;">
          <div>
            <div style="font-size:12px;font-weight:800;color:var(--text-main);margin-bottom:4px;">工具或技术（G${r.row}）</div>
            <div style="color:var(--text-body);">${esc(r.techStack)}</div>
          </div>
          <div style="display:flex;justify-content:flex-end;padding-top:6px;border-top:1px solid var(--border-soft);">
            <button class="btn btn-sm" onclick="SB.closeModal('sb-req-modal');SB.openModuleFilesModal('${tag}')">查看绑定本地源文件 →</button>
          </div>
        </div>
      </div>
    `;

    const mdBtn = document.getElementById('sb-open-req-md');
    if (mdBtn) {
      mdBtn.addEventListener('click', async () => {
        this.openModal('sb-doc-modal');
        const el = document.getElementById('sb-doc-content');
        el.textContent = '正在加载原始需求溯源文档…';
        try {
          const src = await this.get(`/api/requirements-source?tag=${encodeURIComponent(tag)}`);
          el.textContent = src.markdown || '文档加载失败';
        } catch (_) {
          el.textContent = '文档加载失败';
        }
      });
    }
  },

  async openModuleFilesModal(tag, showEnterLink = false) {
    this.openModal('sb-modfiles-modal');
    const routes = {
      p1: '/modules/safety-briefing.html',
      p2: '/modules/quality-defects.html',
      p3: '/modules/vision-monitor.html',
      p4: '/modules/rag-assistant.html',
      p5: '/modules/conflict-check.html'
    };
    const enterBtn = document.getElementById('sb-mf-enter');
    enterBtn.style.display = showEnterLink ? 'inline-flex' : 'none';
    enterBtn.href = routes[tag] || '/';

    const body = document.getElementById('sb-mf-body');
    document.getElementById('sb-mf-title').textContent = '正在加载本项目本地源文件清单…';
    document.getElementById('sb-mf-sub').textContent = '';
    body.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-muted);">正在聚合本地 7.9GB 真实工程资料…</div>';

    let data = this._moduleFilesCache && this._moduleFilesCache[tag];
    if (!data) {
      data = await this.get(`/api/module-files?tag=${encodeURIComponent(tag)}`);
    }
    if (!data || !data.ok) {
      body.innerHTML = '<div style="color:var(--danger);padding:20px;">加载文件清单失败</div>';
      return;
    }
    document.getElementById('sb-mf-title').textContent = data.meta.name;
    document.getElementById('sb-mf-sub').textContent = data.meta.role;
    this.renderCleanFilesModal(body, data);
  },

  renderCleanFilesModal(container, data) {
    const s = data.summary;
    const allStds = [...(data.core_standards || []), ...(data.other_standards || [])];
    const fmtMb = (mb) => mb >= 1024 ? (mb / 1024).toFixed(2) + ' GB' : mb.toFixed(1) + ' MB';

    let activeTab = 'design';
    let filterText = '';

    const draw = () => {
      let arr = activeTab === 'design' ? data.design_files : activeTab === 'std' ? allStds : data.deprecated_files;
      if (filterText) {
        const kw = filterText.toLowerCase();
        arr = arr.filter(x => (x.filename + ' ' + (x.sub_category || '') + ' ' + (x.std_code || '') + ' ' + (x.replaced_by || '')).toLowerCase().includes(kw));
      }

      container.innerHTML = `
        <div style="display:grid;gap:16px;">
          <!-- 4 格清晰摘要指标 -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;">
            <div class="subcard" style="padding:12px 16px;">
              <div style="font-size:12px;color:var(--text-muted);">工程设计图纸 & 交付物</div>
              <div style="font-size:22px;font-weight:800;font-family:Roboto,monospace;color:var(--jsti-blue);margin-top:2px;">${s.design_count} <span style="font-size:12px;font-weight:500;">份 · ${fmtMb(s.design_mb)}</span></div>
            </div>
            <div class="subcard" style="padding:12px 16px;">
              <div style="font-size:12px;color:var(--text-muted);">现行有效规范标准</div>
              <div style="font-size:22px;font-weight:800;font-family:Roboto,monospace;color:var(--success);margin-top:2px;">${s.std_active_count} <span style="font-size:12px;font-weight:500;">本 · ${fmtMb(s.std_mb)}</span></div>
            </div>
            <div class="subcard" style="padding:12px 16px;">
              <div style="font-size:12px;color:var(--text-muted);">已自动隔离废止旧标</div>
              <div style="font-size:22px;font-weight:800;font-family:Roboto,monospace;color:var(--danger);margin-top:2px;">${s.deprecated_count} <span style="font-size:12px;font-weight:500;">本</span></div>
            </div>
            <div class="subcard" style="padding:12px 16px;">
              <div style="font-size:12px;color:var(--text-muted);">页级全文索引量</div>
              <div style="font-size:22px;font-weight:800;font-family:Roboto,monospace;color:var(--jsti-gold);margin-top:2px;">${s.indexed_pages} <span style="font-size:12px;font-weight:500;">页已索引</span></div>
            </div>
          </div>

          <!-- 分类切换 + 搜索栏 -->
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
            <div class="seg-tabs">
              <button class="seg-btn ${activeTab === 'design' ? 'active' : ''}" data-mftab="design">工程图纸 / 交付物 (${s.design_count})</button>
              <button class="seg-btn ${activeTab === 'std' ? 'active' : ''}" data-mftab="std">现行规范标准 (${s.std_active_count})</button>
              <button class="seg-btn ${activeTab === 'dep' ? 'active' : ''}" data-mftab="dep">已隔离废止标 (${s.deprecated_count})</button>
            </div>
            <input class="input" data-mfsearch="1" value="${filterText.replace(/"/g, '&quot;')}" style="width:270px;padding:7px 12px;" placeholder="检索文件名或标准编号…" />
          </div>

          <!-- 明细表格 -->
          <div style="border:1px solid var(--border-main);border-radius:10px;overflow:hidden;max-height:380px;overflow-y:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
              <thead style="position:sticky;top:0;background:var(--bg-soft);z-index:2;">
                <tr style="border-bottom:1px solid var(--border-main);text-align:left;color:var(--text-muted);">
                  <th style="padding:10px 14px;">文件名称与路径</th>
                  <th style="padding:10px 12px;white-space:nowrap;">分类</th>
                  <th style="padding:10px 12px;white-space:nowrap;">治理状态</th>
                  <th style="padding:10px 12px;white-space:nowrap;">体积</th>
                  <th style="padding:10px 14px;white-space:nowrap;">原件</th>
                </tr>
              </thead>
              <tbody>
                ${arr.slice(0, 100).map(f => {
                  const isPdf = f.filename.toLowerCase().endsWith('.pdf');
                  const badge = f.status === 'active'
                    ? (f.indexed_pages > 0 ? `<span class="badge badge-ok">已索引 ${f.indexed_pages} 页</span>` : `<span class="badge badge-pri">现行可预览</span>`)
                    : `<span class="badge badge-err">已废止隔离</span>`;
                  return `
                    <tr style="border-bottom:1px solid var(--border-soft);">
                      <td style="padding:10px 14px;">
                        <div style="font-weight:700;color:var(--text-main);">${f.filename}</div>
                        ${f.status === 'deprecated' && f.replaced_by
                          ? `<div style="font-size:12px;color:var(--danger);margin-top:2px;">现行替代：${f.replaced_by}</div>`
                          : `<div style="font-size:11.5px;color:var(--text-muted);font-family:monospace;margin-top:2px;">AI审图资料/${f.rel_path}</div>`}
                      </td>
                      <td style="padding:10px 12px;color:var(--text-muted);white-space:nowrap;">${f.sub_category}</td>
                      <td style="padding:10px 12px;white-space:nowrap;">${badge}</td>
                      <td style="padding:10px 12px;font-family:monospace;white-space:nowrap;">${f.size_mb} MB</td>
                      <td style="padding:10px 14px;white-space:nowrap;">
                        ${isPdf ? `<button class="btn btn-sm" onclick="SB.openPdfPreview(${f.id}, 1)">查看原页</button>` : `<span style="font-size:12px;color:var(--text-muted);">DOCX</span>`}
                      </td>
                    </tr>
                  `;
                }).join('') || '<tr><td colspan="5" style="padding:24px;text-align:center;color:var(--text-muted);">当前分类下暂无匹配文件</td></tr>'}
              </tbody>
            </table>
          </div>

          ${data.meta.missing_notice ? `
            <div class="subcard" style="padding:11px 15px;border-left:3px solid var(--warning);font-size:13px;color:var(--text-body);">
              <strong style="color:var(--warning);">数据补齐建议：</strong>${data.meta.missing_notice}
            </div>
          ` : ''}
        </div>
      `;

      container.querySelectorAll('[data-mftab]').forEach(b => b.addEventListener('click', () => {
        activeTab = b.dataset.mftab;
        draw();
      }));
      const inp = container.querySelector('[data-mfsearch]');
      if (inp) {
        inp.addEventListener('input', (e) => {
          filterText = e.target.value;
          const pos = e.target.selectionStart;
          draw();
          const nextInp = container.querySelector('[data-mfsearch]');
          if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
        });
      }
    };
    draw();
  },

  async openPdfPreview(docId, pageNum) {
    this.openModal('sb-pdf-modal');
    const body = document.getElementById('sb-pdf-body');
    document.getElementById('sb-pdf-title').textContent = '正在高清渲染本地真实 PDF 原页…';
    body.innerHTML = '<div style="padding:52px;text-align:center;color:var(--jsti-blue);font-weight:600;">正在调用原生 PDFKit 渲染工程文件原页…</div>';

    const data = await this.get(`/api/pdf/render?doc_id=${docId}&page=${pageNum || 1}`);
    if (data.error) {
      body.innerHTML = `<div style="padding:24px;color:var(--danger);font-weight:600;">无法渲染：${data.error}</div>`;
      return;
    }
    this._pdfState = { docId, page: data.page, pageCount: data.page_count };
    document.getElementById('sb-pdf-title').textContent = data.filename;
    document.getElementById('sb-pdf-sub').textContent = `AI审图资料/${data.rel_path}`;
    document.getElementById('sb-pdf-page-ind').textContent = `第 ${data.page} / ${data.page_count || '?'} 页`;
    body.innerHTML = `
      <div id="sb-ocr-compare-box"></div>
      <div style="text-align:center;background:var(--bg-subtle);padding:14px;border-radius:10px;">
        <img src="${data.image_url}?t=${Date.now()}" alt="PDF Page" style="max-width:100%;height:auto;border:1px solid var(--border-main);border-radius:4px;box-shadow:0 6px 24px rgba(0,0,0,0.12);" />
      </div>
    `;
  },

  async openTechDocModal() {
    this.openModal('sb-doc-modal');
    const el = document.getElementById('sb-doc-content');
    el.textContent = '正在加载技术设计文档…';
    const data = await this.get('/api/tech-doc');
    el.textContent = data.markdown || '文档加载失败';
  },

  formatSampleBadge(stype) {
    const map = { text: '现场输入', json: '业务工单', image: '现场实拍' };
    return map[(stype || '').toLowerCase()] || stype || '现场场景';
  },

  formatNaturalInput(tag, sample) {
    const raw = (sample.input_payload || '').trim();
    if (!raw) return '';
    const esc = (str) => String(str || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let obj = null;
    if (raw.startsWith('{') && raw.endsWith('}')) {
      try { obj = JSON.parse(raw); } catch (_) { obj = null; }
    }

    if (obj && typeof obj === 'object') {
      const chips = [];
      let bodyHtml = '';

      if (tag === 'p1') {
        const tplName = {
          high_scaffold: '26m 盘扣支架高处作业',
          crane_lift: '箱梁起重吊装作业',
          confined_space: '下穿地道/箱室有限空间'
        }[obj.template_id] || obj.template_id || '高危作业交底';
        chips.push(`工序：${tplName}`);
        if (obj.worker_name) chips.push(`作业人员：${obj.worker_name}`);
        if (obj.team_name) chips.push(`班组：${obj.team_name}`);
        if (typeof obj.picked_index === 'number') {
          chips.push(obj.picked_index === 1 ? '测验模拟：作答正确(100分)' : '测验模拟：误选高危错项(触发拦截)');
        } else {
          chips.push('模式：集中观影学习');
        }
        bodyHtml = obj.scene_note ? `<div style="margin-top:6px;line-height:1.65;color:var(--text-body);">${esc(obj.scene_note)}</div>` : '';
      } else if (tag === 'p2') {
        if (obj.category && obj.category !== 'all') chips.push(`工程部位：${obj.category}`);
        if (obj.query) chips.push(`关注病害：${obj.query}`);
        bodyHtml = obj.scene_note
          ? `<div style="margin-top:6px;line-height:1.65;color:var(--text-body);">${esc(obj.scene_note)}</div>`
          : `<div style="margin-top:4px;color:var(--text-body);">排查关键词：${esc(obj.query || '全部分类')}</div>`;
      } else if (tag === 'p3') {
        if (obj.camera_id) chips.push(`监控点位：${obj.camera_id}`);
        if (obj.site_name) chips.push(`工点：${obj.site_name}`);
        bodyHtml = `<div style="margin-top:6px;line-height:1.65;color:var(--text-body);">${esc(obj.scene_note || obj.rule_name || '')}</div>`;
      } else if (tag === 'p4') {
        const scopeMap = { all: '设计图纸 + 现行规范', design: '仅查施工图纸', standard: '仅查现行规范' };
        chips.push(`检索范围：${scopeMap[obj.scope] || '全部资料'}`);
        chips.push(obj.filter_deprecated === false ? '废止旧标隔离：已关闭（旧标对照）' : '废止旧标隔离：已开启');
        const quote = obj.scene_note || `「${obj.query || ''}」`;
        bodyHtml = `
          <div style="margin-top:6px;padding:8px 11px;border-radius:8px;background:var(--bg-soft);border-left:3px solid var(--jsti-blue);line-height:1.6;color:var(--text-main);font-weight:500;">${esc(quote)}</div>
          ${obj.query ? `<div style="margin-top:5px;font-size:12px;color:var(--text-muted);">检索核心词：${esc(obj.query)}</div>` : ''}
        `;
      } else {
        bodyHtml = `<div style="line-height:1.65;color:var(--text-body);">${esc(obj.scene_note || obj.query || obj.rule_name || Object.values(obj).join(' · '))}</div>`;
      }

      return `
        <div style="font-size:12.5px;padding:10px 12px;border-radius:8px;background:var(--bg-card);border:1px solid var(--border-soft);">
          <div style="color:var(--text-muted);font-weight:700;font-size:11.5px;margin-bottom:6px;letter-spacing:0.03em;">模拟现场真实输入</div>
          ${chips.length ? `<div style="display:flex;flex-wrap:wrap;gap:5px;">${chips.map(c => `<span style="font-size:11.5px;padding:2px 8px;border-radius:999px;background:var(--bg-subtle);color:var(--text-main);border:1px solid var(--border-soft);">${esc(c)}</span>`).join('')}</div>` : ''}
          ${bodyHtml}
        </div>
      `;
    }

    // 纯自然语言 / 方案原文 / 监控抓拍描述
    return `
      <div style="font-size:12.5px;padding:10px 12px;border-radius:8px;background:var(--bg-card);border:1px solid var(--border-soft);">
        <div style="color:var(--text-muted);font-weight:700;font-size:11.5px;margin-bottom:5px;letter-spacing:0.03em;">模拟现场真实输入</div>
        <div style="white-space:pre-line;line-height:1.65;color:var(--text-body);max-height:112px;overflow:auto;">${esc(raw)}</div>
      </div>
    `;
  },

  async openTestSamplesModal(tag) {
    this.openModal('sb-samples-modal');
    const reqInfo = window.MODULE_REQUIREMENTS[tag] || {};
    document.getElementById('sb-ts-title').textContent = `${reqInfo.title || tag} · 现场测试样本库`;
    let showAddForm = false;
    let uploadedB64 = '';
    let uploadedMime = '';

    const toggleBtn = document.getElementById('sb-ts-toggle-add');
    const renderBody = async () => {
      toggleBtn.textContent = showAddForm ? '← 返回样本列表' : '+ 添加新测试样本';
      const body = document.getElementById('sb-ts-body');

      if (showAddForm) {
        let specificFields = '';
        if (tag === 'p1') {
          specificFields = `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">高危作业工序</label>
                <select id="ts-p1-tpl" class="select">
                  <option value="high_scaffold">高处作业 · 26m 盘扣支架</option>
                  <option value="crane_lift">起重吊装 · 上党互通汽车吊</option>
                  <option value="confined_space">有限空间 · 谷阳下穿地道/箱室</option>
                </select>
              </div>
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">测验情景预设</label>
                <select id="ts-p1-quiz" class="select">
                  <option value="1">模拟答对（100分 合格留痕）</option>
                  <option value="0">模拟答错（0分 拦截补考）</option>
                  <option value="none">仅切换视频学习（暂不交卷）</option>
                </select>
              </div>
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">作业人员姓名</label>
                <input id="ts-p1-worker" class="input" placeholder="如：张建国" value="张建国" />
              </div>
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">所属施工班组</label>
                <input id="ts-p1-team" class="input" placeholder="如：丹徒枢纽桥梁二班" value="丹徒枢纽桥梁二班" />
              </div>
            </div>
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">班前会现场场景说明</label>
              <textarea id="ts-p1-note" class="textarea" rows="2" placeholder="如：早班进场前，班组长组织架子工学习临边安全带系挂规范并随堂扫码考核"></textarea>
            </div>
          `;
        } else if (tag === 'p2') {
          specificFields = `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">所属工程部位</label>
                <select id="ts-p2-cat" class="select">
                  <option value="桥梁工程">桥梁工程</option>
                  <option value="路基拓宽">路基拓宽</option>
                  <option value="软基处理">软基处理</option>
                  <option value="all">全部分类</option>
                </select>
              </div>
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">现场病害关键词</label>
                <input id="ts-p2-q" class="input" placeholder="如：蜂窝麻面、支座、压浆、拼接" />
              </div>
            </div>
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">质检员现场巡检描述</label>
              <textarea id="ts-p2-note" class="textarea" rows="3" placeholder="用日常口语描述现场发现的病害或即将开展的工序，如：现浇箱梁拆模后发现腹板局部有露筋与蜂窝麻面…"></textarea>
            </div>
          `;
        } else if (tag === 'p3') {
          specificFields = `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">抓拍监控点位</label>
                <input id="ts-p3-cam" class="input" placeholder="如：CAM-DT-06 · 丹徒主线桥现浇段" value="CAM-DT-06 · 现场实拍点位" />
              </div>
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">场景类型</label>
                <select id="ts-p3-type" class="select">
                  <option value="现场抓拍">违规抓拍测试</option>
                  <option value="合规对照">全员合规正样本</option>
                  <option value="电子围栏演练">电子围栏越界演练</option>
                </select>
              </div>
            </div>
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">现场画面情况简述</label>
              <textarea id="ts-p3-note" class="textarea" rows="2" placeholder="如：高架桥面 3 名钢筋工正在绑扎作业，右侧 1 人未戴安全帽且未穿反光背心"></textarea>
            </div>
          `;
        } else if (tag === 'p4') {
          specificFields = `
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">现场工程师提问（自然语言）</label>
              <textarea id="ts-p4-note" class="textarea" rows="2" placeholder="如：丹徒枢纽 E 匝道桥现浇箱梁钢筋保护层和压碎指标怎么控制？帮我调图纸和现行规范"></textarea>
            </div>
            <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;">
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">核心检索词（空格隔开，留空则直接用上方提问）</label>
                <input id="ts-p4-q" class="input" placeholder="如：丹徒枢纽 箱梁 压碎指标" />
              </div>
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">查询资料范围</label>
                <select id="ts-p4-scope" class="select">
                  <option value="all">设计图纸 + 现行规范</option>
                  <option value="design">仅查施工图纸</option>
                  <option value="standard">仅查现行规范</option>
                </select>
              </div>
            </div>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
              <input id="ts-p4-dep" type="checkbox" checked style="width:16px;height:16px;accent-color:var(--jsti-blue);" />
              <span>开启「废止旧标自动隔离」（取消勾选可演练旧标混入预警）</span>
            </label>
          `;
        } else if (tag === 'p5') {
          specificFields = `
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">待核查的施工图说明、设计变更单或指标文本</label>
              <textarea id="ts-p5-note" class="textarea" rows="5" placeholder="直接粘贴施工图说明、设计变更或指挥部指标条款，如：路基上路床压实度 94%、拼接台阶宽 0.8m、引用 JTJ 041-2000…"></textarea>
            </div>
          `;
        }

        body.innerHTML = `
          <div style="display:grid;gap:14px;max-width:760px;margin:0 auto;">
            <div class="subcard" style="padding:12px 15px;border-left:3px solid var(--jsti-gold);font-size:13px;color:var(--text-body);">
              按真实工地场景填写下方表单即可入库（全程无需写代码或 JSON），支持直接上传本地实拍照片或 ChatGPT 生成的工地图片，保存后永久留存在本机 SQLite。
            </div>
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">样本名称</label>
              <input id="ts-add-title" class="input" placeholder="用一句白话概括该场景，如：丹徒主线桥面钢筋工未戴安全帽实拍" />
            </div>
            ${specificFields}
            ${['p1', 'p2', 'p3', 'p5'].includes(tag) ? `
              <div>
                <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">${tag === 'p3' ? '上传现场抓拍照片（JPG/PNG）' : (tag === 'p5' ? '上传施工图纸截图（可选 · JPG/PNG）' : '上传现场照片（可选 · JPG/PNG）')}</label>
                <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                  <input id="ts-add-file" type="file" accept="image/*" style="font-size:13px;" />
                  <span id="ts-file-tip" style="font-size:12px;color:var(--text-muted);">未选择图片</span>
                </div>
                <img id="ts-file-preview" style="display:none;margin-top:8px;max-height:150px;border-radius:8px;border:1px solid var(--border-main);" />
              </div>
            ` : ''}
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">预期核验结果</label>
              <input id="ts-add-expected" class="input" placeholder="如：识别出右侧未戴安全帽人员并自动生成待整改告警单 / 精准标红 2 本废止旧标" />
            </div>
            <div style="display:flex;gap:10px;justify-content:flex-end;padding-top:6px;">
              <button id="ts-cancel-btn" class="btn btn-sm">取消</button>
              <button id="ts-save-btn" class="btn btn-primary">保存到现场测试样本库</button>
            </div>
          </div>
        `;

        const fileEl = document.getElementById('ts-add-file');
        if (fileEl) {
          fileEl.addEventListener('change', (e) => {
            const f = e.target.files[0];
            if (!f) return;
            uploadedMime = f.type || 'image/jpeg';
            const rd = new FileReader();
            rd.onload = () => {
              uploadedB64 = rd.result;
              document.getElementById('ts-file-tip').innerHTML = `<strong style="color:var(--success);">已加载：${f.name}</strong>`;
              const pv = document.getElementById('ts-file-preview');
              pv.src = rd.result;
              pv.style.display = 'block';
            };
            rd.readAsDataURL(f);
          });
        }

        document.getElementById('ts-cancel-btn').addEventListener('click', () => { showAddForm = false; renderBody(); });
        document.getElementById('ts-save-btn').addEventListener('click', async () => {
          const title = document.getElementById('ts-add-title').value.trim();
          if (!title) return alert('请填写样本名称');
          let sampleType = '现场场景';
          let payload = '';

          if (tag === 'p1') {
            const qv = document.getElementById('ts-p1-quiz').value;
            const obj = {
              template_id: document.getElementById('ts-p1-tpl').value,
              worker_name: document.getElementById('ts-p1-worker').value.trim() || '现场作业人员',
              team_name: document.getElementById('ts-p1-team').value.trim() || '施工一班',
              scene_note: document.getElementById('ts-p1-note').value.trim() || '现场班前交底自定义演练样本'
            };
            if (qv !== 'none') obj.picked_index = +qv;
            sampleType = qv === '0' ? '补考拦截' : '班前交底单';
            payload = JSON.stringify(obj);
          } else if (tag === 'p2') {
            const obj = {
              category: document.getElementById('ts-p2-cat').value,
              query: document.getElementById('ts-p2-q').value.trim(),
              scene_note: document.getElementById('ts-p2-note').value.trim()
            };
            sampleType = uploadedB64 ? '缺陷现场照' : '现场巡检单';
            payload = JSON.stringify(obj);
          } else if (tag === 'p3') {
            sampleType = document.getElementById('ts-p3-type').value;
            const cam = document.getElementById('ts-p3-cam').value.trim();
            const note = document.getElementById('ts-p3-note').value.trim();
            payload = uploadedB64
              ? `【监控点位】${cam}\n【画面简述】${note || title}`
              : JSON.stringify({ mode: 'simulate_roi', camera_id: cam || 'CAM-DT-06', site_name: title, rule_name: note || title, scene_note: note || title });
          } else if (tag === 'p4') {
            const note = document.getElementById('ts-p4-note').value.trim();
            const q = document.getElementById('ts-p4-q').value.trim() || note;
            sampleType = '工程师提问';
            payload = JSON.stringify({
              query: q,
              scope: document.getElementById('ts-p4-scope').value,
              filter_deprecated: document.getElementById('ts-p4-dep').checked,
              scene_note: note || `「${q}」`
            });
          } else if (tag === 'p5') {
            sampleType = '图纸冲突核查';
            payload = document.getElementById('ts-p5-note').value.trim() || title;
          }

          await this.post('/api/test-samples', {
            module_tag: tag,
            title,
            sample_type: sampleType,
            input_payload: payload,
            expected_output: document.getElementById('ts-add-expected').value.trim() || '自动灌入当前模块并核对真实运行结果',
            image_base64: uploadedB64,
            image_mime: uploadedMime
          });
          uploadedB64 = '';
          showAddForm = false;
          this.refreshSampleBadge(tag);
          window.dispatchEvent(new CustomEvent('sb-samples-updated', { detail: { tag } }));
          renderBody();
        });
        return;
      }

      body.innerHTML = '<div style="padding:32px;text-align:center;color:var(--text-muted);">正在加载本模块现场测试样本库…</div>';
      const data = await this.get(`/api/test-samples?module=${encodeURIComponent(tag)}`);
      const list = data.samples || [];
      if (!list.length) {
        body.innerHTML = '<div style="padding:36px;text-align:center;color:var(--text-muted);">暂无测试样本，请点击右上角「+ 添加新测试样本」录入。</div>';
        return;
      }

      body.innerHTML = `
        <div style="display:grid;gap:14px;">
          <div style="font-size:13px;color:var(--text-muted);">共 <strong>${list.length}</strong> 条真实工地测试样本 · 点击「一键灌入并执行」即可模拟现场工程师直接输入并实时核对运行结果。</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(440px,1fr));gap:14px;">
            ${list.map(s => `
              <div class="subcard" style="padding:16px 18px;display:grid;gap:10px;align-content:start;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:4px;">
                      <span class="badge ${s.is_builtin ? 'badge-pri' : 'badge-gold'}">${s.is_builtin ? '预置场景' : '自定义样本'}</span>
                      <span class="badge" style="background:var(--bg-subtle);color:var(--text-muted);">${this.formatSampleBadge(s.sample_type)}</span>
                    </div>
                    <strong style="font-size:14.5px;line-height:1.4;">${s.title}</strong>
                  </div>
                  <div style="display:flex;gap:6px;flex-shrink:0;">
                    <button class="btn btn-primary btn-sm" data-run-sid="${s.id}">一键灌入并执行</button>
                    ${!s.is_builtin ? `<button class="btn btn-sm" data-del-sid="${s.id}" style="color:var(--danger);">删</button>` : ''}
                  </div>
                </div>
                ${s.image_url ? `
                  <div style="border-radius:8px;overflow:hidden;border:1px solid var(--border-main);background:var(--bg-subtle);max-height:200px;display:flex;align-items:center;justify-content:center;">
                    <img src="${s.image_url}" alt="${s.title}" style="width:100%;height:200px;object-fit:cover;" />
                  </div>
                ` : ''}
                ${this.formatNaturalInput(tag, s)}
                <div style="font-size:12.5px;color:var(--text-body);line-height:1.6;">
                  <strong style="color:var(--jsti-blue);">预期效果：</strong>${s.expected_output}
                </div>
                ${s.last_output ? `
                  <div style="font-size:12px;padding:7px 10px;border-radius:6px;background:var(--success-bg);color:var(--success);line-height:1.5;">
                    <strong>上次实测输出（${s.last_run_at || ''}）：</strong>${s.last_output}
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `;

      body.querySelectorAll('[data-run-sid]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const sample = list.find(x => x.id === +btn.dataset.runSid);
          if (!sample) return;
          this.closeModal('sb-samples-modal');
          if (typeof window.SB_RUN_SAMPLE === 'function') {
            const outSummary = await window.SB_RUN_SAMPLE(sample);
            if (outSummary) {
              await this.post('/api/test-samples/record-run', { id: sample.id, last_output: String(outSummary) });
            }
          }
        });
      });

      body.querySelectorAll('[data-del-sid]').forEach(btn => {
        btn.addEventListener('click', async () => {
          await this.post('/api/test-samples/delete', { id: +btn.dataset.delSid });
          this.refreshSampleBadge(tag);
          window.dispatchEvent(new CustomEvent('sb-samples-updated', { detail: { tag } }));
          renderBody();
        });
      });
    };

    toggleBtn.onclick = () => {
      showAddForm = !showAddForm;
      renderBody();
    };
    renderBody();
  },

  async openLlmConfigModal() {
    this.openModal('sb-llm-modal');
    const body = document.getElementById('sb-llm-body');
    body.innerHTML = '<div style="padding:24px;text-align:center;color:var(--text-muted);">正在读取模型配置…</div>';
    const data = await this.get('/api/llm/config');
    const cfg = (data && data.config) || {};
    const esc = (s) => String(s || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');

    const presets = {
      advanced: {
        base: '',
        txt: '字节模型',
        vis: '字节模型',
        fbs: '字节模型（稳定通道）'
      },
      dashscope: { base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', txt: 'qwen-plus', vis: 'qwen-vl-max', fbs: '' },
      deepseek: { base: 'https://api.deepseek.com/v1', txt: 'deepseek-chat', vis: 'deepseek-chat', fbs: '' },
      custom: { base: 'http://127.0.0.1:8000/v1', txt: '字节模型', vis: '字节模型', fbs: '' }
    };
    const fbStr = Array.isArray(cfg.fallback_models) ? cfg.fallback_models.join(', ') : String(cfg.fallback_models || '');

    body.innerHTML = `
      <div style="display:grid;gap:14px;font-size:13.5px;">
        <div class="subcard" style="padding:12px 15px;border-left:3px solid var(--jsti-blue);color:var(--text-body);line-height:1.6;">
          <strong>双模自由切换：</strong>已为你预配好本机离线 <strong>Ollama（qwen2.5:7b + qwen2.5vl:7b）</strong>；如需切换在线大模型，点「在线大模型 API」填入<strong>接口地址/端口、API Key、模型名称</strong>保存即可。密钥仅存本机，不上传代码库。
        </div>

        <div>
          <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:6px;">选择运行引擎</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;" id="llm-mode-row">
            <button type="button" class="btn btn-sm ${cfg.mode === 'ollama' ? 'btn-primary' : ''}" data-m="ollama">本机离线模型（Ollama · 零外传）</button>
            <button type="button" class="btn btn-sm ${cfg.mode === 'cloud' ? 'btn-primary' : ''}" data-m="cloud">在线大模型 API（自定义端口/Key/模型）</button>
            <button type="button" class="btn btn-sm ${(cfg.mode !== 'cloud' && cfg.mode !== 'ollama') ? 'btn-primary' : ''}" data-m="fallback">纯本地规则引擎（极速兜底）</button>
          </div>
        </div>

        <div id="llm-cloud-box" style="display:${cfg.mode === 'cloud' ? 'grid' : 'none'};gap:10px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span style="font-size:12px;color:var(--text-muted);">一键填入常用接口：</span>
            <button type="button" class="btn btn-sm" data-pre="advanced">字节模型（推荐）</button>
            <button type="button" class="btn btn-sm" data-pre="dashscope">通义千问 (百炼)</button>
            <button type="button" class="btn btn-sm" data-pre="deepseek">DeepSeek</button>
            <button type="button" class="btn btn-sm" data-pre="custom">标准兼容接口</button>
          </div>
          <div>
            <label style="font-size:12px;font-weight:700;display:block;margin-bottom:3px;">在线接口地址与端口（Base URL / Port）</label>
            <input id="llm-base" class="input" value="${esc(cfg.base_url)}" placeholder="如：https://dashscope.aliyuncs.com/compatible-mode/v1 或 http://内网IP:端口/v1" />
          </div>
          <div>
            <label style="font-size:12px;font-weight:700;display:block;margin-bottom:3px;">API Key（密钥） ${cfg.has_api_key ? `<span class="badge badge-ok" style="margin-left:4px;">已保存 ${esc(cfg.api_key_masked)}</span>` : ''}</label>
            <input id="llm-key" type="password" class="input" placeholder="${cfg.has_api_key ? '留空沿用已保存密钥，或直接粘贴新 Key 替换' : '在此粘贴你的 sk-... 密钥'}" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label style="font-size:12px;font-weight:700;display:block;margin-bottom:3px;">对话模型名称（Text Model）</label>
              <input id="llm-tmod" class="input" value="${esc(cfg.text_model)}" placeholder="如：字节模型标识 / qwen-plus / deepseek-chat" />
            </div>
            <div>
              <label style="font-size:12px;font-weight:700;display:block;margin-bottom:3px;">视觉模型名称（看图识别用）</label>
              <input id="llm-vmod" class="input" value="${esc(cfg.vision_model)}" placeholder="如：字节模型标识 / qwen-vl-max" />
            </div>
          </div>
          <div>
            <label style="font-size:12px;font-weight:700;display:block;margin-bottom:3px;">故障自动降级备选模型（逗号分隔，主模型异常或超时按序无缝切换）</label>
            <input id="llm-fbmods" class="input" value="${esc(fbStr)}" placeholder="按优先级填写备用模型，主模型异常时自动切换" />
          </div>
        </div>

        <div id="llm-ollama-box" style="display:${cfg.mode === 'ollama' ? 'grid' : 'none'};gap:10px;">
          <div style="display:flex;gap:8px;align-items:flex-end;">
            <div style="flex:1;">
              <label style="font-size:12px;font-weight:700;display:block;margin-bottom:3px;">本机 Ollama 接口地址与端口</label>
              <input id="llm-ourl" class="input" value="${esc(cfg.ollama_url || 'http://127.0.0.1:11434/v1')}" />
            </div>
            <button type="button" id="llm-probe-btn" class="btn btn-sm">探测本机模型</button>
          </div>
          <div id="llm-ollama-status" style="font-size:12px;color:var(--text-muted);">点「探测本机模型」可查看当前已下载的本地模型列表</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label style="font-size:12px;font-weight:700;display:block;margin-bottom:3px;">本机对话模型名称</label>
              <input id="llm-otmod" class="input" value="${esc(cfg.ollama_text_model || 'qwen2.5:7b')}" />
            </div>
            <div>
              <label style="font-size:12px;font-weight:700;display:block;margin-bottom:3px;">本机视觉模型名称（看图用）</label>
              <input id="llm-ovmod" class="input" value="${esc(cfg.ollama_vision_model || 'qwen2.5vl:7b')}" />
            </div>
          </div>
        </div>

        <div id="llm-test-msg" style="font-size:12.5px;min-height:20px;"></div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:6px;border-top:1px solid var(--border-soft);">
          <button type="button" id="llm-test-btn" class="btn btn-sm">测试连通性</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm" onclick="SB.closeModal('sb-llm-modal')">取消</button>
            <button type="button" id="llm-save-btn" class="btn btn-primary">保存配置并立即生效</button>
          </div>
        </div>
      </div>
    `;

    let curMode = cfg.mode || 'fallback';
    const syncPanels = () => {
      body.querySelectorAll('#llm-mode-row [data-m]').forEach(b => b.classList.toggle('btn-primary', b.dataset.m === curMode));
      document.getElementById('llm-cloud-box').style.display = curMode === 'cloud' ? 'grid' : 'none';
      document.getElementById('llm-ollama-box').style.display = curMode === 'ollama' ? 'grid' : 'none';
    };
    body.querySelectorAll('#llm-mode-row [data-m]').forEach(b => b.addEventListener('click', () => { curMode = b.dataset.m; syncPanels(); }));
    body.querySelectorAll('[data-pre]').forEach(b => b.addEventListener('click', () => {
      const p = presets[b.dataset.pre];
      if (!p) return;
      if (p.base) document.getElementById('llm-base').value = p.base;
      document.getElementById('llm-tmod').value = p.txt;
      document.getElementById('llm-vmod').value = p.vis;
      const fbEl = document.getElementById('llm-fbmods');
      if (fbEl) fbEl.value = p.fbs || '';
    }));

    const collectPayload = () => {
      const keyVal = document.getElementById('llm-key').value.trim();
      const fbVal = (document.getElementById('llm-fbmods')?.value || '').trim();
      return {
        mode: curMode,
        base_url: document.getElementById('llm-base').value.trim(),
        api_key: keyVal ? keyVal : '__KEEP__',
        text_model: document.getElementById('llm-tmod').value.trim(),
        vision_model: document.getElementById('llm-vmod').value.trim(),
        fallback_models: fbVal ? fbVal.split(/[,，]/).map(s => s.trim()).filter(Boolean) : [],
        ollama_url: document.getElementById('llm-ourl').value.trim(),
        ollama_text_model: document.getElementById('llm-otmod').value.trim(),
        ollama_vision_model: document.getElementById('llm-ovmod').value.trim()
      };
    };

    document.getElementById('llm-probe-btn').addEventListener('click', async () => {
      const st = document.getElementById('llm-ollama-status');
      st.textContent = '正在探测本机 Ollama 服务…';
      const r = await this.get(`/api/llm/probe-ollama?url=${encodeURIComponent(document.getElementById('llm-ourl').value.trim())}`);
      if (r.online) {
        st.innerHTML = `<span style="color:var(--success);font-weight:700;">本机 Ollama 在线！已发现模型：${(r.models || []).join('、') || '暂无已拉取模型'}</span>`;
      } else {
        st.innerHTML = `<span style="color:var(--warning);">未检测到运行中的 Ollama（请先启动 ollama serve，未启动时会自动降级为本地引擎）</span>`;
      }
    });

    document.getElementById('llm-test-btn').addEventListener('click', async () => {
      const msg = document.getElementById('llm-test-msg');
      if (curMode === 'fallback') {
        msg.innerHTML = '<span style="color:var(--success);font-weight:700;">✓ 纯本地引擎模式正常就绪（无需外部模型密钥）。</span>';
        return;
      }
      msg.innerHTML = '<span style="color:var(--jsti-blue);">正在测试模型连通性…</span>';
      const r = await this.post('/api/llm/test', collectPayload());
      if (r.ok) {
        const engLabel = r.engine === 'cloud' ? '在线' : (r.engine === 'ollama' ? '本机' : r.engine);
        msg.innerHTML = `<span style="color:var(--success);font-weight:700;">✓ 连接成功（${engLabel} · ${esc(this.maskModelLabel(r.model, r.engine))}）回复：${esc(r.reply)}</span>`;
      } else {
        msg.innerHTML = `<span style="color:var(--danger);">连接失败：${r.error || '请检查地址、密钥或网络'}（系统会自动降级至本地引擎）</span>`;
      }
    });

    document.getElementById('llm-save-btn').addEventListener('click', async () => {
      await this.post('/api/llm/config', collectPayload());
      window.dispatchEvent(new Event('sb-llm-updated'));
      this.closeModal('sb-llm-modal');
    });
  }
};
