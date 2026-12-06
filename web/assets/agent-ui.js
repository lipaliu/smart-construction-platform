/**
 * 苏交科 · 智能建造 AI 前台双模引擎 (agent-ui.js)
 * 1. 五大模块切换（安全交底 / 质量通病 / 视觉识别 / 规范图纸 / 冲突核查）
 * 2. 双交互模式：对话模式 ⇄ 工作流直出模式（单框输入，一步直出完整成果）
 * 3. 模块级严格上下文隔离：5 个模块各自独立的对话 DOM、LLM 记忆 history、输入草稿与工作流结果，绝不串台
 * 4. 路线 C 统一后端调用（/api/agent/run）：已配置云端/Ollama 时大模型增强回答，未配置时本地引擎无缝兜底
 */
(() => {
  const MODS = {
    p1: {
      tag: 'p1', name: '安全技术交底',
      sub: '输入高危工序或施工方案，生成 16:9 实景 AR 教学影片、控制措施与班前考核。',
      placeholder: '输入高危工序，如：“丹徒枢纽 26m 盘扣支架早班安全交底” 或 “临时用电配电箱交底”',
      backendUrl: '/modules/safety-briefing.html'
    },
    p2: {
      tag: 'p2', name: '质量通病预防',
      sub: '描述施工工序或上传缺陷照片，调出同类通病、成因预防与班前必查勾选表。',
      placeholder: '描述工序或病害，如：“现浇箱梁腹板蜂窝麻面怎么防？” 或上传现场缺陷照',
      backendUrl: '/modules/quality-defects.html'
    },
    p3: {
      tag: 'p3', name: 'AI 视觉违规识别',
      sub: '上传或粘贴工地现场照，自动识别安全帽、反光衣与高处未系安全带违章并推送整改闭环。',
      placeholder: '上传/粘贴工地照片识别安全帽、反光衣、高处未系安全带与临边违章，或演练电子围栏…',
      backendUrl: '/modules/vision-monitor.html'
    },
    p4: {
      tag: 'p4', name: '规范与图纸智搜',
      sub: '自然语言提问，同步召回现行规范原页与 G4011 设计图纸，硬隔离 220 本废止旧标。',
      placeholder: '直接提问，如：“0号块钢筋绑扎间距与保护层怎么控？” 或 “改扩建路基拼接台阶要求”',
      backendUrl: '/modules/rag-assistant.html'
    },
    p5: {
      tag: 'p5', name: '图纸与专项方案合规审查',
      sub: '输入施工图说明、设计变更或专项施工方案，输出标准四列审查问题清单文档与现场交底效果图。',
      placeholder: '粘贴施工图说明、设计变更单或专项方案计算书，一键输出四列审查问题清单与交底效果图…',
      backendUrl: '/modules/conflict-check.html'
    }
  };

  // 五大模块独立状态仓（支持「独立记忆」与「跨模块上下文记忆」双模式自由切换，并支持新建/归档历史会话）
  const VAULTS = {};
  Object.keys(MODS).forEach(k => {
    VAULTS[k] = {
      history: [],
      turns: [],
      sessions: [],
      activeSessionId: null,
      hasMessages: false,
      chatDraft: '',
      chatImgB64: '',
      chatImgName: '',
      chatDocText: '',
      chatPreviewUrl: '',
      wfDraft: '',
      wfImgB64: '',
      wfImgName: '',
      wfDocText: '',
      wfPreviewUrl: '',
      wfSampleImg: '',
      wfSamplePayload: null,
      wfSampleId: null,
      wfLastSummary: ''
    };
  });

  let activeMod = 'p1';
  let uiMode = 'chat'; // 'chat' | 'workflow'
  let sideTab = 'samples'; // 'samples' | 'history'
  // 严格跨模块不共享；仅控制「当前模块内」是否带入多轮上下文：'context'(上下文记忆) | 'single'(单轮独立)
  let memoryMode = localStorage.getItem('sb_mem_mode') === 'single' ? 'single' : 'context';
  let visionMode = localStorage.getItem('sb_vision_mode') || 'auto';
  let samplesCache = {};
  let videoLibraryCache = null;
  let navCtrl = null;
  const videoCleanups = { p1: [], p2: [], p3: [], p4: [], p5: [] };

  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const VIDEO_BG_MAP = {
    high_scaffold: '/test-samples/sample_scaffold_edge.jpg',
    crane_lift: '/test-samples/sample_crane_zone.jpg',
    confined_space: '/test-samples/sample_confined_space.jpg',
    temp_electric: '/generated-videos/posters/real_v4.jpg',
    traffic_diversion: '/generated-videos/posters/real_v5.jpg'
  };
  const preloadedBgs = {};
  Object.entries(VIDEO_BG_MAP).forEach(([k, src]) => {
    const im = new Image();
    im.src = src;
    preloadedBgs[k] = im;
  });

  function clearModuleVideos(mod) {
    while (videoCleanups[mod] && videoCleanups[mod].length) {
      try { videoCleanups[mod].pop()(); } catch (_) {}
    }
  }

  function scrollChatBottom() {
    const el = document.getElementById('chat-scroll');
    if (el) el.scrollTop = el.scrollHeight;
  }

  function buildUserTextFromSample(tag, sample) {
    const raw = (sample.input_payload || '').trim();
    if (raw.startsWith('{') && raw.endsWith('}')) {
      try {
        const obj = JSON.parse(raw);
        if (obj.scene_note) return obj.scene_note;
        if (tag === 'p4') return obj.query || sample.title;
      } catch (_) {}
    }
    return raw || sample.title;
  }

  function syncMemPill() {
    const v = VAULTS[activeMod];
    const isCtx = memoryMode === 'context';
    const turns = Math.floor(v.history.length / 2);
    const btn = document.getElementById('btn-mem-mode');
    const pill = document.getElementById('mem-pill');
    const hint = document.getElementById('mem-hint');
    if (btn) btn.classList.toggle('shared', isCtx);
    if (pill) {
      if (isCtx) {
        pill.textContent = turns > 0 ? `上下文记忆 · ${turns}轮` : '上下文记忆';
      } else {
        pill.textContent = '单轮独立';
      }
    }
    if (hint) {
      hint.textContent = isCtx
        ? '仅本模块内连续记忆，跨模块不共享（点击切单轮）'
        : '每次独立问答，不带前文（点击开启本模块上下文）';
    }
    const wb = document.querySelector('#welcome-area .zen-badge');
    if (wb) {
      wb.textContent = isCtx ? 'G4011 · 本模块上下文记忆（跨模块隔离）' : 'G4011 · 单轮独立问答模式';
    }
  }

  function toggleMemoryMode() {
    memoryMode = memoryMode === 'context' ? 'single' : 'context';
    localStorage.setItem('sb_mem_mode', memoryMode);
    syncMemPill();
  }

  function nowShortTime() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function updateHistoryCount() {
    const el = document.getElementById('side-hist-cnt');
    if (el) el.textContent = String((VAULTS[activeMod].sessions || []).length);
  }

  function switchSideTab(tab) {
    sideTab = tab === 'history' ? 'history' : 'samples';
    document.querySelectorAll('#side-tabs .side-tab').forEach(b => b.classList.toggle('active', b.dataset.stab === sideTab));
    document.getElementById('side-sample-list').style.display = sideTab === 'samples' ? 'grid' : 'none';
    document.getElementById('side-history-list').style.display = sideTab === 'history' ? 'grid' : 'none';
    const addBtn = document.getElementById('side-btn-add');
    if (addBtn) {
      addBtn.textContent = sideTab === 'history' ? '+ 新建' : '+ 添加';
    }
    if (sideTab === 'history') renderHistorySidebar(activeMod);
  }

  function renderHistorySidebar(mod) {
    updateHistoryCount();
    const el = document.getElementById('side-history-list');
    if (!el) return;
    const v = VAULTS[mod];
    const list = v.sessions || [];
    if (!list.length) {
      el.innerHTML = '<div style="padding:20px 10px;color:var(--text-muted);font-size:12px;line-height:1.6;">暂无已归档的历史对话。<br/>对话后点「新建对话」会自动归档到这里，方便随时回看。</div>';
      return;
    }
    el.innerHTML = `
      <div style="display:flex;justify-content:flex-end;padding:0 2px 4px;">
        <button type="button" id="btn-purge-history" style="border:none;background:transparent;color:var(--text-muted);font-size:11.5px;cursor:pointer;">清空全部历史</button>
      </div>
      ${list.map(s => `
        <div class="session-row" data-sess="${s.id}">
          <div style="min-width:0;flex:1;">
            <div class="sample-row-title" style="font-size:12.5px;">${esc(s.title)}</div>
            <div class="sample-row-sub">${esc(s.time)} · ${s.turns.length} 轮对话</div>
          </div>
          <button type="button" class="session-del" data-del="${s.id}" title="删除这条记录">×</button>
        </div>
      `).join('')}
    `;
    const purge = el.querySelector('#btn-purge-history');
    if (purge) {
      purge.addEventListener('click', () => {
        v.sessions = [];
        renderHistorySidebar(mod);
      });
    }
    el.querySelectorAll('.session-row').forEach(row => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.session-del')) return;
        loadArchivedSession(mod, +row.dataset.sess);
      });
    });
    el.querySelectorAll('.session-del').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sid = +btn.dataset.del;
        v.sessions = v.sessions.filter(x => x.id !== sid);
        renderHistorySidebar(mod);
      });
    });
  }

  function appendRenderedTurn(mod, displayText, previewImg, res) {
    const stream = document.getElementById(`stream-${mod}`);
    const uEl = document.createElement('div');
    uEl.className = 'turn-user';
    uEl.innerHTML = `
      <div class="user-pill">
        ${previewImg ? `<img src="${previewImg}" alt="现场图" style="max-width:260px;max-height:170px;object-fit:cover;border-radius:10px;" />` : ''}
        <div style="white-space:pre-line;">${esc(displayText)}</div>
      </div>
    `;
    stream.appendChild(uEl);

    const m = MODS[mod];
    const aiEl = document.createElement('div');
    aiEl.className = 'turn-ai';
    const maskedMod = SB.maskModelLabel(res.model, res.engine_mode);
    const modeBadge = res.engine_mode === 'cloud'
      ? ` · 在线 · ${maskedMod}`
      : (res.engine_mode === 'ollama' ? ` · 本机 · ${maskedMod}` : '');
    aiEl.innerHTML = `
      <div class="ai-meta">
        <div class="ai-meta-left">
          <span class="ai-dot"></span>
          <span class="ai-status">${esc(res.summary || '完成')}${esc(modeBadge)}</span>
        </div>
        <a href="${m.backendUrl}" style="color:var(--text-muted);text-decoration:none;font-size:12px;">后台详情 ↗</a>
      </div>
      <div class="ai-body"></div>
    `;
    stream.appendChild(aiEl);
    renderAgentResult(mod, aiEl.querySelector('.ai-body'), res, previewImg);
  }

  function archiveCurrentIfNeeded(mod) {
    const v = VAULTS[mod];
    if (!v.turns || !v.turns.length) return;
    const firstTxt = (v.turns[0].displayText || MODS[mod].name).replace(/\s+/g, ' ').trim();
    const snap = {
      id: v.activeSessionId || Date.now(),
      title: firstTxt.slice(0, 28) + (firstTxt.length > 28 ? '…' : ''),
      time: nowShortTime(),
      turns: v.turns.slice(),
      history: v.history.slice()
    };
    const idx = v.sessions.findIndex(x => x.id === snap.id);
    if (idx >= 0) v.sessions[idx] = snap;
    else v.sessions.unshift(snap);
    if (v.sessions.length > 20) v.sessions = v.sessions.slice(0, 20);
  }

  function startNewConversation() {
    const mod = activeMod;
    const v = VAULTS[mod];
    clearModuleVideos(mod);
    if (uiMode === 'chat') {
      archiveCurrentIfNeeded(mod);
      v.turns = [];
      v.history = [];
      v.activeSessionId = null;
      v.hasMessages = false;
      document.getElementById(`stream-${mod}`).innerHTML = '';
      renderWelcomeFor(mod, samplesCache[mod] || []);
      syncMemPill();
      renderHistorySidebar(mod);
      document.getElementById('chat-input').focus();
    } else {
      v.wfDraft = '';
      v.wfImgB64 = '';
      v.wfSampleImg = '';
      v.wfImgName = '';
      v.wfSamplePayload = null;
      v.wfSampleId = null;
      document.getElementById(`wf-out-${mod}`).innerHTML = '';
      restoreModuleUI(mod);
    }
  }

  function clearCurrentConversation() {
    const mod = activeMod;
    const v = VAULTS[mod];
    clearModuleVideos(mod);
    v.turns = [];
    v.history = [];
    v.activeSessionId = null;
    v.hasMessages = false;
    v.chatDraft = '';
    v.chatImgB64 = '';
    v.chatImgName = '';
    document.getElementById(`stream-${mod}`).innerHTML = '';
    document.getElementById('chat-input').value = '';
    document.getElementById('attach-preview').style.display = 'none';
    renderWelcomeFor(mod, samplesCache[mod] || []);
    syncMemPill();
  }

  function loadArchivedSession(mod, sessId) {
    const v = VAULTS[mod];
    const target = (v.sessions || []).find(x => x.id === sessId);
    if (!target) return;
    if (v.activeSessionId !== sessId && v.turns.length) {
      archiveCurrentIfNeeded(mod);
    }
    clearModuleVideos(mod);
    if (uiMode !== 'chat') switchUiMode('chat');
    v.turns = target.turns.slice();
    v.history = target.history.slice();
    v.activeSessionId = target.id;
    v.hasMessages = true;
    const stream = document.getElementById(`stream-${mod}`);
    stream.innerHTML = '';
    document.getElementById('welcome-area').innerHTML = '';
    v.turns.forEach(t => appendRenderedTurn(mod, t.displayText, t.previewImg, t.res));
    syncMemPill();
    scrollChatBottom();
  }

  async function refreshLlmBadge() {
    try {
      const d = await SB.get('/api/llm/config');
      if (!d.ok) return;
      const cfg = d.config;
      const dot = document.getElementById('llm-status-dot');
      const txt = document.getElementById('llm-status-txt');
      if (cfg.active_engine === 'cloud') {
        dot.classList.add('online');
        txt.textContent = `在线 · ${SB.maskModelLabel(cfg.text_model, 'cloud')}`;
      } else if (cfg.active_engine === 'ollama') {
        dot.classList.add('online');
        txt.textContent = `本机 · ${SB.maskModelLabel(cfg.ollama_text_model, 'ollama')}`;
      } else {
        dot.classList.remove('online');
        txt.textContent = '本地引擎';
      }
    } catch (_) {}
  }

  async function loadSamples(mod) {
    try {
      const data = await SB.get(`/api/test-samples?module=${encodeURIComponent(mod)}`);
      const list = data.samples || [];
      samplesCache[mod] = list;
      if (mod === activeMod) {
        document.getElementById('side-sample-cnt').textContent = String(list.length);
        renderSidebar(mod, list);
        renderWelcomeFor(mod, list);
      }
    } catch (_) {}
  }

  function renderSidebar(mod, list) {
    const el = document.getElementById('side-sample-list');
    if (!list.length) {
      el.innerHTML = '<div style="padding:18px 10px;color:var(--text-muted);font-size:12px;">暂无样本，点上方「+ 添加」</div>';
      return;
    }
    el.innerHTML = list.map((s, idx) => `
      <button class="sample-row" data-sid="${s.id}" type="button">
        ${s.image_url
          ? `<img class="sample-thumb" src="${s.image_url}" alt="${esc(s.title)}" loading="lazy" />`
          : `<span class="sample-icon">0${idx + 1}</span>`
        }
        <span class="sample-row-text">
          <span class="sample-row-title">${esc(s.title)}</span>
          <span class="sample-row-sub">${esc(SB.formatSampleBadge(s.sample_type))}</span>
        </span>
      </button>
    `).join('');

    el.querySelectorAll('.sample-row').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = list.find(x => x.id === +btn.dataset.sid);
        if (s) runSample(mod, s);
      });
    });
  }

  async function loadVideoLibrary() {
    try {
      const d = await SB.get('/api/briefing/videos');
      if (d && d.ok && d.video_library) {
        videoLibraryCache = d.video_library;
      }
    } catch (_) {}
  }

  const FEATURED_CAD_SHEETS = [
    { docId: 29, page: 12, code: '第四册 · S6-8-3-5', name: '丹徒枢纽 E 匝道桥箱梁构造图', img: '/assets/cad-previews/doc_29_p12.png' },
    { docId: 30, page: 15, code: '第四册 · S6-8-4-3', name: '丹徒枢纽 M 匝道1号桥桥型布置图', img: '/assets/cad-previews/doc_30_p15.png' },
    { docId: 24, page: 60, code: '第四册 · S6-4-2', name: '镇江南互通匝道连接部标高图', img: '/assets/cad-previews/doc_24_p60.png' },
    { docId: 25, page: 15, code: '第四册 · S6-5-5', name: '上党互通主线纵断面设计图', img: '/assets/cad-previews/doc_25_p15.png' }
  ];

  function renderWelcomeFor(mod, list) {
    const area = document.getElementById('welcome-area');
    if (VAULTS[mod].hasMessages) {
      area.innerHTML = '';
      return;
    }
    const m = MODS[mod];
    const picks = (list || []).slice(0, 3);
    const memBadgeText = memoryMode === 'context' ? 'G4011 · 本模块上下文记忆（跨模块隔离）' : 'G4011 · 单轮独立问答模式';
    area.innerHTML = `
      <div class="zen-welcome" style="max-width:860px;padding-top:18px;">
        <div class="vi-hero-banner">
          <div style="position:relative;z-index:1;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
              <div style="display:inline-flex;align-items:center;gap:10px;">
                <img src="/assets/brand/jsti-logo-white.png" alt="JSTI" style="height:20px;width:auto;" />
                <span style="font-size:11px;font-weight:700;letter-spacing:0.14em;color:#E2BA96;font-family:Roboto,sans-serif;">— 苏交科集团 300284 · INTELLIGENT CONSTRUCTION —</span>
              </div>
              <span class="zen-badge" style="background:rgba(255,255,255,0.14);color:#FFFFFF;border-color:rgba(255,255,255,0.22);margin:0;">${memBadgeText}</span>
            </div>
            <h1 style="margin:0 0 6px;font-size:24px;font-weight:800;color:#FFFFFF;letter-spacing:0.01em;">${m.name}</h1>
            <p style="margin:0;font-size:13.5px;color:rgba(255,255,255,0.86);line-height:1.6;max-width:640px;">${m.sub}</p>
          </div>
        </div>

        ${picks.length ? `
          <div class="zen-prompts" style="margin-top:14px;">
            ${picks.map(s => `
              <button class="zen-chip" data-pick="${s.id}" type="button">
                ${s.image_url ? `<img src="${s.image_url}" alt="${esc(s.title)}" />` : ''}
                <strong style="font-size:13px;line-height:1.4;">${esc(s.title)}</strong>
              </button>
            `).join('')}
          </div>
        ` : ''}

        <div class="vi-cad-strip">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#2C6E49;"></span>
              <span style="font-size:12.5px;font-weight:800;color:var(--text-main);">已挂载本地《AI审图资料》7.9GB 原件库（1,180 / 1,180 全量命中）</span>
            </div>
            <button type="button" id="welcome-open-inventory" style="border:none;background:transparent;color:var(--jsti-blue);font-size:12px;font-weight:700;cursor:pointer;">浏览全部 38 册图纸与 921 本现行规范 →</button>
          </div>
          <div class="vi-cad-grid">
            ${FEATURED_CAD_SHEETS.map(c => `
              <button type="button" class="vi-cad-card" data-docid="${c.docId}" data-page="${c.page}" title="点击高清预览苏交科原件 PDF 第 ${c.page} 页">
                <img src="${c.img}" alt="${esc(c.name)}" loading="lazy" />
                <div class="vi-cad-meta">
                  <div class="vi-cad-code">${esc(c.code)} · P${c.page}</div>
                  <div class="vi-cad-name">${esc(c.name)}</div>
                </div>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;
    area.querySelectorAll('[data-pick]').forEach(b => {
      b.addEventListener('click', () => {
        const s = picks.find(x => x.id === +b.dataset.pick);
        if (s) runSample(mod, s);
      });
    });
    area.querySelectorAll('[data-docid]').forEach(b => {
      b.addEventListener('click', () => {
        if (window.SB) SB.openPdfPreview(+b.dataset.docid, +b.dataset.page);
      });
    });
    const invBtn = area.querySelector('#welcome-open-inventory');
    if (invBtn) {
      invBtn.addEventListener('click', () => {
        if (window.SB) SB.openModuleFilesModal(mod, false);
      });
    }
  }

  function saveCurrentDrafts() {
    const v = VAULTS[activeMod];
    v.chatDraft = document.getElementById('chat-input').value;
    v.wfDraft = document.getElementById('wf-input').value;
  }

  function restoreModuleUI(mod) {
    const v = VAULTS[mod];
    const m = MODS[mod];
    // 切换对话流专属 DOM 容器（独立隔离！）
    document.querySelectorAll('.module-stream').forEach(el => el.classList.toggle('active', el.id === `stream-${mod}`));
    document.querySelectorAll('.wf-result-slot').forEach(el => el.classList.toggle('active', el.id === `wf-out-${mod}`));

    // 恢复当前模块专属草稿与附件
    const ci = document.getElementById('chat-input');
    ci.value = v.chatDraft || '';
    ci.placeholder = m.placeholder;
    ci.style.height = 'auto';
    if (v.chatImgB64 || v.chatDocText) {
      const thumbEl = document.getElementById('attach-thumb');
      const thumbSrc = v.chatPreviewUrl || (v.chatImgB64.startsWith('data:image/') ? v.chatImgB64 : '/assets/brand/jsti-logo-color.png');
      thumbEl.src = thumbSrc;
      document.getElementById('attach-name').textContent = v.chatImgName || '现场上传文件';
      document.getElementById('attach-preview').style.display = 'flex';
    } else {
      document.getElementById('attach-preview').style.display = 'none';
    }

    const vSel = document.getElementById('sel-vision-mode');
    if (vSel) {
      vSel.style.display = mod === 'p3' ? 'inline-block' : 'none';
      vSel.value = visionMode;
    }

    // 恢复工作流模式专属标题、草稿与附件
    document.getElementById('wf-eyebrow').textContent = `单框直出 · ${m.name}`;
    document.getElementById('wf-title').textContent = m.name;
    document.getElementById('wf-sub').textContent = m.sub;
    const wi = document.getElementById('wf-input');
    wi.value = v.wfDraft || '';
    wi.placeholder = m.placeholder;
    const wfImg = v.wfPreviewUrl || (v.wfImgB64 && v.wfImgB64.startsWith('data:image/') ? v.wfImgB64 : '') || v.wfSampleImg;
    if (wfImg || v.wfDocText) {
      document.getElementById('wf-attach-thumb').src = wfImg || '/assets/brand/jsti-logo-color.png';
      document.getElementById('wf-attach-name').textContent = v.wfImgName || '已选样本现场图';
      document.getElementById('wf-attach-preview').style.display = 'flex';
    } else {
      document.getElementById('wf-attach-preview').style.display = 'none';
    }
    document.getElementById('wf-steps').style.display = 'none';
    document.getElementById('side-mod-deep').href = m.backendUrl;
    syncMemPill();
    renderHistorySidebar(mod);
  }

  function switchModule(mod) {
    if (!MODS[mod]) return;
    saveCurrentDrafts();
    activeMod = mod;
    document.querySelectorAll('#agent-mod-nav .mod-tab').forEach(b => {
      const act = b.dataset.mod === mod;
      b.classList.toggle('active', act);
      if (act && navCtrl) navCtrl.update(b);
    });
    restoreModuleUI(mod);
    if (samplesCache[mod]) {
      document.getElementById('side-sample-cnt').textContent = String(samplesCache[mod].length);
      renderSidebar(mod, samplesCache[mod]);
      renderWelcomeFor(mod, samplesCache[mod]);
    } else {
      loadSamples(mod);
    }
    scrollChatBottom();
  }

  function switchUiMode(mode) {
    uiMode = mode;
    document.querySelectorAll('#ui-mode-switch .mode-btn').forEach(b => b.classList.toggle('active', b.dataset.uimode === mode));
    document.getElementById('chat-view').style.display = mode === 'chat' ? 'flex' : 'none';
    document.getElementById('workflow-view').classList.toggle('active', mode === 'workflow');
  }

  // ============== 升级版 5 场景互动 AR 实景安全演练模拟器（可点选隐患热点 + 风险/整改双态切换 + 实时遥测） ==============
  const AR_SCENES = {
    high_scaffold: {
      norm: 'JTG F90-2015 §5.7 / §5.9',
      telemetry: [
        { k: '搭设高度', v: '26.0 m', ok: true },
        { k: '护栏高度', v: '1.20 m', ok: true },
        { k: '瞬时风速', v: '4.1 m/s', ok: true },
        { k: '临边风险', v: '1 处待改', ok: false }
      ],
      spots: [
        { id: 's1', x: 365, y: 120, title: '双钩高挂生命绳', risk: '安全带低挂高用坠落冲击翻倍', fix: '高挂于上方独立钢丝绳，严禁挂横杆', clause: '§5.9.2', ok: true },
        { id: 's2', x: 675, y: 120, title: '右侧临边违章人', risk: '未戴帽、未穿反光衣且未系安全带', fix: '立即叫停撤离，补齐 PPE 与双钩安全带', clause: '§5.9.1', ok: false },
        { id: 's3', x: 520, y: 168, title: '满铺防滑钢跳板', risk: '脚手板探头或未固定易踩翻坠落', fix: '顶层满铺防滑钢跳板并两端锁扣固定', clause: '§5.7.21', ok: true },
        { id: 's4', x: 520, y: 270, title: '盘扣立杆与斜撑', risk: '缺剪刀撑或壁厚不足易失稳倾覆', fix: '进场抽检壁厚≥3.2mm，按图满设竖向斜杆', clause: '§5.7.6', ok: true }
      ]
    },
    crane_lift: {
      norm: 'JTG F90-2015 §6.3 十不吊',
      telemetry: [
        { k: '试吊高度', v: '25 cm', ok: true },
        { k: '警戒半径', v: '18.0 m', ok: true },
        { k: '支腿沉降', v: '0.4 mm', ok: true },
        { k: '违章侵入', v: '1 人预警', ok: false }
      ],
      spots: [
        { id: 'c1', x: 388, y: 315, title: '吊臂回转禁入区', risk: '便装人员未戴帽紧邻警戒带与吊臂下方', fix: '立即清离警戒带外，严禁任何人员臂下停留', clause: '§6.3.4', ok: false },
        { id: 'c2', x: 585, y: 185, title: '25cm 悬停试吊', risk: '未试吊直接起升易断绳偏载倾覆', fix: '先离地 20~30cm 静停 1 分钟复核制动与重心', clause: '§6.3.2', ok: true },
        { id: 'c3', x: 790, y: 318, title: '专职司索信号工', risk: '多头指挥或手势不清极易误操作', fix: '红帽反光衣专职信号工哨旗单一指令指挥', clause: '§6.3.1', ok: true },
        { id: 'c4', x: 430, y: 265, title: '支腿枕木垫实', risk: '软土支腿下陷导致整车倾翻', fix: '支腿全伸并垫设厚钢板/方木分散地基荷载', clause: '§6.3.5', ok: true }
      ]
    },
    confined_space: {
      norm: 'JTG F90-2015 有限空间红线',
      telemetry: [
        { k: '氧气 O₂', v: '20.9 %', ok: true },
        { k: '硫化氢 H₂S', v: '0 ppm', ok: true },
        { k: '通风时长', v: '35 min', ok: true },
        { k: '舱内照明', v: '12V 防爆', ok: true }
      ],
      spots: [
        { id: 'f1', x: 240, y: 190, title: '洞外专职监护员', risk: '监护缺位或盲目下洞施救致次生伤亡', fix: '持四合一测气仪与登记本全程值守，严禁离岗', clause: '监护红线', ok: true },
        { id: 'f2', x: 485, y: 365, title: '强制正压鼓风', risk: '未先通风满 30 分钟积聚有毒缺氧气体', fix: '轴流风机持续送风 ≥30min，风管伸至箱底', clause: '先通风', ok: true },
        { id: 'f3', x: 425, y: 265, title: '入洞四合一测气', risk: '凭嗅觉判断有毒气体极易瞬间窒息', fix: '连续监测 O₂/CO/H₂S/LEL 全项达标并记录', clause: '再检测', ok: true },
        { id: 'f4', x: 565, y: 280, title: '箱室深处暗区', risk: '涂装/焊接挥发易燃气体遇 220V 火花爆燃', fix: '强制采用 ≤12V 防爆行灯，作业人员系救生绳', clause: '后作业', ok: false }
      ]
    },
    temp_electric: {
      norm: 'JGJ 46 / JTG F90-2015 §4.6',
      telemetry: [
        { k: '配电级数', v: '三级两保', ok: true },
        { k: '漏保动作', v: '≤0.1 s', ok: true },
        { k: '绝缘电阻', v: '合格', ok: true },
        { k: '一闸多机', v: '严禁红线', ok: false }
      ],
      spots: [
        { id: 'e1', x: 545, y: 245, title: '末级漏电保护器', risk: '漏保失效或短接发生漏电无法瞬时跳闸', fix: '每周按试验钮核验，动作电流≤30mA、时间≤0.1s', clause: '§4.6.3', ok: true },
        { id: 'e2', x: 350, y: 270, title: '一机一闸一漏一箱', risk: '一闸多机私拉乱接易引发过载触电', fix: '每台设备独立末级开关箱，箱门粘贴巡检台账', clause: '§4.6.2', ok: false },
        { id: 'e3', x: 240, y: 220, title: '持证电工绝缘防护', risk: '非电工或湿手带电拉闸致电弧灼伤', fix: '持证电工戴绝缘手套穿绝缘靴，停电验电挂牌', clause: '§4.6.5', ok: true },
        { id: 'e4', x: 640, y: 390, title: '防雨棚与电缆架空', risk: '雨后积水泡线引发接地漏电伤人', fix: '配电箱设防雨防砸棚并上锁，电缆穿管架空', clause: '§4.6.4', ok: true }
      ]
    },
    traffic_diversion: {
      norm: 'JTG H30 / 保通安全红线',
      telemetry: [
        { k: '导改渐变', v: '连贯完好', ok: true },
        { k: '水马注水', v: '100 %', ok: true },
        { k: '夜间爆闪', v: '已开启', ok: true },
        { k: '跨道预警', v: '零容忍', ok: false }
      ],
      spots: [
        { id: 't1', x: 455, y: 330, title: '满水防撞水马隔离', risk: '空水马易被气流吹倒失去硬隔离防线', fix: '注满水连续拼接，作业人员严禁翻越水马跨道', clause: '硬隔离', ok: false },
        { id: 't2', x: 480, y: 225, title: '导向箭头警示灯', risk: '夜间或雨雾视线不良导致社会车闯入', fix: '上游渐变段连续布设反光锥桶与高亮 LED 箭头灯', clause: '过渡区', ok: true },
        { id: 't3', x: 335, y: 395, title: '专职交通保通员', risk: '路口无人疏导施工车掉头与主线冲突', fix: '持红旗对讲机定点瞭望，严控施工车辆进出间隙', clause: '专人指挥', ok: true },
        { id: 't4', x: 525, y: 365, title: '全员荧光反光背心', risk: '穿深色衣服在保通临边作业司机难察觉', fix: '入场全员必穿高可视荧光绿反光背心与安全帽', clause: '高可视', ok: true }
      ]
    }
  };

  function mountMiniVideo(mod, container, tpl, initIdx) {
    const scene = AR_SCENES[tpl.id] || AR_SCENES.high_scaffold;
    let fIdx = initIdx || 0, playing = true, sec = 0, lastT = performance.now(), raf = 0;
    let simMode = 'risk'; // 'risk' (风险排查态) | 'safe' (整改达标态)
    let showHud = true;
    let activeSpotIdx = scene.spots.findIndex(s => !s.ok);
    if (activeSpotIdx < 0) activeSpotIdx = 0;
    const inspected = new Set([scene.spots[activeSpotIdx].id]);
    const DUR = 7.5;

    container.innerHTML = `
      <div class="mini-cinema">
        <div class="mini-cinema-stage" style="cursor:pointer;">
          <canvas width="960" height="540"></canvas>
          <div class="mini-cinema-sub" data-sub></div>
        </div>
        <div class="mini-cinema-bar" style="display:grid;gap:8px;padding:10px 12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="mc-btn on" data-mode="risk">⚠ 风险排查态</button>
              <button type="button" class="mc-btn" data-mode="safe">✓ 整改达标态</button>
              <button type="button" class="mc-btn on" data-hud>遥测面板</button>
              <button type="button" class="mc-btn on" data-play>暂停运镜</button>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <span data-progress style="font-size:11.5px;color:#D8B98A;font-weight:700;">已排查 1/${scene.spots.length} 处热点</span>
              <button type="button" class="mc-btn" data-tts>语音讲解</button>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span style="font-size:11px;color:#94A3B8;font-weight:700;">点击画面或下方 AR 热点排查：</span>
            ${scene.spots.map((s, i) => `
              <button type="button" class="mc-btn ${i === activeSpotIdx ? 'on' : ''}" data-spot="${i}" style="font-size:11.5px;padding:3px 9px;">
                ${s.ok ? '●' : '▲'} ${esc(s.title)}
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    const cv = container.querySelector('canvas'), ctx = cv.getContext('2d');
    const subEl = container.querySelector('[data-sub]');
    const progEl = container.querySelector('[data-progress]');

    const syncUI = () => {
      const sp = scene.spots[activeSpotIdx];
      const modePrefix = simMode === 'risk' ? `【风险点 · ${sp.clause}】${sp.risk}` : `【整改达标 · ${sp.clause}】${sp.fix}`;
      subEl.textContent = `${sp.title} — ${modePrefix}`;
      progEl.textContent = `已排查 ${inspected.size}/${scene.spots.length} 处热点${inspected.size === scene.spots.length ? ' ✓ 全部完成' : ''}`;
      container.querySelectorAll('[data-spot]').forEach((b, i) => b.classList.toggle('on', i === activeSpotIdx));
      container.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === simMode));
    };
    syncUI();

    container.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
      simMode = b.dataset.mode;
      syncUI();
    }));
    container.querySelector('[data-hud]').addEventListener('click', (e) => {
      showHud = !showHud;
      e.target.classList.toggle('on', showHud);
    });
    container.querySelector('[data-play]').addEventListener('click', (e) => {
      playing = !playing;
      e.target.textContent = playing ? '暂停运镜' : '继续运镜';
      e.target.classList.toggle('on', playing);
    });
    container.querySelectorAll('[data-spot]').forEach(b => b.addEventListener('click', () => {
      activeSpotIdx = +b.dataset.spot;
      inspected.add(scene.spots[activeSpotIdx].id);
      syncUI();
    }));
    cv.addEventListener('click', (e) => {
      const rect = cv.getBoundingClientRect();
      const cx = (e.clientX - rect.left) * (cv.width / rect.width);
      const cy = (e.clientY - rect.top) * (cv.height / rect.height);
      let best = -1, bestD = 92;
      scene.spots.forEach((s, i) => {
        const d = Math.hypot(cx - s.x, cy - s.y);
        if (d < bestD) { bestD = d; best = i; }
      });
      if (best >= 0) {
        activeSpotIdx = best;
        inspected.add(scene.spots[best].id);
        syncUI();
      }
    });
    container.querySelector('[data-tts]').addEventListener('click', () => {
      if (!window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const sp = scene.spots[activeSpotIdx];
      const msg = simMode === 'risk'
        ? `${sp.title}风险提示：${sp.risk}。标准整改要求：${sp.fix}`
        : `${sp.title}整改达标要求：${sp.fix}`;
      const u = new SpeechSynthesisUtterance(msg);
      u.lang = 'zh-CN';
      window.speechSynthesis.speak(u);
    });

    function draw(now) {
      const dt = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      if (playing) { sec = (sec + dt) % DUR; }
      const W = cv.width, H = cv.height, p = sec / DUR, pulse = (Math.sin(now * 0.006) + 1) * 0.5;
      ctx.fillStyle = '#060B16'; ctx.fillRect(0, 0, W, H);

      const bg = preloadedBgs[tpl.id] || preloadedBgs.high_scaffold;
      if (bg && bg.complete && bg.naturalWidth > 0) {
        const sc = 1.02 + 0.03 * Math.sin(p * Math.PI);
        ctx.drawImage(bg, (W - W * sc) * 0.5, (H - H * sc) * 0.5, W * sc, H * sc);
      }

      // 电影深色遮罩提升 AR 对比度
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(6,11,22,0.52)');
      g.addColorStop(0.45, 'rgba(6,11,22,0.14)');
      g.addColorStop(1, 'rgba(6,11,22,0.88)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      // 动态 AR 空间扫描线
      const scanY = ((now * 0.07) % H);
      const sg = ctx.createLinearGradient(0, scanY - 26, 0, scanY + 2);
      sg.addColorStop(0, 'rgba(56,189,248,0)');
      sg.addColorStop(1, simMode === 'risk' ? 'rgba(248,113,113,0.22)' : 'rgba(52,211,153,0.22)');
      ctx.fillStyle = sg; ctx.fillRect(0, scanY - 26, W, 28);

      // 场景专属动态 AR 物理特效（风险态 vs 整改达标态真实切换）
      ctx.save();
      if (tpl.id === 'high_scaffold') {
        ctx.strokeStyle = simMode === 'risk' ? '#F87171' : '#34D399';
        ctx.lineWidth = 2.8; ctx.setLineDash([10, 6]); ctx.lineDashOffset = -now * 0.04;
        ctx.beginPath(); ctx.moveTo(210, 128); ctx.lineTo(790, 128); ctx.stroke();
        if (simMode === 'risk') {
          // 右侧违章坠落风险预警弧
          ctx.strokeStyle = `rgba(248,113,113,${0.45 + pulse * 0.45})`;
          ctx.beginPath(); ctx.moveTo(675, 130); ctx.quadraticCurveTo(730, 210, 745, 420); ctx.stroke();
        }
      } else if (tpl.id === 'crane_lift') {
        ctx.fillStyle = simMode === 'risk' ? `rgba(239,68,68,${0.14 + pulse * 0.12})` : 'rgba(52,211,153,0.12)';
        ctx.strokeStyle = simMode === 'risk' ? '#F87171' : '#34D399';
        ctx.lineWidth = 2.2; ctx.setLineDash([9, 5]); ctx.lineDashOffset = -now * 0.04;
        ctx.beginPath(); ctx.moveTo(190, 440); ctx.lineTo(820, 440); ctx.lineTo(740, 305); ctx.lineTo(285, 305); ctx.closePath();
        ctx.fill(); ctx.stroke();
      } else if (tpl.id === 'confined_space') {
        for (let i = 0; i < 16; i++) {
          const t = ((now * 0.00055 + i / 16) % 1);
          const px = 380 + t * 270;
          const py = 405 - Math.sin(t * Math.PI) * 105 - t * 65;
          ctx.fillStyle = simMode === 'risk'
            ? `rgba(248,113,113,${Math.sin(t * Math.PI) * 0.78})`
            : `rgba(56,189,248,${Math.sin(t * Math.PI) * 0.92})`;
          ctx.beginPath(); ctx.arc(px, py, 4.5 + Math.sin(t * Math.PI) * 3, 0, Math.PI * 2); ctx.fill();
        }
      } else if (tpl.id === 'temp_electric') {
        ctx.strokeStyle = simMode === 'risk' ? `rgba(250,204,21,${0.55 + pulse * 0.4})` : '#34D399';
        ctx.lineWidth = 2.6; ctx.setLineDash([8, 4]); ctx.lineDashOffset = -now * 0.06;
        ctx.beginPath(); ctx.roundRect(470, 155, 165, 210, 10); ctx.stroke();
      } else if (tpl.id === 'traffic_diversion') {
        ctx.strokeStyle = simMode === 'risk' ? '#F87171' : '#34D399';
        ctx.lineWidth = 3; ctx.setLineDash([12, 6]); ctx.lineDashOffset = -now * 0.07;
        ctx.beginPath(); ctx.moveTo(410, 460); ctx.lineTo(485, 145); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(505, 460); ctx.lineTo(540, 145); ctx.stroke();
      }
      ctx.restore();

      // 顶部状态 HUD 条
      ctx.save();
      ctx.fillStyle = 'rgba(7,14,28,0.82)';
      ctx.beginPath(); ctx.roundRect(16, 14, 326, 30, 15); ctx.fill();
      ctx.fillStyle = simMode === 'risk' ? '#F87171' : '#34D399';
      ctx.beginPath(); ctx.arc(32, 29, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F8FAFC'; ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(`AR 互动演练 · ${simMode === 'risk' ? '风险排查态' : '整改达标态'} · ${scene.norm}`, 45, 33);
      ctx.restore();

      // 右上角实时工程遥测卡
      if (showHud) {
        ctx.save();
        const hx = W - 216, hy = 14, hw = 200, hh = 114;
        ctx.fillStyle = 'rgba(7,14,28,0.84)';
        ctx.strokeStyle = 'rgba(216,185,138,0.48)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect(hx, hy, hw, hh, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#D8B98A'; ctx.font = '700 11px ui-monospace, Menlo, sans-serif';
        ctx.fillText('LIVE AR TELEMETRY', hx + 12, hy + 20);
        scene.telemetry.forEach((row, idx) => {
          const ry = hy + 40 + idx * 21;
          ctx.fillStyle = '#CBD5E1'; ctx.font = '600 11.5px -apple-system, sans-serif';
          ctx.fillText(row.k, hx + 12, ry);
          const isOk = simMode === 'safe' ? true : row.ok;
          ctx.fillStyle = isOk ? '#34D399' : '#F87171';
          ctx.font = '700 11.5px ui-monospace, Menlo, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(simMode === 'safe' && !row.ok ? '已整改 ✓' : row.v, hx + hw - 12, ry);
          ctx.textAlign = 'left';
        });
        ctx.restore();
      }

      // 绘制 4 个可点击 AR 雷达热点 + 当前聚焦热点详情浮卡
      scene.spots.forEach((s, i) => {
        const isAct = i === activeSpotIdx;
        const isSafeNow = simMode === 'safe' ? true : s.ok;
        const col = isSafeNow ? '#34D399' : '#F87171';
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = isAct ? 2.6 : 1.6;
        ctx.beginPath(); ctx.arc(s.x, s.y, (isAct ? 15 : 10) + pulse * 8, 0, Math.PI * 2);
        ctx.globalAlpha = isAct ? (0.85 - pulse * 0.45) : 0.45;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(s.x, s.y, isAct ? 8 : 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#060B16'; ctx.font = '800 10px ui-monospace, monospace'; ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), s.x, s.y + 3.5);
        ctx.textAlign = 'left';

        if (isAct) {
          const bw = 278, bh = 68;
          const rx = s.x > W * 0.52 ? Math.max(16, s.x - bw - 26) : Math.min(W - bw - 16, s.x + 26);
          const ry = Math.max(54, Math.min(H - 134, s.y - 34));
          const cx = rx > s.x ? rx : rx + bw;
          ctx.strokeStyle = col; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(cx, ry + bh * 0.5); ctx.stroke();
          ctx.fillStyle = 'rgba(7,14,28,0.92)';
          ctx.beginPath(); ctx.roundRect(rx, ry, bw, bh, 10); ctx.fill(); ctx.stroke();
          ctx.fillStyle = col; ctx.fillRect(rx + 1, ry + 10, 3.5, bh - 20);
          ctx.fillStyle = '#FFFFFF'; ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
          ctx.fillText(`${isSafeNow ? '✓' : '⚠'} ${s.title} (${s.clause})`, rx + 12, ry + 24);
          ctx.fillStyle = '#CBD5E1'; ctx.font = '500 11.5px -apple-system, "PingFang SC", sans-serif';
          const detail = (simMode === 'risk' ? s.risk : s.fix);
          ctx.fillText(detail.slice(0, 22), rx + 12, ry + 44);
          if (detail.length > 22) ctx.fillText(detail.slice(22, 44), rx + 12, ry + 60);
        }
        ctx.restore();
      });

      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    const stopFn = () => cancelAnimationFrame(raf);
    videoCleanups[mod].push(stopFn);
    return stopFn;
  }

  // ============== 单主题纯风格切换安全交底视频播放器（紧跟在对应问题回答下方） ==============
  function mountBriefingVideoStudio(mod, container, tpl, initIdx, lib, defaultClip) {
    if (!lib || !Array.isArray(lib.items) || !lib.items.length) {
      if (tpl) mountMiniVideo(mod, container, tpl, initIdx || 0);
      return;
    }

    const styles = lib.styles || [];
    const byKey = {};
    lib.items.forEach(it => { byKey[it.key] = it; });

    let curStyle = (defaultClip && defaultClip.style) || 'realistic';
    const lockedVersion = (defaultClip && defaultClip.version) || 'v1';
    let arStopFn = null;

    function stopArIfAny() {
      if (arStopFn) {
        try { arStopFn(); } catch (_) {}
        arStopFn = null;
      }
    }

    function renderStudio() {
      stopArIfAny();
      const isAr = curStyle === 'ar';
      const item = byKey[`${curStyle}_${lockedVersion}`] || lib.items[0];

      container.innerHTML = `
        <div class="video-studio">
          <div class="vs-head">
            <div class="vs-style-row">
              <div class="vs-style-tabs">
                ${styles.map(st => `
                  <button type="button" class="vs-style-tab ${curStyle === st.id ? 'active' : ''}" data-vs-style="${st.id}">
                    <span>${esc(st.name)}</span>
                  </button>
                `).join('')}
                ${tpl ? `
                  <button type="button" class="vs-style-tab ${isAr ? 'active' : ''}" data-vs-style="ar">
                    <span>互动 AR 演练</span>
                  </button>
                ` : ''}
              </div>
              <span class="vs-summary-tag">${esc(isAr ? '四幕互动 AR 演练' : (item ? `${item.resolution} · ${item.audio}` : '高清成片'))}</span>
            </div>
          </div>
          <div data-vs-body></div>
        </div>
      `;

      container.querySelectorAll('[data-vs-style]').forEach(btn => {
        btn.addEventListener('click', () => {
          curStyle = btn.dataset.vsStyle;
          renderStudio();
        });
      });

      const body = container.querySelector('[data-vs-body]');
      if (isAr && tpl) {
        const arWrap = document.createElement('div');
        body.appendChild(arWrap);
        arStopFn = mountMiniVideo(mod, arWrap, tpl, initIdx || 0);
        return;
      }

      if (item && item.ready) {
        body.innerHTML = `
          <div class="vs-stage">
            <video class="vs-video" controls playsinline preload="metadata" ${item.poster_url ? `poster="${esc(item.poster_url)}"` : ''} src="${esc(item.video_url)}"></video>
          </div>
          <div class="vs-meta-bar">
            <div style="display:grid;gap:2px;">
              <strong style="color:#F8FAFC;font-size:12.5px;">${esc(item.title)}</strong>
              <span style="font-size:11.5px;color:#94A3B8;">${esc(item.site)} · ${esc(item.resolution)} · ${item.duration_sec}秒 · ${esc(item.audio)} · ${item.size_mb} MB</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="font-size:11px;color:#94A3B8;">${esc(item.norm)}</span>
              <a class="vs-dl-btn" href="${esc(item.video_url)}" download="${esc(item.filename)}">下载 MP4 ↓</a>
            </div>
          </div>
        `;
      } else {
        const altStick = byKey[`stickman_${lockedVersion}`];
        body.innerHTML = `
          <div class="vs-stage">
            <div class="vs-pending">
              ${item && item.poster_url ? `<img src="${esc(item.poster_url)}" alt="${esc(item.title)}" />` : ''}
              <div class="vs-pending-card">
                <div style="font-size:11.5px;color:#FCD34D;font-weight:700;">${esc((item && item.source) || '视频准备中')}</div>
                <strong style="font-size:14px;">${esc(item ? item.title : '')}</strong>
                <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:4px;">
                  ${altStick && altStick.ready ? `<button type="button" class="mc-btn on" data-jump-stick>切换火柴人成片</button>` : ''}
                  ${tpl ? `<button type="button" class="mc-btn" data-jump-ar>切换互动 AR 演练</button>` : ''}
                </div>
              </div>
            </div>
          </div>
        `;
        const jsBtn = body.querySelector('[data-jump-stick]');
        if (jsBtn) jsBtn.addEventListener('click', () => { curStyle = 'stickman'; renderStudio(); });
        const arBtn = body.querySelector('[data-jump-ar]');
        if (arBtn) arBtn.addEventListener('click', () => { curStyle = 'ar'; renderStudio(); });
      }
    }

    renderStudio();
    videoCleanups[mod].push(stopArIfAny);
  }

  function exportTextDoc(filename, content) {
    const blob = new Blob([content || ''], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function formatAlertStatusBadge(st) {
    if (st === 'verified') return '<span class="badge badge-ok">复核通过</span>';
    if (st === 'fixed') return '<span class="badge badge-pri">已整改 · 待复核</span>';
    if (st === 'false_positive') return '<span class="badge">误报入池</span>';
    return '<span class="badge badge-err">待整改</span>';
  }

  // ============== V04 · Apple Keynote Bento Box 12 列便当盒结果渲染器（100% 沿用 JSTI VI 色系） ==============
  const P1_KPIS = {
    high_scaffold: [
      { l: '支架高度', v: '26.0 m', t: 'blue' },
      { l: '护栏/踢脚', v: '1.2 m', t: 'ok' },
      { l: '风力红线', v: '≤ 6 级', t: 'gold' },
      { l: '安全带要求', v: '双钩高挂', t: 'err' }
    ],
    crane_lift: [
      { l: '试吊高度', v: '20~30 cm', t: 'blue' },
      { l: '警戒半径', v: '全封闭隔离', t: 'ok' },
      { l: '指挥机制', v: '专职信号工', t: 'gold' },
      { l: '红线禁令', v: '臂下禁站人', t: 'err' }
    ],
    confined_space: [
      { l: '强制通风', v: '≥ 30 min', t: 'blue' },
      { l: '氧气红线', v: '19.5~23.5%', t: 'ok' },
      { l: '防爆照明', v: '≤ 12 V', t: 'gold' },
      { l: '洞外监护', v: '全程值守', t: 'err' }
    ],
    temp_electric: [
      { l: '配电制度', v: '三级两保', t: 'blue' },
      { l: '开关配置', v: '一机一闸', t: 'ok' },
      { l: '漏保动作', v: '≤ 0.1 s', t: 'gold' },
      { l: '作业资质', v: '持证绝缘', t: 'err' }
    ],
    traffic_diversion: [
      { l: '隔离设施', v: '满水水马', t: 'blue' },
      { l: '导改渐变', v: '锥桶+箭头灯', t: 'ok' },
      { l: '着装要求', v: '荧光反光衣', t: 'gold' },
      { l: '红线禁令', v: '严禁跨道', t: 'err' }
    ]
  };

  function renderBentoKpis(items, cols4 = false) {
    return `
      <div class="bento-kpi-grid ${cols4 ? 'cols-4' : ''}">
        ${items.map(k => `
          <div class="bento-kpi tone-${k.t || 'blue'}">
            <span class="bento-kpi-lbl">${esc(k.l)}</span>
            <strong class="bento-kpi-val">${esc(k.v)}</strong>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderAgentResult(mod, container, res, inputImg) {
    const maskedModel = SB.maskModelLabel(res.model, res.engine_mode);
    const headLabel = res.engine_mode === 'ollama'
      ? `离线研判 · ${maskedModel}`
      : (res.engine_mode === 'fallback' ? '专业研判结论' : `智能研判 · ${maskedModel}`);
    const canExportDoc = Boolean(res.llm_answer || mod === 'p1' || mod === 'p3');
    const docActionBtns = canExportDoc ? `
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" data-copy-doc style="padding:3px 9px;font-size:11.5px;">复制正文</button>
        <button type="button" class="btn btn-primary btn-sm" data-edit-pdf style="padding:3px 10px;font-size:11.5px;">编辑并导出 PDF ↓</button>
      </div>
    ` : '';

    const bindDocActions = () => {
      const cp = container.querySelector('[data-copy-doc]');
      if (cp) {
        cp.addEventListener('click', () => {
          if (navigator.clipboard) navigator.clipboard.writeText(res.llm_answer || res.summary || '');
          cp.textContent = '已复制 ✓';
          setTimeout(() => { cp.textContent = '复制正文'; }, 1500);
        });
      }
      const ed = container.querySelector('[data-edit-pdf]');
      if (ed) {
        ed.addEventListener('click', () => {
          if (!SB.openDocStudio) return;
          const d = res.data || {};
          const imgs = [];
          const cv = container.querySelector('canvas[data-cv]');
          if (cv && cv.width > 10) {
            try { imgs.push({ src: cv.toDataURL('image/jpeg', 0.92), label: 'AI 视觉逐人框选留证图', checked: true }); } catch (_) {}
          }
          if (d.blueprint_url) imgs.push({ src: d.blueprint_url, label: 'G4011 真实 CAD 施工图纸', checked: true });
          if (d.briefing_image_url) imgs.push({ src: d.briefing_image_url, label: '高危工序现场交底效果图', checked: true });
          if (inputImg && !imgs.length) imgs.push({ src: inputImg, label: '现场上传实拍/原件预览', checked: true });
          container.querySelectorAll('img[data-rd]').forEach(im => {
            if (im.src && im.style.display !== 'none') imgs.push({ src: im.src, label: im.alt || '关联施工图纸', checked: false });
          });
          const titleMap = {
            p1: `G4011 安全技术交底记录单 · ${(d.template && d.template.title) || '班前安全微课'}`,
            p2: `G4011 质量通病班前预防交底卡 · ${(d.defects && d.defects[0] && d.defects[0].title) || '质量预控'}`,
            p3: `G4011 现场 AI 视觉安全巡检与整改通知单 · ${(d.vision && d.vision.camera_id) || '实时巡检'}`,
            p4: d.doc_title || 'G4011 规范条文与交付施工图纸检索核对文档',
            p5: d.doc_title || 'G4011 图纸与专项施工方案合规审查报告'
          };
          const modLabelMap = {
            p1: '01 安全技术交底', p2: '02 质量通病预防', p3: '03 AI 视觉违规巡检', p4: '04 规范与图纸智搜', p5: '05 图纸与专项方案合规审查'
          };
          SB.openDocStudio({
            moduleLabel: modLabelMap[mod] || MODS[mod].name,
            title: titleMap[mod] || res.summary,
            markdown: res.llm_answer || `# ${res.summary || ''}`,
            images: imgs
          });
        });
      }
    };

    const data = res.data || {};

    // -------- 模块 1（安全交底）：V04 Bento 12 列便当盒（左5结论+KPI / 右7高清视频&AR / 左6强制措施 / 右6测验与台账） --------
    if (mod === 'p1') {
      const tpl = data.template;
      const qRes = data.quiz_outcome;
      const recs = data.recent_records || [];
      const renderRecRows = (rows) => (rows || []).slice(0, 5).map(r => `
        <tr>
          <td><strong>${esc(r.worker_name)}</strong></td>
          <td>${esc(r.team_name)}</td>
          <td><strong>${r.score} 分</strong></td>
          <td><span class="badge ${r.passed ? 'badge-ok' : 'badge-err'}">${r.passed ? '合格上岗' : '拦下补考'}</span></td>
          <td style="font-family:ui-monospace,monospace;font-size:11.5px;">${esc(r.created_at)}</td>
        </tr>
      `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">完成测验后自动写入留痕台账</td></tr>';

      const vLib = data.video_library || videoLibraryCache;
      if (vLib) videoLibraryCache = vLib;
      const defClip = data.default_clip || { style: 'realistic', version: 'v1' };
      const matchedVerMeta = vLib && (vLib.versions || []).find(v => v.id === defClip.version);
      const videoHeading = matchedVerMeta ? matchedVerMeta.title : tpl.title;
      const kpis = P1_KPIS[tpl.id] || P1_KPIS.high_scaffold;

      container.innerHTML = `
        <div class="bento-grid">
          <article class="bento-card bento-c5 bento-verdict">
            <div class="bento-head">
              <span class="bento-kicker">01 · ${esc(headLabel)}</span>
              ${docActionBtns}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:15px;color:var(--text-main);line-height:1.4;">${esc(tpl.title)}</strong>
              <span class="badge badge-pri">${esc(tpl.work_type)}</span>
            </div>
            ${renderBentoKpis(kpis)}
            <div style="display:flex;flex-wrap:wrap;gap:5px;">
              ${tpl.hazards.map(h => `<span class="badge badge-err">⚠ ${esc(h)}</span>`).join('')}
            </div>
            ${res.llm_answer ? `<div class="bento-scroll-prose">${SB.renderMarkdown(res.llm_answer)}</div>` : ''}
          </article>

          <article class="bento-card bento-c7">
            <div class="bento-head">
              <span class="bento-kicker">02 · 配套交底影片与互动 AR · ${esc(videoHeading)}</span>
              <span class="bento-tag">VISUAL STAGE</span>
            </div>
            <div data-v></div>
          </article>

          <article class="bento-card bento-c6">
            <div class="bento-head">
              <span class="bento-kicker">03 · 班前必守强制措施</span>
              <span class="bento-tag">SPECIFICATIONS</span>
            </div>
            <div style="font-size:12px;color:var(--text-muted);">适用工点：${esc(tpl.site_name)} · 依据：${esc(tpl.source_docs)}</div>
            <div class="bento-rule-list">
              ${tpl.controls.map((c, i) => `
                <div class="bento-rule-row">
                  <span class="bento-rule-no">0${i + 1}</span>
                  <span>${esc(c)}</span>
                </div>
              `).join('')}
            </div>
          </article>

          <article class="bento-card bento-c6">
            <div class="bento-head">
              <span class="bento-kicker">04 · 课后随堂测验与留痕台账</span>
              <span class="badge ${qRes ? (qRes.passed ? 'badge-ok' : 'badge-err') : 'badge-pri'}" data-qr>
                ${qRes ? `${esc(data.worker_name || '')} ${qRes.score}分 ${qRes.passed ? '合格留痕' : '未通过拦截'}` : '点击选项作答'}
              </span>
            </div>
            <strong style="font-size:13.5px;color:var(--text-main);">${esc(tpl.quiz.q)}</strong>
            <div style="display:grid;gap:6px;">
              ${tpl.quiz.options.map((o, i) => `<button class="btn btn-sm" style="justify-content:flex-start;text-align:left;" data-opt="${i}">${esc(o)}</button>`).join('')}
            </div>
            <div class="md-table-wrap">
              <table class="md-table">
                <thead><tr><th>人员</th><th>班组</th><th>成绩</th><th>状态</th><th>留存时间</th></tr></thead>
                <tbody data-rec-tbody>${renderRecRows(recs)}</tbody>
              </table>
            </div>
          </article>
        </div>
      `;
      const slot = document.createElement('div');
      container.querySelector('[data-v]').appendChild(slot);
      mountBriefingVideoStudio(mod, slot, tpl, data.frame_index || 0, vLib, defClip);
      bindDocActions();
      container.querySelectorAll('[data-opt]').forEach(b => b.addEventListener('click', async () => {
        const wName = data.worker_name || '班前演练人员';
        const tName = data.team_name || 'G4011 班组';
        const r = await SB.post('/api/briefing/quiz', {
          template_id: tpl.id,
          worker_name: wName,
          team_name: tName,
          picked_index: +b.dataset.opt
        });
        const qb = container.querySelector('[data-qr]');
        qb.className = `badge ${r.passed ? 'badge-ok' : 'badge-err'}`;
        qb.textContent = r.passed ? '100分 合格留痕' : '0分 未通过拦截';
        const tbody = container.querySelector('[data-rec-tbody]');
        if (tbody) {
          const ts = new Date().toLocaleString('zh-CN', { hour12: false });
          const newRow = `<tr><td><strong>${esc(wName)}</strong></td><td>${esc(tName)}</td><td><strong>${r.score} 分</strong></td><td><span class="badge ${r.passed ? 'badge-ok' : 'badge-err'}">${r.passed ? '合格上岗' : '拦下补考'}</span></td><td style="font-family:ui-monospace,monospace;font-size:11.5px;">${esc(ts)}</td></tr>`;
          tbody.insertAdjacentHTML('afterbegin', newRow);
        }
      }));
      return;
    }

    // -------- 模块 2（质量通病）：V04 Bento 12 列便当盒 --------
    if (mod === 'p2') {
      const list = data.defects || [];
      const cur = list[0];
      const showImg = inputImg || data.image_url;
      if (!cur) {
        container.innerHTML = `
          <div class="bento-grid">
            <article class="bento-card bento-c12 bento-verdict">
              <div class="bento-head"><span class="bento-kicker">01 · ${esc(headLabel)}</span>${docActionBtns}</div>
              ${res.llm_answer ? SB.renderMarkdown(res.llm_answer) : '<div>已生成质量预控建议</div>'}
            </article>
          </div>
        `;
        bindDocActions();
        return;
      }

      const refTag = `<span style="display:inline-block;margin-left:5px;font-size:11px;color:var(--jsti-blue);font-weight:600;">[依据：${esc(cur.std_ref)}]</span>`;
      container.innerHTML = `
        <div class="bento-grid">
          <article class="bento-card ${showImg ? 'bento-c5' : 'bento-c7'} bento-verdict">
            <div class="bento-head">
              <span class="bento-kicker">01 · ${esc(headLabel)}</span>
              ${docActionBtns || '<span class="bento-tag">VERDICT</span>'}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
              <div>
                <strong style="font-size:15.5px;color:var(--text-main);">${esc(cur.title)}</strong>
                <div style="font-size:12px;color:var(--jsti-blue);margin-top:2px;">依据来源：${esc(cur.std_ref)}</div>
              </div>
              ${cur.ref_doc_id ? `<button class="btn btn-sm" onclick="SB.openPdfPreview(${cur.ref_doc_id}, ${cur.ref_page || 1})">原件 P${cur.ref_page || 1}</button>` : ''}
            </div>
            ${renderBentoKpis([
              { l: '通病分类', v: cur.category || '桥梁/路基', t: 'blue' },
              { l: '风险等级', v: cur.risk_level || '重点预控', t: 'warn' },
              { l: '成因归类', v: `${(cur.causes || []).length} 项`, t: 'err' },
              { l: '必查要点', v: `${(cur.checklist || []).length} 项`, t: 'ok' }
            ])}
            ${res.llm_answer ? `<div class="bento-scroll-prose">${SB.renderMarkdown(res.llm_answer)}</div>` : ''}
          </article>

          ${showImg ? `
            <article class="bento-card bento-c7">
              <div class="bento-head">
                <span class="bento-kicker">02 · 现场质量缺陷实拍对照</span>
                <span class="bento-tag">VISUAL STAGE</span>
              </div>
              <div style="border-radius:12px;overflow:hidden;border:1px solid var(--border-soft);background:#070D1A;flex:1;display:flex;align-items:center;">
                <img src="${showImg}" alt="现场缺陷照" style="width:100%;max-height:360px;object-fit:cover;display:block;" />
              </div>
              <div style="font-size:12px;color:var(--text-muted);">适用工点：${esc(cur.applicable_sites || 'G4011 全线标段')}</div>
            </article>
          ` : `
            <article class="bento-card bento-c5">
              <div class="bento-head">
                <span class="bento-kicker">02 · 同类项目典型成因</span>
                <span class="bento-tag">ROOT CAUSES</span>
              </div>
              <div class="bento-rule-list">
                ${(cur.causes || []).map((c, i) => `
                  <div class="bento-rule-row" style="border-left:2.5px solid var(--danger);">
                    <span class="bento-rule-no" style="background:var(--danger-bg);color:var(--danger);">0${i + 1}</span>
                    <span>${esc(c)}</span>
                  </div>
                `).join('')}
              </div>
            </article>
          `}

          <article class="bento-card bento-c7">
            <div class="bento-head">
              <span class="bento-kicker">03 · 班前直用预防办法（附规范出处）</span>
              <span class="bento-tag">PREVENTIONS</span>
            </div>
            ${showImg ? `
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${(cur.causes || []).map(c => `<span class="badge badge-err">成因：${esc(c)}</span>`).join('')}
              </div>
            ` : ''}
            <div class="bento-rule-list">
              ${(cur.preventions || []).map((p, i) => `
                <div class="bento-rule-row">
                  <span class="bento-rule-no">0${i + 1}</span>
                  <span>${esc(p)}${refTag}</span>
                </div>
              `).join('')}
            </div>
          </article>

          <article class="bento-card bento-c5">
            <div class="bento-head">
              <span class="bento-kicker">04 · 班前必查勾选留痕</span>
              <span class="badge badge-pri" data-cs>待核查</span>
            </div>
            <div style="display:grid;gap:7px;font-size:13px;">
              ${(cur.checklist || []).map(item => `
                <label style="display:flex;gap:8px;align-items:flex-start;padding:7px 10px;border-radius:9px;background:var(--bg-soft);border:1px solid var(--border-soft);cursor:pointer;">
                  <input type="checkbox" class="ag-chk" value="${esc(item)}" style="margin-top:3px;accent-color:var(--jsti-blue);" />
                  <span>${esc(item)}</span>
                </label>
              `).join('')}
            </div>
            <div style="display:flex;justify-content:flex-end;margin-top:auto;">
              <button class="btn btn-primary btn-sm" data-save>提交班前检查留痕</button>
            </div>
          </article>
        </div>
      `;
      bindDocActions();
      container.querySelector('[data-save]').addEventListener('click', async () => {
        const checked = Array.from(container.querySelectorAll('.ag-chk:checked')).map(x => x.value);
        await SB.post('/api/defects/checklog', { defect_id: cur.id, inspector: '现场质检员', site_name: cur.applicable_sites, checked_items: checked, total_items: cur.checklist.length });
        const cs = container.querySelector('[data-cs]');
        cs.className = 'badge badge-ok';
        cs.textContent = `已留痕 ${checked.length}/${cur.checklist.length}`;
      });
      return;
    }

    // -------- 模块 3（视觉识别）：V04 Bento 12 列便当盒（左5研判KPI / 右7实景红绿框选 / 左6逐人明细 / 右6三态整改台账） --------
    if (mod === 'p3') {
      const renderLedgerInner = (alerts) => `
        <div class="md-table-wrap">
          <table class="md-table">
            <thead><tr><th>单号</th><th>抓拍点位</th><th>违规事项</th><th>状态</th><th>处置</th></tr></thead>
            <tbody>
              ${(alerts || []).map(a => `
                <tr data-arow="${a.id}">
                  <td style="font-family:ui-monospace,monospace;font-weight:700;white-space:nowrap;">${esc(a.alert_code)}</td>
                  <td><div style="font-weight:600;font-size:12.5px;">${esc(a.camera_id)} · ${esc(a.site_name)}</div><div style="font-size:11px;color:var(--text-muted);">${esc(a.created_at)}</div></td>
                  <td style="font-size:12.5px;">${esc(a.rule_name)}</td>
                  <td data-ast="${a.id}">${formatAlertStatusBadge(a.status)}</td>
                  <td style="white-space:nowrap;">
                    <div style="display:flex;gap:4px;flex-wrap:wrap;" data-aact="${a.id}">
                      ${a.status === 'pending' ? `
                        <button class="btn btn-primary btn-sm" style="padding:2px 7px;font-size:11px;" data-al="fixed" data-id="${a.id}">派单整改</button>
                        <button class="btn btn-sm" style="padding:2px 7px;font-size:11px;" data-al="false_positive" data-id="${a.id}">误报</button>
                      ` : (a.status === 'fixed' ? `
                        <button class="btn btn-primary btn-sm" style="padding:2px 7px;font-size:11px;" data-al="verified" data-id="${a.id}">复核通过</button>
                      ` : `<span style="font-size:11.5px;color:var(--text-muted);">已闭环</span>`)}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;

      const bindAlertButtons = () => {
        container.querySelectorAll('[data-al]').forEach(b => b.addEventListener('click', async () => {
          const aid = +b.dataset.id;
          const nextSt = b.dataset.al;
          const note = nextSt === 'fixed' ? '已派发班组长现场整改' : (nextSt === 'verified' ? '安全员现场复核整改到位，准予销项' : '归入困难误报样本池');
          await SB.post('/api/vision/alert/update', { id: aid, status: nextSt, handler_note: note });
          const stCell = container.querySelector(`[data-ast="${aid}"]`);
          const actCell = container.querySelector(`[data-aact="${aid}"]`);
          if (stCell) stCell.innerHTML = formatAlertStatusBadge(nextSt);
          if (actCell) {
            if (nextSt === 'fixed') {
              actCell.innerHTML = `<button class="btn btn-primary btn-sm" style="padding:2px 7px;font-size:11px;" data-al="verified" data-id="${aid}">复核通过</button>`;
              bindAlertButtons();
            } else {
              actCell.innerHTML = '<span style="font-size:11.5px;color:var(--success);font-weight:700;">已闭环 ✓</span>';
            }
          }
        }));
      };

      if (data.mode === 'simulate') {
        container.innerHTML = `
          <div class="bento-grid">
            <article class="bento-card bento-c5 bento-verdict" style="border-left:3.5px solid var(--danger);">
              <div class="bento-head">
                <span class="bento-kicker">01 · 电子围栏越界预警</span>
                <span class="badge badge-err">待整改</span>
              </div>
              <strong style="font-size:15.5px;color:var(--danger);">${esc(data.alert_code)} · ${esc(data.rule_name)}</strong>
              ${renderBentoKpis([
                { l: '抓拍点位', v: data.camera_id || 'CAM-DT-04', t: 'blue' },
                { l: '预警级别', v: '高危越界', t: 'err' },
                { l: '抓拍时间', v: (data.capture_time || '').slice(11) || '实时', t: 'gold' },
                { l: '闭环状态', v: '待派单整改', t: 'warn' }
              ])}
              <div style="font-size:12.5px;color:var(--text-muted);">工点位置：${esc(data.site_name)}</div>
            </article>
            <article class="bento-card bento-c7">
              <div class="bento-head">
                <span class="bento-kicker">02 · 越界抓拍实景留证</span>
                <span class="bento-tag">VISUAL STAGE</span>
              </div>
              ${data.image_url ? `<img src="${data.image_url}" alt="预警抓拍图" style="width:100%;max-height:290px;object-fit:cover;border-radius:12px;border:1px solid var(--border-soft);" />` : ''}
            </article>
            <article class="bento-card bento-c12">
              <div class="bento-head">
                <span class="bento-kicker">03 · 告警记录台账与三态整改闭环</span>
                <span class="bento-tag">CLOSURE LEDGER</span>
              </div>
              ${renderLedgerInner(data.recent_alerts || [])}
            </article>
          </div>
        `;
        bindAlertButtons();
        return;
      }

      const vis = data.vision || {};
      const dets = vis.detections || [];
      const unsafeCnt = dets.filter(d => d.state !== 'SAFE').length;
      const anyNoHarness = dets.some(d => d.harness_checked && d.harness === false);
      const anyHelmetMiss = dets.some(d => !d.helmet);

      container.innerHTML = `
        <div class="bento-grid">
          <article class="bento-card bento-c5 bento-verdict">
            <div class="bento-head">
              <span class="bento-kicker">01 · 违规判定与预警摘要</span>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                ${vis.alert_created ? `<span class="badge badge-err">实时预警 ${esc(vis.alert_created)}</span>` : '<span class="badge badge-ok">巡检合规</span>'}
                ${docActionBtns}
              </div>
            </div>
            <strong style="font-size:15px;color:var(--text-main);line-height:1.4;">${esc(vis.camera_id || 'CAM-01')} · ${esc(vis.site_name || '施工现场')}</strong>
            <div style="font-size:12px;color:var(--text-muted);font-family:ui-monospace,monospace;">抓拍时间：${esc(vis.capture_time || '')} ｜ 引擎：${esc(vis.engine_badge || vis.engine || '智能视觉')}</div>
            ${vis.vlm_notice ? `<div style="font-size:11.5px;padding:6px 9px;border-radius:7px;background:var(--jsti-blue-soft);color:var(--jsti-blue);line-height:1.45;">${esc(vis.vlm_notice)}</div>` : ''}
            ${renderBentoKpis([
              { l: '检出人数', v: `${dets.length} 人`, t: 'blue' },
              { l: '安全帽/反光衣', v: anyHelmetMiss ? '存在缺失' : '已佩戴', t: anyHelmetMiss ? 'err' : 'ok' },
              { l: '高处安全带', v: !vis.harness_checked ? '非高处免检' : (anyNoHarness ? '未系挂违规' : '已规范系挂'), t: !vis.harness_checked ? 'gold' : (anyNoHarness ? 'err' : 'ok') },
              { l: '处置状态', v: vis.alert_created ? '待整改' : '无需立单', t: vis.alert_created ? 'warn' : 'ok' }
            ])}
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${dets.map(d => {
                const noHarnessOnly = d.state !== 'SAFE' && d.helmet && d.vest && d.harness_checked && d.harness === false;
                const cnState = d.state === 'SAFE' ? '穿戴合规' : (noHarnessOnly ? '未系安全带' : (d.state === 'PARTIAL' ? '防护缺失' : '高危违章'));
                return `<span class="badge ${d.state === 'SAFE' ? 'badge-ok' : d.state === 'PARTIAL' ? 'badge-warn' : 'badge-err'}" style="padding:4px 9px;font-size:12px;">人员 #${d.id} ${esc(d.label)} · ${cnState}</span>`;
              }).join('') || '<span style="font-size:12px;color:var(--text-muted);">已启用高精度视觉深度复核</span>'}
            </div>
          </article>

          <article class="bento-card bento-c7">
            <div class="bento-head">
              <span class="bento-kicker">02 · 现场抓拍实景框选复核</span>
              <span class="bento-tag">VISUAL STAGE</span>
            </div>
            <div style="border-radius:12px;overflow:hidden;border:1px solid var(--border-soft);background:#070D1A;">
              <canvas data-cv style="width:100%;display:block;"></canvas>
            </div>
          </article>

          <article class="bento-card bento-c6">
            <div class="bento-head">
              <span class="bento-kicker">03 · ${esc(headLabel)}（逐人穿戴与安全带明细）</span>
              <span class="bento-tag">EVIDENCE</span>
            </div>
            <div class="bento-scroll-prose">${res.llm_answer ? SB.renderMarkdown(res.llm_answer) : ''}</div>
          </article>

          <article class="bento-card bento-c6">
            <div class="bento-head">
              <span class="bento-kicker">04 · 告警闭环台账（待整改 → 已整改 → 复核通过）</span>
              <span class="bento-tag">CLOSURE</span>
            </div>
            ${renderLedgerInner(vis.recent_alerts || [])}
          </article>
        </div>
      `;
      bindAlertButtons();
      bindDocActions();
      const cv = container.querySelector('[data-cv]');
      const im = new Image();
      im.onload = () => {
        const r = Math.min(1, 860 / im.width);
        cv.width = Math.round(im.width * r);
        cv.height = Math.round(im.height * r);
        const ctx = cv.getContext('2d');
        ctx.drawImage(im, 0, 0, cv.width, cv.height);
        dets.forEach(d => {
          const col = d.state === 'SAFE' ? '#15803D' : (d.state === 'PARTIAL' ? '#D97706' : '#DC2626');
          const noHarnessOnly = d.state !== 'SAFE' && d.helmet && d.vest && d.harness_checked && d.harness === false;
          const shortTag = d.state === 'SAFE' ? '合规' : (noHarnessOnly ? '未系安全带' : (!d.helmet && !d.vest ? '帽衣双缺' : (!d.helmet ? '未戴安全帽' : '缺反光衣')));
          const hColShort = String(d.helmet_color || '').replace('安全帽', '') || '帽';
          const subTag = `${d.helmet ? '帽✓' + hColShort : '帽✗'}  ${d.vest ? '衣✓' : '衣✗'}`;
          const x = d.x * cv.width, y = d.y * cv.height, w = d.w * cv.width, h = d.h * cv.height;
          ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
          const line1 = `#${d.id} ${shortTag}`;
          ctx.font = 'bold 12px -apple-system, "PingFang SC", sans-serif';
          const tw = Math.max(118, ctx.measureText(line1).width + 16, ctx.measureText(subTag).width + 16);
          const lx = Math.max(0, Math.min(cv.width - tw, x));
          const ty = Math.max(0, y - 40);
          ctx.fillStyle = col; ctx.fillRect(lx, ty, tw, 20);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)'; ctx.fillRect(lx, ty + 20, tw, 19);
          ctx.fillStyle = '#fff';
          ctx.fillText(line1, lx + 6, ty + 14);
          ctx.font = 'bold 11px -apple-system, "PingFang SC", monospace';
          ctx.fillStyle = d.helmet && d.vest ? '#86EFAC' : '#FDE68A';
          ctx.fillText(subTag, lx + 6, ty + 34);
        });
        if (uiMode === 'chat') scrollChatBottom();
      };
      im.src = vis.image_url || inputImg;
      return;
    }

    // -------- 模块 4（规范图纸）：V04 Bento 12 列便当盒（顶12双轨核对结论 / 左6现行规范原件 / 右6交付施工图纸） --------
    if (mod === 'p4') {
      const stds = data.standard_results || [], designs = data.design_results || [];
      const activeCnt = stds.filter(r => r.status === 'active').length;
      const depCnt = stds.filter(r => r.status === 'deprecated').length;
      container.innerHTML = `
        <div class="bento-grid">
          <article class="bento-card bento-c12 bento-verdict">
            <div class="bento-head">
              <span class="bento-kicker">01 · ${esc(headLabel)}（现行规范 × G4011 图纸双轨核对）</span>
              ${docActionBtns}
            </div>
            ${renderBentoKpis([
              { l: '命中现行规范', v: `${activeCnt} 处`, t: 'ok' },
              { l: '命中交付图纸', v: `${designs.length} 张`, t: 'blue' },
              { l: '废止旧标隔离', v: depCnt ? `含 ${depCnt} 处旧标提示` : '220 本已隔离', t: depCnt ? 'warn' : 'gold' },
              { l: '文档输出', v: '支持原页预览', t: 'blue' }
            ], true)}
            ${res.llm_answer ? SB.renderMarkdown(res.llm_answer) : ''}
          </article>

          <article class="bento-card bento-c6">
            <div class="bento-head">
              <span class="bento-kicker">02 · 现行规范条文原件</span>
              <span class="bento-tag">STANDARDS</span>
            </div>
            <div style="display:grid;gap:8px;">
              ${stds.slice(0, 4).map(r => `
                <div class="clean-box" style="display:grid;gap:5px;${r.status === 'deprecated' ? 'border-left:3px solid var(--danger);' : ''}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <span class="badge ${r.status === 'active' ? 'badge-ok' : 'badge-err'}">${r.status === 'active' ? '现行规范' : '已废止旧标'}</span>
                    <button class="btn btn-sm" style="padding:2px 8px;font-size:11.5px;" onclick="SB.openPdfPreview(${r.doc_id}, ${r.page_num})">原件 P${r.page_num}</button>
                  </div>
                  <strong style="font-size:13px;color:var(--text-main);">${esc(r.filename)}</strong>
                  ${r.status === 'deprecated' ? `<div style="font-size:11.5px;color:var(--danger);">替代版本：${esc(r.replaced_by)}</div>` : ''}
                  <div style="font-size:12.5px;line-height:1.55;">${esc(r.snippet)}</div>
                </div>
              `).join('') || '<div class="clean-box" style="color:var(--text-muted);font-size:13px;">已结合现行公路规范完成综合核对</div>'}
            </div>
          </article>

          <article class="bento-card bento-c6">
            <div class="bento-head">
              <span class="bento-kicker">03 · G4011 交付施工图纸原件</span>
              <span class="bento-tag">BLUEPRINTS</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:9px;">
              ${designs.slice(0, 4).map(d => `
                <div class="draw-tile" onclick="SB.openPdfPreview(${d.doc_id}, ${d.page_num})">
                  <div class="draw-thumb" style="background:#FFFFFF;">
                    <span class="ph" style="font-size:11.5px;color:var(--text-muted);">渲染图纸 P${d.page_num}…</span>
                    <img data-rd="${d.doc_id}" data-rp="${d.page_num}" alt="${esc(d.filename)}" style="display:none;object-fit:contain;" />
                  </div>
                  <div style="padding:8px 10px;display:grid;gap:2px;">
                    <div style="font-size:11px;color:var(--jsti-blue);font-weight:700;">${esc(d.volume || 'G4011 施工图')} · ${esc(d.drawing_code || ('P' + d.page_num))}</div>
                    <div style="font-size:12.5px;font-weight:700;color:var(--text-main);">${esc(d.drawing_name || d.filename.replace(/\.pdf$/i, ''))}</div>
                  </div>
                </div>
              `).join('') || '<div class="clean-box" style="color:var(--text-muted);font-size:13px;">当前范围仅检索规范条文</div>'}
            </div>
          </article>
        </div>
      `;
      bindDocActions();
      hydrateDrawingThumbs(container);
      return;
    }

    // -------- 模块 5（方案审查）：V04 Bento 12 列便当盒（左5审查总评 / 右7 CAD+交底双图 / 底12标准四列问题清单 / 关联原件） --------
    if (mod === 'p5') {
      const s = data.summary || { err: 0, warn: 0, ok: 0 };
      const findings = data.findings || [];
      const stds = data.standard_results || [], designs = data.design_results || [];
      const bpImg = data.blueprint_url || inputImg || '';
      const briefImg = data.briefing_image_url || '';
      const briefCap = data.briefing_caption || '针对现场施工方案的交底效果图';
      const hasDualImg = Boolean(bpImg || briefImg);

      container.innerHTML = `
        <div class="bento-grid">
          <article class="bento-card ${hasDualImg ? 'bento-c5' : 'bento-c12'} bento-verdict">
            <div class="bento-head">
              <span class="bento-kicker">01 · ${esc(headLabel)}（合规审查总评）</span>
              ${docActionBtns}
            </div>
            ${renderBentoKpis([
              { l: '红线冲突', v: `${s.err} 项`, t: s.err ? 'err' : 'ok' },
              { l: '效力提示', v: `${s.warn} 项`, t: s.warn ? 'warn' : 'ok' },
              { l: '核验通过', v: `${s.ok} 项`, t: 'ok' },
              { l: '隔离废止旧标', v: `${data.deprecated_blocked_count || 220} 本`, t: 'gold' }
            ], !hasDualImg)}
            ${res.llm_answer ? `<div class="bento-scroll-prose">${SB.renderMarkdown(res.llm_answer)}</div>` : ''}
          </article>

          ${hasDualImg ? `
            <article class="bento-card bento-c7">
              <div class="bento-head">
                <span class="bento-kicker">02 · G4011 施工图纸 × 现场交底效果图</span>
                <span class="bento-tag">VISUAL STAGE</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;flex:1;">
                ${bpImg ? `
                  <div class="clean-box" style="display:grid;gap:7px;padding:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <strong style="font-size:12.5px;color:var(--jsti-blue);">G4011 真实 CAD 图纸</strong>
                      <a href="${bpImg}" target="_blank" class="btn btn-sm" style="padding:2px 7px;font-size:11px;">大图 ↗</a>
                    </div>
                    <div style="border-radius:8px;overflow:hidden;border:1px solid var(--border-main);background:#FFFFFF;text-align:center;">
                      <img src="${bpImg}" alt="G4011 CAD 施工图纸" style="width:100%;height:210px;object-fit:contain;display:block;cursor:zoom-in;" onclick="window.open('${bpImg}','_blank')" />
                    </div>
                  </div>
                ` : ''}
                ${briefImg ? `
                  <div class="clean-box" style="display:grid;gap:7px;padding:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <strong style="font-size:12.5px;color:var(--jsti-gold);">现场方案交底效果图</strong>
                      <a href="${briefImg}" target="_blank" class="btn btn-sm" style="padding:2px 7px;font-size:11px;">原图 ↗</a>
                    </div>
                    <div style="border-radius:8px;overflow:hidden;border:1px solid var(--border-main);background:#0B1220;">
                      <img src="${briefImg}" alt="现场施工方案交底效果图" style="width:100%;height:210px;object-fit:cover;display:block;cursor:zoom-in;" onclick="window.open('${briefImg}','_blank')" />
                    </div>
                    <div style="font-size:11.5px;color:var(--text-muted);line-height:1.45;">${esc(briefCap)}</div>
                  </div>
                ` : ''}
              </div>
            </article>
          ` : ''}

          <article class="bento-card bento-c12">
            <div class="bento-head">
              <span class="bento-kicker">03 · 标准四列审查问题清单（强校验留痕）</span>
              <span class="bento-tag">AUDIT MATRIX</span>
            </div>
            <div class="md-table-wrap">
              <table class="md-table">
                <thead><tr><th style="width:14%;">问题类别</th><th style="width:24%;">所在位置 / 章节</th><th style="width:24%;">依据条款</th><th>修改建议</th></tr></thead>
                <tbody>
                  ${findings.map(f => `
                    <tr>
                      <td><span class="badge ${f.severity === 'err' ? 'badge-err' : f.severity === 'warn' ? 'badge-warn' : 'badge-ok'}">${esc(f.category)}</span></td>
                      <td><strong>${esc(f.location || '设计说明/方案正文')}</strong><div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">${esc(f.title)}</div></td>
                      <td>${esc(f.clause || f.source || '')}${f.doc_id ? ` <button class="btn btn-sm" style="padding:1px 6px;font-size:10.5px;margin-top:3px;" onclick="SB.openPdfPreview(${f.doc_id}, ${f.page || 1})">原页</button>` : ''}</td>
                      <td>${esc(f.suggestion || f.detail)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </article>

          ${(stds.length || designs.length) ? `
            <article class="bento-card bento-c6">
              <div class="bento-head">
                <span class="bento-kicker">04 · 关联现行规范原件</span>
                <span class="bento-tag">STANDARDS</span>
              </div>
              <div style="display:grid;gap:7px;">
                ${stds.slice(0, 3).map(r => `
                  <div class="clean-box" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                    <span style="font-size:12.5px;font-weight:700;color:var(--text-main);">${esc(r.filename)}</span>
                    <button class="btn btn-sm" style="padding:2px 8px;font-size:11.5px;flex-shrink:0;" onclick="SB.openPdfPreview(${r.doc_id}, ${r.page_num})">原件 P${r.page_num}</button>
                  </div>
                `).join('')}
              </div>
            </article>
            <article class="bento-card bento-c6">
              <div class="bento-head">
                <span class="bento-kicker">05 · 关联 G4011 施工图纸原件</span>
                <span class="bento-tag">DRAWINGS</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:9px;">
                ${designs.slice(0, 2).map(d => `
                  <div class="draw-tile" onclick="SB.openPdfPreview(${d.doc_id}, ${d.page_num})">
                    <div class="draw-thumb" style="height:142px;background:#FFFFFF;">
                      <span class="ph" style="font-size:11.5px;color:var(--text-muted);">渲染图纸 P${d.page_num}…</span>
                      <img data-rd="${d.doc_id}" data-rp="${d.page_num}" alt="${esc(d.filename)}" style="display:none;object-fit:contain;" />
                    </div>
                    <div style="padding:7px 10px;font-size:12px;font-weight:700;color:var(--text-main);">${esc(d.volume || '')} · ${esc(d.drawing_code || ('P' + d.page_num))} · ${esc(d.filename.replace(/\.pdf$/i, ''))}</div>
                  </div>
                `).join('')}
              </div>
            </article>
          ` : ''}
        </div>
      `;
      bindDocActions();
      hydrateDrawingThumbs(container);
    }
  }

  function hydrateDrawingThumbs(root) {
    root.querySelectorAll('img[data-rd]').forEach(async (img) => {
      try {
        const rd = await SB.get(`/api/pdf/render?doc_id=${img.dataset.rd}&page=${img.dataset.rp}&width=520`);
        if (rd.ok && rd.image_url) {
          img.src = rd.image_url;
          img.style.display = 'block';
          const ph = img.parentElement.querySelector('.ph');
          if (ph) ph.style.display = 'none';
        }
      } catch (_) {}
    });
  }

  // ============== 执行模式 A：对话模式（严格隔离每个模块独立的 DOM 与 history） ==============
  async function executeInChat(mod, displayText, payloadObj, sampleImg, uploadB64, sid, extraMeta = {}) {
    const v = VAULTS[mod];
    v.hasMessages = true;
    if (mod === activeMod) document.getElementById('welcome-area').innerHTML = '';

    const stream = document.getElementById(`stream-${mod}`);
    const uEl = document.createElement('div');
    uEl.className = 'turn-user';
    const previewImg = extraMeta.previewUrl || (uploadB64 && uploadB64.startsWith('data:image/') ? uploadB64 : '') || sampleImg || '';
    uEl.innerHTML = `
      <div class="user-pill">
        ${previewImg ? `<img src="${previewImg}" alt="现场图" style="max-width:260px;max-height:170px;object-fit:cover;border-radius:10px;" />` : ''}
        <div style="white-space:pre-line;">${esc(displayText)}</div>
      </div>
    `;
    stream.appendChild(uEl);

    const m = MODS[mod];
    const aiEl = document.createElement('div');
    aiEl.className = 'turn-ai';
    aiEl.innerHTML = `
      <div class="ai-meta">
        <div class="ai-meta-left">
          <span class="ai-dot busy"></span>
          <span class="ai-status">${m.name} · 正在实时解析与推理…</span>
        </div>
        <a href="${m.backendUrl}" style="color:var(--text-muted);text-decoration:none;font-size:12px;">后台详情 ↗</a>
      </div>
      <div class="ai-body"></div>
    `;
    stream.appendChild(aiEl);
    scrollChatBottom();

    const activeHist = memoryMode === 'context' ? v.history : [];
    const res = await SB.post('/api/agent/run', {
      module: mod,
      mode: 'chat',
      text: displayText,
      payload: payloadObj,
      image_base64: (uploadB64 && uploadB64.startsWith('data:image/')) ? uploadB64 : '',
      sample_image_url: sampleImg || '',
      vision_mode: visionMode,
      uploaded_doc_text: extraMeta.docText || '',
      uploaded_file_name: extraMeta.fileName || '',
      uploaded_preview_url: extraMeta.previewUrl || '',
      history: activeHist
    });

    aiEl.querySelector('.ai-dot').classList.remove('busy');
    if (!res.ok) {
      aiEl.querySelector('.ai-status').textContent = '执行异常';
      aiEl.querySelector('.ai-body').innerHTML = `<div class="badge badge-err">${esc(res.error || '调用失败')}</div>`;
      return '';
    }

    const maskedMod = SB.maskModelLabel(res.model, res.engine_mode);
    const modeBadge = res.engine_mode === 'cloud'
      ? ` · 在线 · ${maskedMod}`
      : (res.engine_mode === 'ollama' ? ` · 本机 · ${maskedMod}` : '');
    aiEl.querySelector('.ai-status').textContent = `${res.summary || '完成'}${modeBadge}`;
    renderAgentResult(mod, aiEl.querySelector('.ai-body'), res, previewImg);

    // 仅追加到当前模块专属对话与记忆，严格跨模块不共享！
    if (!v.activeSessionId) v.activeSessionId = Date.now();
    v.turns.push({ displayText, previewImg, res });
    v.history.push({ role: 'user', content: displayText });
    v.history.push({ role: 'assistant', content: res.llm_answer || res.summary || '' });
    if (v.history.length > 16) v.history = v.history.slice(-16);

    if (mod === activeMod) syncMemPill();
    scrollChatBottom();

    if (sid && res.summary) {
      SB.post('/api/test-samples/record-run', { id: sid, last_output: res.summary }).catch(() => {});
    }
    return res.summary || '';
  }

  // ============== 执行模式 B：工作流直出模式（单框输入 -> 3步进度 -> 直接出成果卡） ==============
  async function executeInWorkflow(mod, displayText, payloadObj, sampleImg, uploadB64, sid, extraMeta = {}) {
    const stepsEl = document.getElementById('wf-steps');
    const s1 = document.getElementById('wf-s1'), s2 = document.getElementById('wf-s2'), s3 = document.getElementById('wf-s3');
    stepsEl.style.display = 'grid';
    [s1, s2, s3].forEach(x => { x.className = 'wf-step'; });
    s1.classList.add('running');

    const outSlot = document.getElementById(`wf-out-${mod}`);
    clearModuleVideos(mod);
    outSlot.innerHTML = `<div class="wf-result-card" style="color:var(--text-muted);font-size:13.5px;">工作流正在执行「${MODS[mod].name}」，请稍候…</div>`;

    setTimeout(() => { s1.className = 'wf-step done'; s2.classList.add('running'); }, 180);

    const res = await SB.post('/api/agent/run', {
      module: mod,
      mode: 'workflow',
      text: displayText,
      payload: payloadObj,
      image_base64: (uploadB64 && uploadB64.startsWith('data:image/')) ? uploadB64 : '',
      sample_image_url: sampleImg || '',
      vision_mode: visionMode,
      uploaded_doc_text: extraMeta.docText || '',
      uploaded_file_name: extraMeta.fileName || '',
      uploaded_preview_url: extraMeta.previewUrl || '',
      history: [] // 工作流直出模式：每次单框独立直出，零历史上下文干扰！
    });

    s1.className = 'wf-step done';
    s2.className = 'wf-step done';
    s3.className = 'wf-step done';

    if (!res.ok) {
      outSlot.innerHTML = `<div class="wf-result-card"><div class="badge badge-err">${esc(res.error || '执行失败')}</div></div>`;
      return '';
    }

    const maskedWfMod = SB.maskModelLabel(res.model, res.engine_mode);
    const modeTag = res.engine_mode === 'cloud'
      ? `在线 · ${maskedWfMod}`
      : (res.engine_mode === 'ollama' ? `本机 · ${maskedWfMod}` : '本地规则引擎');

    outSlot.innerHTML = `
      <div class="wf-result-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding-bottom:10px;border-bottom:1px solid var(--border-soft);">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:15px;color:var(--text-main);">直出成果 · ${esc(res.summary || MODS[mod].name)}</strong>
            <span class="badge badge-pri">${esc(modeTag)}</span>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm" data-copy-wf>复制结论</button>
            <a href="${MODS[mod].backendUrl}" class="btn btn-sm">后台完整版 ↗</a>
          </div>
        </div>
        <div data-wf-body style="display:grid;gap:12px;"></div>
      </div>
    `;
    renderAgentResult(mod, outSlot.querySelector('[data-wf-body]'), res, uploadB64 || sampleImg || '');

    outSlot.querySelector('[data-copy-wf]').addEventListener('click', (e) => {
      const txt = res.llm_answer || res.summary || '';
      if (navigator.clipboard) navigator.clipboard.writeText(txt);
      e.target.textContent = '已复制 ✓';
      setTimeout(() => { e.target.textContent = '复制结论'; }, 1500);
    });

    VAULTS[mod].wfLastSummary = res.summary || '';
    if (sid && res.summary) {
      SB.post('/api/test-samples/record-run', { id: sid, last_output: res.summary }).catch(() => {});
    }
    return res.summary || '';
  }

  async function runSample(mod, sample) {
    if (mod !== activeMod) switchModule(mod);
    let obj = null;
    const raw = (sample.input_payload || '').trim();
    if (raw.startsWith('{') && raw.endsWith('}')) {
      try { obj = JSON.parse(raw); } catch (_) {}
    }
    const text = buildUserTextFromSample(mod, sample);
    if (uiMode === 'workflow') {
      // 工作流模式：仅载入样本内容与图片到输入框，不自动弹出结果，等用户点击「生成结果」才开始加载
      const v = VAULTS[mod];
      v.wfDraft = text;
      v.wfImgB64 = '';
      v.wfSampleImg = sample.image_url || '';
      v.wfImgName = sample.image_url ? sample.title : '';
      v.wfSamplePayload = obj;
      v.wfSampleId = sample.id;
      restoreModuleUI(mod);
      const outSlot = document.getElementById(`wf-out-${mod}`);
      if (outSlot) {
        clearModuleVideos(mod);
        outSlot.innerHTML = `<div class="wf-result-card" style="color:var(--text-muted);font-size:13px;">已载入测试样本「<strong style="color:var(--text-main);">${esc(sample.title)}</strong>」，请核对或补充内容后点击上方 <strong style="color:var(--jsti-blue);">生成结果 →</strong> 开始加载。</div>`;
      }
      const runBtn = document.getElementById('wf-btn-run');
      if (runBtn) runBtn.focus();
      return '已载入工作流输入框，等待点击「生成结果」';
    }
    return executeInChat(mod, text, obj, sample.image_url || '', '', sample.id);
  }

  async function ingestUserFile(file, targetMode) {
    const v = VAULTS[activeMod];
    const isImg = file.type && file.type.startsWith('image/');
    const rd = new FileReader();
    rd.onload = async () => {
      const dataUrl = rd.result;
      if (targetMode === 'chat') {
        v.chatImgB64 = dataUrl;
        v.chatImgName = `正在解析 ${file.name}…`;
        v.chatDocText = '';
        v.chatPreviewUrl = isImg ? dataUrl : '';
      } else {
        v.wfImgB64 = dataUrl;
        v.wfSampleImg = '';
        v.wfImgName = `正在解析 ${file.name}…`;
        v.wfDocText = '';
        v.wfPreviewUrl = isImg ? dataUrl : '';
      }
      restoreModuleUI(activeMod);

      // 若为 PDF / Word / TXT，或非 p3 模块上传图纸照片，立即在服务端执行真文件抽字 / OCR！
      if (!isImg || activeMod !== 'p3') {
        try {
          const ing = await SB.post('/api/upload/ingest', { file_name: file.name, file_base64: dataUrl });
          if (ing && ing.ok) {
            const tagTxt = ing.char_count > 0
              ? `${file.name}（已实提 ${ing.char_count} 字）`
              : `${file.name}（已就绪）`;
            if (targetMode === 'chat') {
              v.chatImgName = tagTxt;
              v.chatDocText = ing.extracted_text || '';
              if (ing.preview_image_url) v.chatPreviewUrl = ing.preview_image_url;
            } else {
              v.wfImgName = tagTxt;
              v.wfDocText = ing.extracted_text || '';
              if (ing.preview_image_url) v.wfPreviewUrl = ing.preview_image_url;
            }
            restoreModuleUI(activeMod);
            return;
          }
        } catch (_) {}
      }
      if (targetMode === 'chat') v.chatImgName = file.name;
      else v.wfImgName = file.name;
      restoreModuleUI(activeMod);
    };
    rd.readAsDataURL(file);
  }

  function handleChatSend() {
    const inp = document.getElementById('chat-input');
    const txt = inp.value.trim();
    const v = VAULTS[activeMod];
    if (!txt && !v.chatImgB64 && !v.chatDocText) return;
    const imgB64 = v.chatImgB64;
    const extraMeta = {
      docText: v.chatDocText || '',
      fileName: v.chatImgName || '',
      previewUrl: v.chatPreviewUrl || ''
    };
    const show = txt || `请分析现场上传文件：${v.chatImgName || '实拍图/文档'}`;
    inp.value = '';
    inp.style.height = 'auto';
    v.chatDraft = '';
    v.chatImgB64 = '';
    v.chatImgName = '';
    v.chatDocText = '';
    v.chatPreviewUrl = '';
    document.getElementById('attach-preview').style.display = 'none';
    document.getElementById('chat-file').value = '';
    executeInChat(activeMod, show, null, '', imgB64, null, extraMeta);
  }

  function handleWorkflowRun() {
    const inp = document.getElementById('wf-input');
    const txt = inp.value.trim();
    const v = VAULTS[activeMod];
    if (!txt && !v.wfImgB64 && !v.wfSampleImg && !v.wfDocText) return;
    const sameDraft = txt === (v.wfDraft || '').trim();
    v.wfDraft = txt;
    const extraMeta = {
      docText: v.wfDocText || '',
      fileName: v.wfImgName || '',
      previewUrl: v.wfPreviewUrl || ''
    };
    const show = txt || `请分析现场上传文件：${v.wfImgName || '实拍图/文档'}`;
    const payloadObj = sameDraft ? v.wfSamplePayload : null;
    const sid = sameDraft ? v.wfSampleId : null;
    executeInWorkflow(activeMod, show, payloadObj, v.wfSampleImg || '', v.wfImgB64 || '', sid, extraMeta);
  }

  // ============== 启动绑定 ==============
  document.addEventListener('DOMContentLoaded', () => {
    SB.ensureModals();
    refreshLlmBadge();

    if (window.MotionKit) {
      navCtrl = MotionKit.bindSharedIndicator('#agent-mod-nav', '.mod-tab', '#agent-nav-ind');
    }
    document.querySelectorAll('#agent-mod-nav .mod-tab').forEach(b => b.addEventListener('click', () => switchModule(b.dataset.mod)));
    document.querySelectorAll('#ui-mode-switch .mode-btn').forEach(b => b.addEventListener('click', () => switchUiMode(b.dataset.uimode)));

    document.getElementById('btn-llm-cfg').addEventListener('click', () => SB.openLlmConfigModal());
    document.getElementById('btn-agent-theme').addEventListener('click', () => {
      const dark = document.documentElement.classList.toggle('dark');
      localStorage.setItem('sb_theme', dark ? 'dark' : 'light');
    });

    // 顶栏「+」与输入栏「新建对话」：归档当前对话并开启新会话
    document.getElementById('btn-new-chat').addEventListener('click', startNewConversation);
    document.getElementById('btn-new-session').addEventListener('click', startNewConversation);
    // 输入栏「清除记录」：立即清空当前对话内容与上下文记忆
    document.getElementById('btn-clear-chat').addEventListener('click', clearCurrentConversation);
    // 记忆模式一键切换：模块独立记忆 ⇄ 跨模块上下文记忆
    document.getElementById('btn-mem-mode').addEventListener('click', toggleMemoryMode);
    const vSelEl = document.getElementById('sel-vision-mode');
    if (vSelEl) {
      vSelEl.value = visionMode;
      vSelEl.addEventListener('change', (e) => {
        visionMode = e.target.value;
        localStorage.setItem('sb_vision_mode', visionMode);
      });
    }

    // 侧边栏「样本库 / 历史对话」切换
    document.querySelectorAll('#side-tabs .side-tab').forEach(b => b.addEventListener('click', () => switchSideTab(b.dataset.stab)));

    document.getElementById('side-btn-req').addEventListener('click', () => SB.openRequirementModal(activeMod));
    document.getElementById('side-btn-files').addEventListener('click', () => SB.openModuleFilesModal(activeMod));
    document.getElementById('side-btn-add').addEventListener('click', () => {
      if (sideTab === 'history') startNewConversation();
      else SB.openTestSamplesModal(activeMod);
    });

    // 对话模式全格式附件上传（图片 / PDF / Word / TXT）与粘贴
    document.getElementById('btn-attach').addEventListener('click', () => document.getElementById('chat-file').click());
    document.getElementById('chat-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      ingestUserFile(f, 'chat');
    });
    document.getElementById('attach-clear').addEventListener('click', () => {
      const v = VAULTS[activeMod];
      v.chatImgB64 = ''; v.chatImgName = ''; v.chatDocText = ''; v.chatPreviewUrl = '';
      document.getElementById('chat-file').value = '';
      restoreModuleUI(activeMod);
    });

    const ci = document.getElementById('chat-input');
    ci.addEventListener('input', () => {
      ci.style.height = 'auto';
      ci.style.height = Math.min(140, ci.scrollHeight) + 'px';
    });
    ci.addEventListener('paste', (e) => {
      const items = (e.clipboardData && e.clipboardData.items) || [];
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) {
            ingestUserFile(f, 'chat');
            e.preventDefault();
            break;
          }
        }
      }
    });
    ci.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleChatSend(); }
    });
    document.getElementById('btn-send').addEventListener('click', handleChatSend);

    // 工作流直出模式附件上传 / 清空 / 执行
    document.getElementById('wf-btn-attach').addEventListener('click', () => document.getElementById('wf-file').click());
    document.getElementById('wf-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      ingestUserFile(f, 'wf');
    });
    document.getElementById('wf-attach-clear').addEventListener('click', () => {
      const v = VAULTS[activeMod];
      v.wfImgB64 = ''; v.wfSampleImg = ''; v.wfImgName = ''; v.wfDocText = ''; v.wfPreviewUrl = '';
      document.getElementById('wf-file').value = '';
      restoreModuleUI(activeMod);
    });
    document.getElementById('wf-btn-clear').addEventListener('click', () => {
      const v = VAULTS[activeMod];
      v.wfDraft = ''; v.wfImgB64 = ''; v.wfSampleImg = ''; v.wfImgName = '';
      v.wfSamplePayload = null; v.wfSampleId = null;
      document.getElementById(`wf-out-${activeMod}`).innerHTML = '';
      restoreModuleUI(activeMod);
    });
    document.getElementById('wf-btn-run').addEventListener('click', handleWorkflowRun);
    document.getElementById('wf-input').addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); handleWorkflowRun(); }
    });

    window.addEventListener('sb-samples-updated', (e) => {
      const t = (e.detail && e.detail.tag) || activeMod;
      loadSamples(t);
    });
    window.addEventListener('sb-llm-updated', refreshLlmBadge);
    window.SB_RUN_SAMPLE = async (sample) => runSample(sample.module_tag || activeMod, sample);

    const qs = new URLSearchParams(location.search);
    const qm = qs.get('mod');
    const qu = qs.get('ui');
    loadVideoLibrary();
    switchModule(MODS[qm] ? qm : 'p1');
    if (qu === 'workflow') switchUiMode('workflow');
  });
})();
