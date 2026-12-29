// Glass buttons lean towards the mouse and spring back when it leaves.
// Only sets CSS variables used by sidebar-glass.css and dashboard-glass.css; clicks and links are not touched.
(() => {
  const PLAIN = ['text', 'outlined', 'link', 'secondary', 'danger', 'success', 'info', 'warn', 'help', 'contrast'].map((k) => `.p-button-${k}`).join();
  const BUTTONS = `#sidebar nav a, #sidebar .p-button, :is(#main, .p-dialog, .p-drawer) .p-button:not(:disabled, ${PLAIN})`;
  const PULL = 0.1; // share of the distance from the button's middle to the mouse
  const MAX = 5; // px sideways, so a wide button stays inside the glass
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let el = null, box = null;

  function release() {
    if (!el) return;
    el.classList.remove('glass-pull');
    for (const p of ['--pull-x', '--pull-y', '--pull-sx', '--pull-sy']) el.style.removeProperty(p);
    el = null;
  }

  document.addEventListener('pointermove', (e) => {
    const over = e.pointerType === 'touch' || calm.matches ? null : e.target.closest?.(BUTTONS);
    if (over !== el) {
      release();
      if (!over) return;
      el = over;
      // The resting middle: take off whatever a spring-back still in progress adds.
      const r = el.getBoundingClientRect(), [x = 0, y = 0] = getComputedStyle(el).translate.split(' ').map((v) => parseFloat(v) || 0);
      box = { x: r.left + r.width / 2 - x, y: r.top + r.height / 2 - y, w: el.offsetWidth, h: el.offsetHeight };
      el.classList.add('glass-pull');
    }
    if (!el) return;
    const x = Math.max(-MAX, Math.min(MAX, (e.clientX - box.x) * Math.min(PULL, (2 * MAX) / box.w)));
    const y = (e.clientY - box.y) * PULL;
    el.style.setProperty('--pull-x', `${x}px`);
    el.style.setProperty('--pull-y', `${y}px`);
    el.style.setProperty('--pull-sx', 1 + Math.abs(x) / box.w);
    el.style.setProperty('--pull-sy', 1 + Math.abs(y) / box.h);
  }, { passive: true });
  document.addEventListener('pointerleave', release);
  document.addEventListener('scroll', release, { passive: true, capture: true });
})();

// On / off switches turn into a glass drop while they are pressed and moving, then settle back.
// Only sets a data-drop attribute that dashboard-glass.css reads; the switch itself works as before.
(() => {
  const SETTLE = 380; // ms the drop stays after the switch is let go
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const timers = new WeakMap();
  const find = (e) => e.target.closest?.('.p-toggleswitch:not(.p-disabled)');
  const swell = (el) => { if (!el || calm.matches) return; clearTimeout(timers.get(el)); el.setAttribute('data-drop', ''); };
  const settle = (el) => { if (!el) return; clearTimeout(timers.get(el)); timers.set(el, setTimeout(() => el.removeAttribute('data-drop'), SETTLE)); };
  let held = null;
  const letGo = () => { settle(held); held = null; };
  document.addEventListener('pointerdown', (e) => { if (e.button === 0 && (held = find(e))) swell(held); }, { passive: true });
  document.addEventListener('pointerup', letGo);
  document.addEventListener('pointercancel', letGo);
  document.addEventListener('change', (e) => { const el = find(e); swell(el); settle(el); }); // keyboard too
})();

// Sliding pills: the sidebar menu and the period / theme pickers. Tells the CSS where the chosen
// item is, so one pill can slide there as a glass drop. Reads the choice after it is made; it
// never makes or changes one.
(() => {
  const FLIGHT = 400; // ms the pill stays a drop
  const PICKER = '#main .p-selectbutton', MENU = '#sidebar nav';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const bars = new Map(); // bar -> { menu, chosen, spot, timer, stop }

  // Where the pill belongs, as [item, x, y, w, h] inside the bar.
  function target(bar, menu) {
    if (menu) { // offsets ignore the lean towards the mouse
      const a = bar.querySelector('a[aria-current="page"]');
      return a && [a, a.offsetLeft, a.offsetTop, a.offsetWidth, a.offsetHeight];
    }
    const box = bar.querySelector('.p-togglebutton-checked .p-togglebutton-content');
    if (!box) return null;
    const from = bar.getBoundingClientRect(), to = box.getBoundingClientRect();
    return [box.closest('.p-togglebutton'), to.left - from.left, to.top - from.top, to.width, to.height];
  }

  function place(bar, state) {
    const t = target(bar, state.menu);
    if (!t) { bar.removeAttribute('data-seg'); bar.removeAttribute('data-drop'); state.chosen = null; state.spot = ''; return; }
    const [chosen, ...spot] = t;
    if (!spot[2] || (state.chosen === chosen && state.spot === spot.join())) return;
    const moved = state.chosen && state.chosen !== chosen;
    // First placing and resizes jump into position; only a new choice is animated.
    if (!moved) bar.setAttribute('data-still', '');
    else if (!calm.matches) {
      clearTimeout(state.timer);
      bar.setAttribute('data-drop', '');
      state.timer = setTimeout(() => bar.removeAttribute('data-drop'), FLIGHT);
    }
    state.chosen = chosen;
    state.spot = spot.join();
    ['x', 'y', 'w', 'h'].forEach((k, i) => bar.style.setProperty(`--seg-${k}`, `${spot[i]}px`));
    bar.setAttribute('data-seg', '');
    if (!moved) { bar.offsetWidth; bar.removeAttribute('data-still'); }
  }

  function watch(bar) {
    const state = { menu: bar.matches(MENU), chosen: null, spot: '', timer: 0 };
    const update = () => place(bar, state);
    const choice = new MutationObserver(update);
    choice.observe(bar, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-current'] });
    const size = new ResizeObserver(update);
    size.observe(bar);
    state.stop = () => { choice.disconnect(); size.disconnect(); clearTimeout(state.timer); };
    bars.set(bar, state);
  }

  let queued = false;
  function scan() {
    queued = false;
    for (const [bar, state] of bars) if (!bar.isConnected) { state.stop(); bars.delete(bar); }
    for (const bar of document.querySelectorAll(`${PICKER}, ${MENU}`)) if (!bars.has(bar)) watch(bar);
  }
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
