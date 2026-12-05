/* ==========================================================================
   JSTI 2026 VI × Apple-Design-Skill 10 方案共享真实数据与交互内核
   - 真实接入 1080P AI 超分交底视频、5 场景可点选互动 AR 模拟器、最新未系安全带实拍框选
   - 严格沿用 JSTI 苏交科 VI 体系，彻底去除“自动兜底”等冗余技术信息
   ========================================================================== */
window.JSTI_PROPOSAL_BASE = (location.protocol === 'file:') ? 'http://127.0.0.1:8899' : '';

window.PROPOSAL_LIST = [
  { id: 'v01', file: 'v01-inset-grouped.html', name: 'Inset Grouped 分组卡片流', hig: 'iOS / macOS Settings 分组', desc: '同心圆角独立分组 + 大写眉标 + 0.5px 发丝分隔，模块边界一目了然', best: '日常高频全模块问答、手机/桌面通用' },
  { id: 'v02', file: 'v02-macos-inspector.html', name: 'NavigationSplitView 主从检视台', hig: 'macOS Notes / Photos Inspector', desc: '左主内容聚焦结论与影音，右侧 340px 毛玻璃 Inspector 收纳指标/测验/闭环', best: '桌面端宽屏审阅、零纵向堆叠' },
  { id: 'v03', file: 'v03-liquid-glass.html', name: 'Liquid Glass 悬浮玻璃空间层', hig: 'visionOS / iOS 26 Liquid Glass', desc: '多层级折射毛玻璃卡片 + 顶部悬浮胶囊 Ornament 瞬时锚点定位', best: '领导汇报演示、高定视觉展示' },
  { id: 'v04', file: 'v04-bento-grid.html', name: 'Keynote Bento Box 便当盒矩阵', hig: 'Apple Keynote Bento Grid', desc: '12 列非对称便当盒布局：核心定论 + 16:9 影片 + 危险源/测验一屏总览', best: '一屏看全重点、减少上下滚屏' },
  { id: 'v05', file: 'v05-segmented-deck.html', name: 'Segmented 弹簧分段单屏卡', hig: 'Apple Fluid Spring Segmented Control', desc: '顶部精炼 1 句核心定论 + 物理弹簧滑块分段栏，一次只看一个聚焦板块', best: '极致克制降噪、拒绝信息过载' },
  { id: 'v06', file: 'v06-editorial-news.html', name: 'Apple News+ × JSTI 画册社论', hig: 'Apple News+ Editorial Grid', desc: '左侧大号节标 01/02/03 导读提要，右侧宽幅影音表格与香槟金边注', best: '技术交底文档、总工规范审查报告' },
  { id: 'v07', file: 'v07-progressive-sheets.html', name: 'Progressive 渐进披露折叠层', hig: 'Apple Progressive Disclosure Sheets', desc: '默认高亮核心定论与影音舞台，规范溯源/台账收纳为带摘要的弹簧抽屉', best: '先看结论再按需深挖细节' },
  { id: 'v08', file: 'v08-activity-timeline.html', name: 'Workflow 三段式工程闭环轴', hig: 'Apple Activity / Shortcuts Stepper', desc: '01 诊断研判 → 02 影音/抓拍实证 → 03 测验/派单闭环，流程清晰可追', best: '班前交底与违规整改闭环管控' },
  { id: 'v09', file: 'v09-pro-command-hud.html', name: 'Pro Apps 深海工程指挥台', hig: 'Final Cut / Logic Pro Studio', desc: '默认 JSTI 深海夜览，顶部等宽 KPI 指标带 + 双视窗精密检视', best: '项目指挥部大屏、夜间安全值守' },
  { id: 'v10', file: 'v10-stage-manager.html', name: 'Stage Manager 焦点舞台卡栈', hig: 'iPadOS Stage Manager', desc: '1 个超大焦点主舞台 + 左侧微型预览卡栈，点选任意子板块丝滑换位放大', best: '多模态交互演示、沉浸式切换' }
];

window.MODULE_DATA = {
  p1: {
    key: 'p1',
    short: '安全交底',
    code: '01 · SAFETY BRIEFING',
    question: '待会要进谷阳地道箱室里刷防腐漆，进洞前要先干啥？给我出个交底给大伙放一遍。',
    title: '有限空间｜谷阳地道箱室防腐涂装班前交底',
    verdictBadge: { text: '高危受限作业 · 须签认上岗', tone: 'warn' },
    kpis: [
      { label: '强制通风', value: '≥ 30 min', tone: 'blue' },
      { label: '氧气红线', value: '19.5~23.5%', tone: 'ok' },
      { label: '防爆照明', value: '≤ 12 V', tone: 'gold' },
      { label: '洞外监护', value: '100% 在岗', tone: 'err' }
    ],
    summary: '严守“先通风、再检测、后作业”铁律：轴流风机强制送风满 30 分钟，四合一气体检测仪全项合格并登记签字后方可入洞，洞外必须专人持绳全程监护。',
    hazards: ['缺氧窒息（O₂ < 19.5%）', '防腐漆挥发可燃爆燃（LEL 超标）', '硫化氢/一氧化碳中毒', '盲目下洞施救致次生伤亡'],
    controls: [
      { no: '01', text: '进洞前开启轴流风机连续强制通风不少于 30 分钟，风管直抵箱室底部置换浊气。', ref: 'JTG F90-2015 §5.11' },
      { no: '02', text: '使用校验合格的四合一检测仪分层检测：O₂ 19.5%~23.5%、CO < 20ppm、H₂S < 10ppm、LEL < 10%。', ref: 'JTG F90-2015 §5.11' },
      { no: '03', text: '箱室内强制采用 ≤12V 防爆行灯，严禁携带火种及非防爆电动工具。', ref: 'JGJ 46 / F90' },
      { no: '04', text: '洞口设专职监护员全程清点人数与对讲联络，作业人员须系安全救生绳，遇报警立即撤离。', ref: '监护红线' }
    ],
    video: {
      topic: 'V3 有限空间｜谷阳地道箱室通风测气',
      site: '谷阳服务区下穿地道 / 箱涵有限空间',
      norm: 'JTG F90-2015 先通风再检测后作业',
      clips: {
        realistic: { label: '真人化实景', url: '/generated-videos/real_v3.mp4', poster: '/generated-videos/posters/real_v3.jpg', spec: '1080P AI超分 · 播音级清晰配音 · 7.55 MB' },
        stickman: { label: '火柴人警示', url: '/generated-videos/stick_v3.mp4', poster: '', spec: '1080P AI超分 · 正反强对比 · 2.39 MB' },
        animation: { label: '3D 动画演示', url: '/generated-videos/anim_v3.mp4', poster: '', spec: '1080P AI超分 · BIM 气流剖面 · 7.19 MB' }
      },
      arBg: '/test-samples/sample_confined_space.jpg',
      arSpots: [
        { x: 240, y: 190, title: '洞外专职监护员', clause: '监护红线', risk: '监护离岗或盲目下洞施救极易酿成多人次生伤亡', fix: '专人持四合一检测仪与登记本全程值守，紧握救生联络绳', ok: true },
        { x: 485, y: 365, title: '轴流风机正压送风', clause: '先通风 ≥30m', risk: '未足时通风导致底部积聚高浓度有机溶剂与硫化氢', fix: '黄色风管伸入箱室底部持续强制送风不少于 30 分钟', ok: true },
        { x: 425, y: 265, title: '四合一分层测气', clause: '再检测达标', risk: '凭嗅觉代替仪器检测，极易瞬间中毒昏迷', fix: '实时读数确认 O₂ 20.9%、CO 0ppm、H₂S 0ppm、LEL 0%', ok: true },
        { x: 565, y: 280, title: '箱室深处涂装暗区', clause: '12V 防爆', risk: '防腐漆挥发气体遇 220V 普通灯泡火花瞬间爆燃', fix: '强制采用 ≤12V 安全防爆照明，全员佩戴防毒面具与救生绳', ok: false }
      ]
    },
    quiz: {
      q: '进入谷阳地道箱室涂装作业前，下列操作顺序哪项完全符合安全红线？',
      options: [
        'A. 闻着没异味直接戴安全帽下洞，边刷漆边开风机',
        'B. 先强制通风满 30 分钟 → 四合一测气全项达标 → 12V 防爆照明 + 洞外专人监护入洞',
        'C. 用 220V 碘钨灯照亮洞底，一个人快速刷完马上上来'
      ],
      ans: 1
    },
    records: [
      { worker: '钱志伟', team: '谷阳地道涂装班', score: '100 分', status: '合格上岗', ok: true, time: '18:36:12' },
      { worker: '赵建华', team: '丹徒桥梁一班', score: '100 分', status: '合格上岗', ok: true, time: '17:50:08' },
      { worker: '刘小军', team: '镇江南架子班', score: '0 分', status: '拦下补考', ok: false, time: '17:42:19' }
    ]
  },
  p2: {
    key: 'p2',
    short: '质量通病',
    code: '02 · QUALITY PREVENTION',
    question: '现浇箱梁腹板拆模老容易出蜂窝麻面，班前交底重点卡哪几条？',
    title: '桥梁工程｜现浇箱梁腹板蜂窝麻面与露筋班前预控',
    verdictBadge: { text: '班前直用预控卡 · 附规范出处', tone: 'pri' },
    kpis: [
      { label: '分层厚度', value: '≤ 30 cm', tone: 'blue' },
      { label: '振捣间距', value: '≤ 1.5 R', tone: 'ok' },
      { label: '拆模强度', value: '≥ 2.5 MPa', tone: 'gold' },
      { label: '规范依据', value: '3650-2020', tone: 'blue' }
    ],
    summary: '核心卡控“模板严密润湿、分层 30cm 浇筑、快插慢拔不漏振、腹板钢筋密集区改用 Ø30 小振捣棒”，杜绝拆模蜂窝麻面与保护层露筋。',
    image: '/test-samples/sample_bridge_defect.jpg',
    causes: [
      '波纹管与腹板箍筋密集，普通 Ø50 振捣棒插不到位形成漏振空洞',
      '模板接缝未贴止浆海绵条导致水泥浆流失、局部露石子',
      '单次下料过厚（>50cm）或坍落度偏小造成混凝土离析卡料'
    ],
    preventions: [
      { no: '01', text: '腹板混凝土严格按 ≤30cm 分层斜向浇筑，下料自由倾落高度超过 2m 必须加串筒。', ref: 'JTG/T 3650-2020 §6.9' },
      { no: '02', text: '预应力管道密集区配 Ø30 细振捣棒快插慢拔，插入下层 5~10cm 至表面泛浆不再冒泡。', ref: 'JTG/T 3650-2020 §6.9.4' },
      { no: '03', text: '模板拼缝贴双面止浆条、均匀涂刷脱模剂，垫块按 ≥4 个/m² 梅花形绑扎确保保护层。', ref: 'G4011 施设图 P12' }
    ],
    checklist: [
      '模板拼缝无错台漏浆，已贴止浆条并涂刷脱模剂',
      '现场备齐 Ø50 + Ø30 双规格插入式振捣棒及备用电机',
      '实测入模坍落度 160±20mm，无泌水离析现象',
      '腹板钢筋保护层垫块间距 ≤0.8m 且绑扎牢固'
    ]
  },
  p3: {
    key: 'p3',
    short: '视觉识别',
    code: '03 · AI VISION SAFETY',
    question: '高架盘扣架上干活的师傅戴了安全帽穿了反光衣，但没系安全带，能抓出来不？',
    title: '高处临边实时抓拍复核 · CAM-DT-09 丹徒枢纽 25m 盘扣走道',
    verdictBadge: { text: '发现高危违规 · 实时预警 AG-190404', tone: 'err' },
    kpis: [
      { label: '检出人数', value: '1 人', tone: 'blue' },
      { label: '安全帽/反光衣', value: '已佩戴', tone: 'ok' },
      { label: '高处安全带', value: '未系挂', tone: 'err' },
      { label: '处置状态', value: '待整改', tone: 'warn' }
    ],
    summary: '多通道视觉引擎已精准识别该名 25m 高处作业人员虽佩戴黄色安全帽与橙色反光背心，但全身未系五点式安全带、无双钩生命绳，已自动立单推送整改。',
    image: '/test-samples/sample_no_harness.jpg',
    boxes: [
      { id: 1, x: 0.419, y: 0.076, w: 0.114, h: 0.849, state: 'UNSAFE', tag: '#1 未系安全带 (0.82)', col: '#B91C1C' }
    ],
    rows: [
      { id: '人员 #1', helmet: '黄色安全帽 ✓', vest: '橙色反光背心 ✓', harness: '未系安全带（高危）', verdict: '高危违规 · 立即停工系挂' }
    ],
    alerts: [
      { code: 'AG-190404', site: 'CAM-DT-09 · 25m 盘扣走道', rule: '已戴帽穿反光衣，但高处未系安全带', status: 'pending', time: '19:04:04' },
      { code: 'AG-190340', site: 'CAM-DT-08 · E 匝道 26m 支架', rule: '右侧临边人员未戴帽、未穿反光衣、未系安全带', status: 'fixed', time: '19:03:40' },
      { code: 'TS-190313', site: 'CAM-SD-02 · 汽车吊警戒区', rule: '便装人员未戴安全帽靠近吊装警戒带', status: 'verified', time: '19:03:13' }
    ]
  },
  p4: {
    key: 'p4',
    short: '规范图纸',
    code: '04 · STANDARDS & DRAWINGS',
    question: 'G4011 现浇箱梁 C50 混凝土粗集料压碎值和主筋间距允许偏差怎么控？',
    title: '现行规范条文 × G4011 施设图纸双轨核对结果',
    verdictBadge: { text: '已隔离 220 本废止旧标 · 100% 现行依据', tone: 'ok' },
    kpis: [
      { label: 'C50 压碎值', value: '≤ 10%', tone: 'blue' },
      { label: '主筋间距偏差', value: '± 10 mm', tone: 'ok' },
      { label: '命中现行规范', value: '2 本', tone: 'gold' },
      { label: '拦截废止旧标', value: '1 本', tone: 'err' }
    ],
    summary: '按现行《JTG/T 3650-2020》P51 与 G4011 第 4 册第 2 分册箱梁图核对：C50 混凝土粗集料压碎指标应取 I 类 ≤10%，受力主筋安装间距允许偏差为 ±10mm；旧版 F50-2011 已自动隔离。',
    standards: [
      { code: 'JTG/T 3650-2020', page: 'P51', status: '现行有效', ok: true, snippet: '≥C50 混凝土粗集料采用 I 类碎石，压碎值指标 ≤10%；受力钢筋排距偏差 ±5mm，同排主筋间距允许偏差 ±10mm。' },
      { code: 'JTG/T F50-2011', page: '已隔离', status: '已废止旧标', ok: false, snippet: '已被现行《JTG/T 3650-2020 公路桥涵施工技术规范》替代，系统默认拦截禁止引用。' }
    ],
    drawings: [
      { vol: '第四册第二分册 · E 匝道桥', code: 'S4-2-P12', title: '现浇预应力箱梁普通钢筋构造图', img: '/test-samples/bp_e_ramp_rebar.png' },
      { vol: '第四册第二分册 · E 匝道桥', code: 'S4-2-P05', title: '现浇箱梁横断面及一般构造图', img: '/test-samples/bp_e_ramp_girder.png' }
    ]
  },
  p5: {
    key: 'p5',
    short: '方案审查',
    code: '05 · COMPLIANCE AUDIT',
    question: '审查 E 匝道桥 26m 盘扣支架专项方案与修改版施工图说明是否存在规范冲突。',
    title: 'E 匝道桥 26m 盘扣支架与修改版施工图合规审查报告',
    verdictBadge: { text: '红线冲突 2 项 · 效力提示 1 项 · 通过 2 项', tone: 'err' },
    kpis: [
      { label: '红线冲突', value: '2 项', tone: 'err' },
      { label: '效力提示', value: '1 项', tone: 'warn' },
      { label: '核验通过', value: '2 项', tone: 'ok' },
      { label: '隔离废止旧标', value: '220 本', tone: 'blue' }
    ],
    summary: '核查发现 2 项红线缺失：26m 支架属超危大工程但方案未列专家论证流程，且进场钢管壁厚仅写“抽检”未给 ≥3.2mm 判定限值；同时检出 1 处旧标残余引用需替换为现行规范。',
    findings: [
      { cat: '红线冲突', sev: 'err', loc: '专项方案第 3.2 节（26m 支架）', clause: 'JTG F90-2015 §5.7 / 危大工程规定', fix: '搭设高度 26m ≥ 24m 属超过一定规模危大工程，须补充专家论证与预压方案。' },
      { cat: '红线冲突', sev: 'err', loc: '图纸说明第 5 条（钢管抽检）', clause: 'JTG/T 3650-2020 支架验收条款', fix: '明确盘扣立杆进场实测壁厚 ≥3.2mm 及抽检组批比例，不可仅写“进场抽检”。' },
      { cat: '效力提示', sev: 'warn', loc: '附录引用清单（旧标残留）', clause: 'JTG F80/1-2017 替代 2004 版', fix: '删除已废止的 JTG F801-2004 引用，统一更新为现行 JTG F80/1-2017。' },
      { cat: '核验通过', sev: 'ok', loc: 'C50 箱梁集料与主筋偏差', clause: 'JTG/T 3650-2020 P51', fix: '压碎值 ≤10%、主筋间距 ±10mm 均与现行规范及图纸 P12 一致。' }
    ],
    cadImg: '/test-samples/bp_e_ramp_girder.png',
    briefImg: '/test-samples/sample_scaffold_edge.jpg'
  }
};

window.AppleProposalKit = (() => {
  const base = window.JSTI_PROPOSAL_BASE;
  const url = (p) => p ? (p.startsWith('http') ? p : base + p) : '';
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function initTheme(defaultDark = false) {
    const saved = localStorage.getItem('jsti_apple_demo_theme');
    const dark = saved ? saved === 'dark' : defaultDark;
    document.documentElement.classList.toggle('dark', dark);
    return dark;
  }

  function toggleTheme() {
    const dark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('jsti_apple_demo_theme', dark ? 'dark' : 'light');
    return dark;
  }

  function mountProposalDock(currentId) {
    // 若嵌入在总览选型台的实时视窗中，不重复显示底部悬浮坞
    if (new URLSearchParams(location.search).get('embed') === '1') return;
    const list = window.PROPOSAL_LIST;
    const idx = list.findIndex(x => x.id === currentId);
    const cur = list[idx] || list[0];
    const modQs = new URLSearchParams(location.search).get('mod');
    const qSuffix = modQs ? `?mod=${encodeURIComponent(modQs)}` : '';
    const dock = document.createElement('div');
    dock.className = 'apple-proposal-dock';
    dock.innerHTML = `
      <a href="index.html" class="dock-btn" title="打开实时快切 & 双版对比选型台">⊞ 选型台</a>
      <span class="dock-sep"></span>
      <div class="dock-nums">
        ${list.map(p => `
          <a href="${p.file}${qSuffix}" class="dock-num ${p.id === cur.id ? 'active' : ''}" title="${p.id.toUpperCase()} · ${p.name}（${p.hig}）">${p.id.slice(1)}</a>
        `).join('')}
      </div>
      <span class="dock-sep"></span>
      <button type="button" class="dock-btn" id="dock-theme-btn">深浅</button>
    `;
    document.body.appendChild(dock);
    dock.querySelector('#dock-theme-btn').addEventListener('click', () => toggleTheme());
  }

  function mountVideoAndAR(container, p1Data) {
    let mode = 'realistic'; // realistic | stickman | animation | ar
    let rafId = 0;

    function stopAR() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }

    function render() {
      stopAR();
      const v = p1Data.video;
      const isAr = mode === 'ar';
      const clip = !isAr ? v.clips[mode] : null;
      container.innerHTML = `
        <div class="ap-media-shell">
          <div class="ap-media-bar">
            <div class="ap-seg-group" role="tablist">
              <button type="button" class="ap-seg ${mode === 'realistic' ? 'active' : ''}" data-m="realistic">真人化实景</button>
              <button type="button" class="ap-seg ${mode === 'stickman' ? 'active' : ''}" data-m="stickman">火柴人警示</button>
              <button type="button" class="ap-seg ${mode === 'animation' ? 'active' : ''}" data-m="animation">3D 动画演示</button>
              <button type="button" class="ap-seg ${mode === 'ar' ? 'active' : ''}" data-m="ar">互动 AR 演练</button>
            </div>
            <span class="ap-media-spec">${isAr ? '4 处可点选热点 · 风险/整改双态' : esc(clip.spec)}</span>
          </div>
          <div class="ap-media-stage" data-stage></div>
        </div>
      `;
      container.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => {
        mode = b.dataset.m;
        render();
      }));
      const stage = container.querySelector('[data-stage]');
      if (!isAr) {
        stage.innerHTML = `
          <video controls playsinline preload="metadata" ${clip.poster ? `poster="${url(clip.poster)}"` : ''} src="${url(clip.url)}" style="width:100%;height:100%;display:block;object-fit:contain;background:#050A14;"></video>
        `;
      } else {
        mountInteractiveAR(stage, v, (id) => { rafId = id; });
      }
    }

    render();
    return stopAR;
  }

  function mountInteractiveAR(stageEl, vData, setRaf) {
    let simMode = 'risk';
    let spotIdx = 3;
    const seen = new Set([3]);
    stageEl.innerHTML = `
      <div style="position:relative;width:100%;height:100%;display:flex;flex-direction:column;background:#050A14;">
        <div style="position:relative;flex:1;min-height:0;cursor:pointer;">
          <canvas width="960" height="540" style="width:100%;height:100%;display:block;"></canvas>
        </div>
        <div style="padding:8px 10px;background:rgba(8,14,26,0.94);border-top:1px solid rgba(255,255,255,0.08);display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" class="ap-ar-btn active" data-am="risk">⚠ 风险排查态</button>
            <button type="button" class="ap-ar-btn" data-am="safe">✓ 整改达标态</button>
            ${vData.arSpots.map((s, i) => `<button type="button" class="ap-ar-btn ${i === spotIdx ? 'active' : ''}" data-sp="${i}">${i + 1}. ${esc(s.title)}</button>`).join('')}
          </div>
          <span data-seen style="font-size:11px;color:#D4B483;font-weight:700;">已排查 1/4</span>
        </div>
      </div>
    `;
    const cv = stageEl.querySelector('canvas');
    const ctx = cv.getContext('2d');
    const seenEl = stageEl.querySelector('[data-seen]');
    const bg = new Image();
    bg.src = url(vData.arBg);

    const sync = () => {
      seenEl.textContent = `已排查 ${seen.size}/${vData.arSpots.length}${seen.size === vData.arSpots.length ? ' ✓' : ''}`;
      stageEl.querySelectorAll('[data-am]').forEach(b => b.classList.toggle('active', b.dataset.am === simMode));
      stageEl.querySelectorAll('[data-sp]').forEach((b, i) => b.classList.toggle('active', i === spotIdx));
    };
    stageEl.querySelectorAll('[data-am]').forEach(b => b.addEventListener('click', () => { simMode = b.dataset.am; sync(); }));
    stageEl.querySelectorAll('[data-sp]').forEach(b => b.addEventListener('click', () => { spotIdx = +b.dataset.sp; seen.add(spotIdx); sync(); }));
    cv.addEventListener('click', (e) => {
      const r = cv.getBoundingClientRect();
      const cx = (e.clientX - r.left) * (cv.width / r.width);
      const cy = (e.clientY - r.top) * (cv.height / r.height);
      let best = -1, bd = 95;
      vData.arSpots.forEach((s, i) => {
        const d = Math.hypot(cx - s.x, cy - s.y);
        if (d < bd) { bd = d; best = i; }
      });
      if (best >= 0) { spotIdx = best; seen.add(best); sync(); }
    });

    function tick(now) {
      const W = cv.width, H = cv.height, pulse = (Math.sin(now * 0.006) + 1) * 0.5;
      ctx.fillStyle = '#050A14'; ctx.fillRect(0, 0, W, H);
      if (bg.complete && bg.naturalWidth > 0) ctx.drawImage(bg, 0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(6,11,22,0.45)'); g.addColorStop(0.5, 'rgba(6,11,22,0.12)'); g.addColorStop(1, 'rgba(6,11,22,0.85)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      // 动态送风气流粒子（风险态红色毒气 vs 整改态蓝色新风）
      for (let i = 0; i < 16; i++) {
        const t = ((now * 0.00055 + i / 16) % 1);
        const px = 385 + t * 265;
        const py = 405 - Math.sin(t * Math.PI) * 100 - t * 65;
        ctx.fillStyle = simMode === 'risk'
          ? `rgba(248,113,113,${Math.sin(t * Math.PI) * 0.80})`
          : `rgba(56,189,248,${Math.sin(t * Math.PI) * 0.92})`;
        ctx.beginPath(); ctx.arc(px, py, 4.5 + Math.sin(t * Math.PI) * 3, 0, Math.PI * 2); ctx.fill();
      }

      vData.arSpots.forEach((s, i) => {
        const act = i === spotIdx;
        const okNow = simMode === 'safe' ? true : s.ok;
        const col = okNow ? '#34D399' : '#F87171';
        ctx.save();
        ctx.strokeStyle = col; ctx.lineWidth = act ? 2.8 : 1.6;
        ctx.beginPath(); ctx.arc(s.x, s.y, (act ? 15 : 10) + pulse * 8, 0, Math.PI * 2);
        ctx.globalAlpha = act ? 0.85 - pulse * 0.45 : 0.48; ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(s.x, s.y, act ? 8.5 : 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#050A14'; ctx.font = '800 10px ui-monospace, monospace'; ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), s.x, s.y + 3.5); ctx.textAlign = 'left';

        if (act) {
          const bw = 310, bh = 74;
          const rx = s.x > W * 0.5 ? Math.max(18, s.x - bw - 26) : Math.min(W - bw - 18, s.x + 26);
          const ry = Math.max(24, Math.min(H - bh - 24, s.y - 36));
          ctx.fillStyle = 'rgba(7,14,28,0.92)'; ctx.strokeStyle = col; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.roundRect(rx, ry, bw, bh, 12); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#FFFFFF'; ctx.font = '700 13.5px -apple-system, "PingFang SC", sans-serif';
          ctx.fillText(`${okNow ? '✓' : '⚠'} ${s.title} · ${s.clause}`, rx + 14, ry + 26);
          ctx.fillStyle = '#CBD5E1'; ctx.font = '500 12px -apple-system, "PingFang SC", sans-serif';
          const txt = simMode === 'risk' ? s.risk : s.fix;
          ctx.fillText(txt.slice(0, 23), rx + 14, ry + 48);
          if (txt.length > 23) ctx.fillText(txt.slice(23, 46), rx + 14, ry + 64);
        }
        ctx.restore();
      });

      setRaf(requestAnimationFrame(tick));
    }
    setRaf(requestAnimationFrame(tick));
  }

  function mountVisionCanvas(canvasEl, p3Data) {
    const im = new Image();
    im.onload = () => {
      const r = Math.min(1, 880 / im.width);
      canvasEl.width = Math.round(im.width * r);
      canvasEl.height = Math.round(im.height * r);
      const ctx = canvasEl.getContext('2d');
      ctx.drawImage(im, 0, 0, canvasEl.width, canvasEl.height);
      (p3Data.boxes || []).forEach(b => {
        const x = b.x * canvasEl.width, y = b.y * canvasEl.height, w = b.w * canvasEl.width, h = b.h * canvasEl.height;
        ctx.strokeStyle = b.col; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
        ctx.font = 'bold 13px -apple-system, "PingFang SC", sans-serif';
        const tw = Math.max(132, ctx.measureText(b.tag).width + 16);
        const lx = Math.max(0, Math.min(canvasEl.width - tw, x));
        const ty = Math.max(0, y - 26);
        ctx.fillStyle = b.col; ctx.fillRect(lx, ty, tw, 26);
        ctx.fillStyle = '#FFFFFF'; ctx.fillText(b.tag, lx + 8, ty + 18);
      });
    };
    im.src = url(p3Data.image);
  }

  function bindQuiz(root, quizData, onDone) {
    root.querySelectorAll('[data-qopt]').forEach(btn => {
      btn.addEventListener('click', () => {
        const picked = +btn.dataset.qopt;
        const ok = picked === quizData.ans;
        root.querySelectorAll('[data-qopt]').forEach((b, i) => {
          b.classList.remove('is-ok', 'is-err');
          if (i === picked) b.classList.add(ok ? 'is-ok' : 'is-err');
        });
        if (onDone) onDone(ok);
      });
    });
  }

  return { url, esc, initTheme, toggleTheme, mountProposalDock, mountVideoAndAR, mountVisionCanvas, bindQuiz };
})();
