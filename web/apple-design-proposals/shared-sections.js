/* ==========================================================================
   五大模块 4 语义板块内容装配器（严格去噪、高信噪比、模块分类清晰）
   1. summary  -> 核心研判结论 + 4 项硬指标 KPI
   2. media    -> 1080P 影片/互动AR（p1）/ 缺陷照（p2）/ 抓拍框选画布（p3）/ 施工图纸（p4）/ CAD+交底双图（p5）
   3. details  -> 危险源与硬措施（p1）/ 成因与预防（p2）/ 逐人5列表（p3）/ 现行与废止对照（p4）/ 四列审查清单（p5）
   4. action   -> 随堂测验与台账（p1）/ 班前必查勾选（p2）/ 三态整改闭环台账（p3）/ 导出与核验（p4/p5）
   ========================================================================== */
window.AppleSections = (() => {
  const { url, esc, mountVideoAndAR, mountVisionCanvas, bindQuiz } = window.AppleProposalKit;

  function sectionLabels(modKey) {
    const map = {
      p1: { s1: '研判结论与核心红线', s2: '教学影片与互动 AR 演练', s3: '规范依据与防控措施', s4: '随堂测验与留痕台账' },
      p2: { s1: '通病定性与卡控指标', s2: '现场缺陷实拍对照', s3: '成因剖析与班前预防', s4: '班前必查勾选留痕' },
      p3: { s1: '违规判定与预警摘要', s2: '抓拍实景框选复核', s3: '逐人三项穿戴明细表', s4: '告警闭环处置台账' },
      p4: { s1: '双轨核对核心结论', s2: 'G4011 施设图纸原件', s3: '现行规范与废止隔离', s4: '核对文档导出与溯源' },
      p5: { s1: '合规审查总评与统计', s2: 'CAD 图纸与交底效果图', s3: '标准四列审查问题清单', s4: '总工签审与报告导出' }
    };
    return map[modKey] || map.p1;
  }

  function kpiGridHtml(d) {
    return `
      <div class="ap-kpi-row">
        ${d.kpis.map(k => `
          <div class="ap-kpi-item tone-${k.tone}">
            <span class="ap-kpi-lbl">${esc(k.label)}</span>
            <strong class="ap-kpi-val">${esc(k.value)}</strong>
          </div>
        `).join('')}
      </div>
    `;
  }

  function buildBlocks(modKey) {
    const d = window.MODULE_DATA[modKey] || window.MODULE_DATA.p1;
    const labels = sectionLabels(modKey);
    const cleanups = [];

    // -------- Block 1: 核心研判结论 --------
    const s1Html = `
      <div style="display:grid;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <h2 class="ap-h2" style="margin:0;">${esc(d.title)}</h2>
          <span class="ap-badge ${d.verdictBadge.tone}">${esc(d.verdictBadge.text)}</span>
        </div>
        <p class="ap-summary-text">${esc(d.summary)}</p>
        ${kpiGridHtml(d)}
      </div>
    `;

    // -------- Block 2: 多模态实证（视频/AR/视觉画布/图纸） --------
    let s2Html = '';
    if (modKey === 'p1') {
      s2Html = `<div data-mount-p1-media></div>`;
    } else if (modKey === 'p2') {
      s2Html = `
        <div style="display:grid;gap:8px;">
          <div style="border-radius:12px;overflow:hidden;border:0.5px solid var(--hairline);background:#070D1A;">
            <img src="${url(d.image)}" alt="质量缺陷实拍" style="width:100%;max-height:300px;object-fit:cover;display:block;" />
          </div>
          <div style="font-size:12px;color:var(--text-muted);">典型案例对照：腹板波纹管密集区漏振引发的局部蜂窝麻面</div>
        </div>
      `;
    } else if (modKey === 'p3') {
      s2Html = `
        <div style="display:grid;gap:9px;">
          <div style="border-radius:12px;overflow:hidden;border:0.5px solid var(--hairline);background:#070D1A;">
            <canvas data-mount-p3-cv style="width:100%;display:block;"></canvas>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--text-muted);">
            <span>抓拍点位：CAM-DT-09 · 丹徒枢纽主线高架 25m 盘扣支架临边走道</span>
            <span class="ap-badge err">人员 #1 未系安全带 (0.82)</span>
          </div>
        </div>
      `;
    } else if (modKey === 'p4') {
      s2Html = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;">
          ${d.drawings.map(dr => `
            <div style="border-radius:12px;overflow:hidden;border:0.5px solid var(--hairline);background:var(--bg-soft);">
              <div style="height:170px;background:#FFFFFF;display:flex;align-items:center;justify-content:center;overflow:hidden;">
                <img src="${url(dr.img)}" alt="${esc(dr.title)}" style="width:100%;height:100%;object-fit:contain;" />
              </div>
              <div style="padding:9px 11px;">
                <div style="font-size:11px;color:var(--jsti-gold);font-weight:700;">${esc(dr.vol)} · ${esc(dr.code)}</div>
                <div style="font-size:13px;font-weight:700;color:var(--text-main);margin-top:2px;">${esc(dr.title)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      s2Html = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;">
          <div style="border-radius:12px;overflow:hidden;border:0.5px solid var(--hairline);background:var(--bg-soft);">
            <div style="height:185px;background:#FFFFFF;overflow:hidden;"><img src="${url(d.cadImg)}" alt="G4011 CAD 施工图" style="width:100%;height:100%;object-fit:contain;" /></div>
            <div style="padding:8px 11px;font-size:12.5px;font-weight:700;color:var(--jsti-blue);">核查对照 · G4011 E 匝道现浇箱梁 CAD 图</div>
          </div>
          <div style="border-radius:12px;overflow:hidden;border:0.5px solid var(--hairline);background:var(--bg-soft);">
            <div style="height:185px;background:#070D1A;overflow:hidden;"><img src="${url(d.briefImg)}" alt="交底效果图" style="width:100%;height:100%;object-fit:cover;" /></div>
            <div style="padding:8px 11px;font-size:12.5px;font-weight:700;color:var(--jsti-gold);">配套交底 · 26m 盘扣支架临边防护效果图</div>
          </div>
        </div>
      `;
    }

    // -------- Block 3: 结构化规范 / 明细清单 --------
    let s3Html = '';
    if (modKey === 'p1') {
      s3Html = `
        <div style="display:grid;gap:12px;">
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${d.hazards.map(h => `<span class="ap-badge err">⚠ ${esc(h)}</span>`).join('')}
          </div>
          <div style="display:grid;gap:8px;">
            ${d.controls.map(c => `
              <div class="ap-rule-row">
                <span class="ap-rule-no">${c.no}</span>
                <div style="flex:1;">
                  <div style="font-size:13.5px;color:var(--text-main);line-height:1.55;">${esc(c.text)}</div>
                  <div style="font-size:11.5px;color:var(--jsti-blue);font-weight:600;margin-top:2px;">依据：${esc(c.ref)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (modKey === 'p2') {
      s3Html = `
        <div style="display:grid;gap:12px;">
          <div style="display:grid;gap:6px;">
            <div style="font-size:12px;font-weight:700;color:var(--err);">核心成因</div>
            ${d.causes.map(c => `<div style="font-size:13px;color:var(--text-body);padding-left:10px;border-left:2px solid var(--err);">${esc(c)}</div>`).join('')}
          </div>
          <div style="display:grid;gap:8px;">
            <div style="font-size:12px;font-weight:700;color:var(--ok);">班前直用预防措施</div>
            ${d.preventions.map(p => `
              <div class="ap-rule-row">
                <span class="ap-rule-no">${p.no}</span>
                <div style="flex:1;">
                  <div style="font-size:13.5px;color:var(--text-main);">${esc(p.text)}</div>
                  <div style="font-size:11.5px;color:var(--jsti-blue);font-weight:600;margin-top:2px;">依据：${esc(p.ref)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (modKey === 'p3') {
      s3Html = `
        <div class="ap-table-wrap">
          <table class="ap-table">
            <thead><tr><th>目标编号</th><th>安全帽</th><th>反光背心</th><th>高处安全带</th><th>综合判定</th></tr></thead>
            <tbody>
              ${d.rows.map(r => `
                <tr>
                  <td><strong>${esc(r.id)}</strong></td>
                  <td><span class="ap-badge ok">${esc(r.helmet)}</span></td>
                  <td><span class="ap-badge ok">${esc(r.vest)}</span></td>
                  <td><span class="ap-badge err">${esc(r.harness)}</span></td>
                  <td><strong style="color:var(--err);">${esc(r.verdict)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (modKey === 'p4') {
      s3Html = `
        <div style="display:grid;gap:9px;">
          ${d.standards.map(s => `
            <div class="ap-rule-row" style="${s.ok ? '' : 'border-left:3px solid var(--err);'}">
              <div style="flex:1;display:grid;gap:4px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:13.5px;color:var(--text-main);">${esc(s.code)} · ${esc(s.page)}</strong>
                  <span class="ap-badge ${s.ok ? 'ok' : 'err'}">${esc(s.status)}</span>
                </div>
                <div style="font-size:13px;color:var(--text-body);">${esc(s.snippet)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      s3Html = `
        <div class="ap-table-wrap">
          <table class="ap-table">
            <thead><tr><th>问题类别</th><th>所在位置 / 章节</th><th>依据条款</th><th>修改建议</th></tr></thead>
            <tbody>
              ${d.findings.map(f => `
                <tr>
                  <td><span class="ap-badge ${f.sev}">${esc(f.cat)}</span></td>
                  <td><strong>${esc(f.loc)}</strong></td>
                  <td>${esc(f.clause)}</td>
                  <td>${esc(f.fix)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    // -------- Block 4: 现场交互动作与台账闭环 --------
    let s4Html = '';
    if (modKey === 'p1') {
      s4Html = `
        <div style="display:grid;gap:12px;" data-mount-quiz>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:13.5px;color:var(--text-main);">${esc(d.quiz.q)}</strong>
            <span class="ap-badge pri" data-qbadge>点击选项随堂测验</span>
          </div>
          <div style="display:grid;gap:6px;">
            ${d.quiz.options.map((o, i) => `<button type="button" class="ap-quiz-opt" data-qopt="${i}">${esc(o)}</button>`).join('')}
          </div>
          <div class="ap-table-wrap">
            <table class="ap-table">
              <thead><tr><th>作业人员</th><th>班组</th><th>成绩</th><th>状态</th><th>时间</th></tr></thead>
              <tbody data-qrec>
                ${d.records.map(r => `
                  <tr>
                    <td><strong>${esc(r.worker)}</strong></td>
                    <td>${esc(r.team)}</td>
                    <td>${esc(r.score)}</td>
                    <td><span class="ap-badge ${r.ok ? 'ok' : 'err'}">${esc(r.status)}</span></td>
                    <td style="font-family:ui-monospace,monospace;font-size:12px;">${esc(r.time)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (modKey === 'p2') {
      s4Html = `
        <div style="display:grid;gap:9px;" data-mount-chk>
          ${d.checklist.map(item => `
            <label style="display:flex;align-items:flex-start;gap:9px;padding:8px 11px;border-radius:10px;background:var(--bg-soft);border:0.5px solid var(--hairline-soft);cursor:pointer;font-size:13px;">
              <input type="checkbox" style="margin-top:3px;accent-color:var(--jsti-blue);" />
              <span>${esc(item)}</span>
            </label>
          `).join('')}
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span data-chk-st style="font-size:12px;color:var(--text-muted);">勾选班前实查项后提交留痕</span>
            <button type="button" class="ap-btn primary" data-chk-save>提交班前检查留痕</button>
          </div>
        </div>
      `;
    } else if (modKey === 'p3') {
      s4Html = `
        <div class="ap-table-wrap" data-mount-alerts>
          <table class="ap-table">
            <thead><tr><th>预警单号</th><th>抓拍点位</th><th>违规事项</th><th>闭环状态</th><th>处置</th></tr></thead>
            <tbody>
              ${d.alerts.map((a, i) => `
                <tr>
                  <td style="font-family:ui-monospace,monospace;font-weight:700;">${esc(a.code)}</td>
                  <td>${esc(a.site)}</td>
                  <td>${esc(a.rule)}</td>
                  <td data-alst="${i}"><span class="ap-badge ${a.status === 'verified' ? 'ok' : a.status === 'fixed' ? 'pri' : 'err'}">${a.status === 'verified' ? '复核通过' : a.status === 'fixed' ? '已整改·待复核' : '待整改'}</span></td>
                  <td data-alact="${i}">
                    ${a.status === 'pending'
                      ? `<button type="button" class="ap-btn primary" style="padding:4px 9px;font-size:11.5px;" data-albtn="${i}" data-next="fixed">派单整改</button>`
                      : (a.status === 'fixed' ? `<button type="button" class="ap-btn" style="padding:4px 9px;font-size:11.5px;" data-albtn="${i}" data-next="verified">复核通过</button>` : '<span style="font-size:12px;color:var(--ok);font-weight:700;">已闭环 ✓</span>')
                    }
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else {
      s4Html = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:6px 2px;">
          <div style="font-size:13px;color:var(--text-body);">已完成 G4011 全量现行规范与施工图双轨交叉核验，可直接导出正式 Markdown 核查文档或提交总工签认。</div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="ap-btn" data-demo-act="已复制正式核查文本 ✓">复制核查正文</button>
            <button type="button" class="ap-btn primary" data-demo-act="已生成正式交付报告 ✓">导出交付文档 ↓</button>
          </div>
        </div>
      `;
    }

    function hydrate(root) {
      const m1 = root.querySelector('[data-mount-p1-media]');
      if (m1 && modKey === 'p1') cleanups.push(mountVideoAndAR(m1, d));

      const cv = root.querySelector('[data-mount-p3-cv]');
      if (cv && modKey === 'p3') mountVisionCanvas(cv, d);

      const qBox = root.querySelector('[data-mount-quiz]');
      if (qBox && modKey === 'p1') {
        bindQuiz(qBox, d.quiz, (ok) => {
          const qb = qBox.querySelector('[data-qbadge]');
          if (qb) {
            qb.className = `ap-badge ${ok ? 'ok' : 'err'}`;
            qb.textContent = ok ? '100 分 · 合格留痕 ✓' : '0 分 · 拦下补考';
          }
        });
      }

      const chkBox = root.querySelector('[data-mount-chk]');
      if (chkBox) {
        const btn = chkBox.querySelector('[data-chk-save]');
        if (btn) btn.addEventListener('click', () => {
          const n = chkBox.querySelectorAll('input:checked').length;
          chkBox.querySelector('[data-chk-st]').textContent = `已留痕 ${n}/${d.checklist.length} 项（已同步班前台账 ✓）`;
        });
      }

      const alBox = root.querySelector('[data-mount-alerts]');
      if (alBox) {
        const bindAl = () => {
          alBox.querySelectorAll('[data-albtn]').forEach(btn => {
            btn.addEventListener('click', () => {
              const idx = btn.dataset.albtn;
              const next = btn.dataset.next;
              const stCell = alBox.querySelector(`[data-alst="${idx}"]`);
              const actCell = alBox.querySelector(`[data-alact="${idx}"]`);
              if (next === 'fixed') {
                stCell.innerHTML = '<span class="ap-badge pri">已整改·待复核</span>';
                actCell.innerHTML = `<button type="button" class="ap-btn" style="padding:4px 9px;font-size:11.5px;" data-albtn="${idx}" data-next="verified">复核通过</button>`;
                bindAl();
              } else {
                stCell.innerHTML = '<span class="ap-badge ok">复核通过</span>';
                actCell.innerHTML = '<span style="font-size:12px;color:var(--ok);font-weight:700;">已闭环 ✓</span>';
              }
            });
          });
        };
        bindAl();
      }

      root.querySelectorAll('[data-demo-act]').forEach(btn => {
        btn.addEventListener('click', () => {
          const old = btn.textContent;
          btn.textContent = btn.dataset.demoAct;
          setTimeout(() => { btn.textContent = old; }, 1600);
        });
      });
    }

    function destroy() {
      while (cleanups.length) { try { cleanups.pop()(); } catch (_) {} }
    }

    return {
      data: d,
      labels,
      sections: [
        { id: 'summary', num: '01', label: labels.s1, html: s1Html },
        { id: 'media', num: '02', label: labels.s2, html: s2Html },
        { id: 'details', num: '03', label: labels.s3, html: s3Html },
        { id: 'action', num: '04', label: labels.s4, html: s4Html }
      ],
      hydrate,
      destroy
    };
  }

  return { buildBlocks, sectionLabels };
})();
