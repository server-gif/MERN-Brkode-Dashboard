// Bends what lies behind the glass along its edges, the way a thick pane does.
// Appearance only: gives each pane an SVG filter through the --dg-lens variable that
// dashboard-glass.css and sidebar-glass.css read. Only Chrome and Edge can use an SVG
// filter on a backdrop; other browsers keep the plain blur from the CSS.
(() => {
  if (!navigator.userAgentData?.brands.some((b) => b.brand === 'Chromium')) return;
  if (matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
  const PANES = 'header.sticky, #app > .bg-surface-app .shadow-elevated.bg-surface, #main .bg-surface.border, .p-dialog, .p-menu-overlay, .p-select-overlay, .p-multiselect-overlay, .p-popover, .p-autocomplete-overlay, .p-datepicker-panel';
  // Main buttons too. Inside a card or dialog there is nothing to bend, so scan() skips those.
  const PLAIN = ['text', 'outlined', 'link', 'secondary', 'danger', 'success', 'info', 'warn', 'help', 'contrast'].map((k) => `.p-button-${k}`).join();
  const BUTTONS = `#main .p-button:not(${PLAIN})`;
  const BEZEL = 26; // px of edge that bends
  const BEND = 62; // px, how strongly
  const MAX_AREA = 3e6; // a pane larger than this keeps the plain blur
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  const svg = make('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute;pointer-events:none' });
  const filters = new Map(); // "w,h,r" -> { id, node, users }
  const current = new Map(); // element -> key
  let next = 0;

  // Red and green say how far to look sideways and down; 128 means straight through.
  function map(w, h, r) {
    const c = document.createElement('canvas');
    const W = c.width = Math.ceil(w / 2), H = c.height = Math.ceil(h / 2);
    const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
    const bezel = Math.min(BEZEL, w / 3, h / 3);
    new Uint32Array(d.buffer).fill(0xff808080);
    const edge = Math.ceil(Math.max(bezel, r) / 2) + 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (i === edge && j > edge && j < H - edge && W > 2 * edge) i = W - edge; // the flat middle
      const x = (i + .5) * 2 - w / 2, y = (j + .5) * 2 - h / 2;
      const qx = Math.abs(x) - w / 2 + r, qy = Math.abs(y) - h / 2 + r;
      let nx = 0, ny = 0, dist;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); nx = qx / l; ny = qy / l; dist = r - l; }
      else if (qx > qy) { nx = 1; dist = r - qx; } else { ny = 1; dist = r - qy; }
      const t = 1 - Math.max(0, dist) / bezel;
      if (t <= 0) continue;
      const m = 127 * (1 - Math.sqrt(1 - t * t)), o = (j * W + i) * 4;
      d[o] = 128 - Math.sign(x) * nx * m;
      d[o + 1] = 128 - Math.sign(y) * ny * m;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  function take(key) {
    let f = filters.get(key);
    if (!f) {
      const [w, h, r] = key.split(',').map(Number), id = `dg-lens-${next++}`;
      const box = { x: 0, y: 0, width: w, height: h };
      const node = make('filter', { id, ...box, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
      node.append(
        make('feImage', { ...box, href: map(w, h, r), preserveAspectRatio: 'none', result: 'map' }),
        make('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: BEND, xChannelSelector: 'R', yChannelSelector: 'G' }),
      );
      svg.append(node);
      filters.set(key, f = { id, node, users: 0 });
    }
    f.users++;
    return f;
  }
  function drop(el) {
    const key = current.get(el), f = filters.get(key);
    current.delete(el);
    if (f && !--f.users) { f.node.remove(); filters.delete(key); }
  }

  function fit(el) {
    const w = el.offsetWidth, h = el.offsetHeight, r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const ok = w > 40 && h > 30 && w * h < MAX_AREA;
    const key = ok ? [w, h, Math.min(r, w / 2, h / 2)].join() : '';
    if (current.get(el) === key) return;
    const f = ok && take(key);
    drop(el);
    current.set(el, key);
    if (f) el.style.setProperty('--dg-lens', `url(#${f.id})`); else el.style.removeProperty('--dg-lens');
  }

  const late = new Map(); // wait until a resize settles before drawing a new map
  const sizes = new ResizeObserver((list) => {
    for (const { target } of list) {
      if (!current.has(target)) { fit(target); continue; }
      clearTimeout(late.get(target));
      late.set(target, setTimeout(() => { late.delete(target); if (target.isConnected) fit(target); }, 90));
    }
  });
  const seen = new Set();
  let queued = false;
  function scan() {
    queued = false;
    for (const el of seen) if (!el.isConnected) { sizes.unobserve(el); clearTimeout(late.get(el)); late.delete(el); seen.delete(el); drop(el); }
    for (const el of document.querySelectorAll(`${PANES}, ${BUTTONS}`)) {
      if (seen.has(el) || el.parentElement?.closest('.bg-surface.border, .p-dialog')) continue;
      seen.add(el);
      sizes.observe(el);
    }
  }
  document.body.append(svg);
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
