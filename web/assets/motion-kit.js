/**
 * MotionKit —— 借鉴 Motion.dev 物理弹簧交互机制（Shared Layout / FLIP / Stagger / NumberRoll）
 * 零外部 CDN 风险，纯原生 GPU 加速 transform + opacity 60fps 运行
 */
window.MotionKit = {
  /**
   * 1. Shared Layout 共享弹簧指示器（仿 Motion layoutId）
   * 让导航条或分段 Tab 的背景滑块像实体弹簧一样滑向激活项
   */
  bindSharedIndicator(containerSelector, itemSelector, indicatorSelector) {
    const container = typeof containerSelector === 'string' ? document.querySelector(containerSelector) : containerSelector;
    if (!container) return;
    const indicator = container.querySelector(indicatorSelector);
    if (!indicator) return;

    const moveTo = (el, instant) => {
      if (!el) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      const left = eRect.left - cRect.left + container.scrollLeft;
      if (instant) {
        const prev = indicator.style.transition;
        indicator.style.transition = 'none';
        indicator.style.width = eRect.width + 'px';
        indicator.style.transform = `translateX(${left}px)`;
        indicator.style.opacity = '1';
        indicator.getBoundingClientRect();
        indicator.style.transition = prev;
      } else {
        indicator.style.width = eRect.width + 'px';
        indicator.style.transform = `translateX(${left}px)`;
        indicator.style.opacity = '1';
      }
    };

    const active = container.querySelector(itemSelector + '.active');
    if (active) {
      requestAnimationFrame(() => moveTo(active, true));
    }
    window.addEventListener('resize', () => {
      const cur = container.querySelector(itemSelector + '.active');
      if (cur) moveTo(cur, true);
    });

    return {
      update(targetEl) {
        moveTo(targetEl, false);
      }
    };
  },

  /**
   * 2. 画册级克制 Stagger 级联入场（仿 Motion staggerChildren）
   */
  revealStagger(selector = '.m-reveal', stepMs = 45) {
    const els = Array.from(document.querySelectorAll(selector));
    els.forEach((el, idx) => {
      el.style.transitionDelay = Math.min(idx * stepMs, 360) + 'ms';
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          el.classList.add('is-visible');
        });
      });
    });
  },

  /**
   * 3. 物理缓动数字滚动（仿 Motion useSpring Counter）
   */
  countUp(el, targetVal, suffix = '', duration = 680) {
    if (!el) return;
    const end = Number(targetVal);
    if (Number.isNaN(end)) {
      el.textContent = targetVal + suffix;
      return;
    }
    const startTime = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      // easeOutExpo
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const val = Math.round(eased * end);
      el.textContent = val.toLocaleString('zh-CN') + suffix;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },

  /**
   * 4. 轻量级 FLIP 布局过渡（仿 Motion animateLayout）
   */
  flip(elements, mutateFn) {
    const list = Array.from(elements || []);
    const first = list.map(el => el.getBoundingClientRect());
    mutateFn();
    list.forEach((el, i) => {
      const last = el.getBoundingClientRect();
      const dx = first[i].left - last.left;
      const dy = first[i].top - last.top;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        el.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)` },
            { transform: 'translate(0, 0)' }
          ],
          { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      }
    });
  }
};
