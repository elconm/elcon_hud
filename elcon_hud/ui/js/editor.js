// elcon_hud: moving the HUD's parts. Drag one, scroll on it to resize it, and it lines up
// with the screen's edges and middle and with the other parts.
'use strict';

(() => {
  const H = window.H;
  const { h, icon } = H;
  const bar = document.getElementById('editbar');
  const guides = document.getElementById('guides');
  const hud = document.getElementById('hud');

  let snap = true;
  let grid = false;
  let drag = null;
  let selected = null;
  let fromMenu = false;
  const SNAP_PX = 7;

  const u = () => innerHeight / 1080;

  function tag(k) {
    const box = H.els[k].box;
    const size = h('span', { class: 'sz' });
    const eye = h('button', { class: 'tb', title: 'Show or hide', onclick: (e) => { e.stopPropagation(); H.change(`elements.${k}.on`, !H.state.settings.elements[k].on); } });
    const back = h('button', { class: 'tb', title: 'Back to its place', onclick: (e) => { e.stopPropagation(); H.resetElement(k); } }, icon('restore'));
    const t = h('div', { class: 'tag' }, h('span', { class: 'nm' }, H.NAMES[k]), size, eye, back);
    box.append(t);
    return { t, size, eye };
  }
  let tags = {};
  function paintTags() {
    for (const [k, t] of Object.entries(tags)) {
      const p = H.state.settings.elements[k];
      t.size.textContent = `${Math.round(p.s * 100)}%`;
      t.eye.replaceChildren(icon(p.on ? 'eye' : 'eyeoff'));
      t.t.classList.toggle('isoff', !p.on);
      H.els[k].box.classList.toggle('sel', selected === k);
    }
  }

  function buildBar() {
    const snapBtn = h('button', { class: 'btn chip' }, icon('magnet'), 'Snap');
    const gridBtn = h('button', { class: 'btn chip' }, icon('grid'), 'Grid');
    const paint = () => {
      snapBtn.classList.toggle('on', snap);
      gridBtn.classList.toggle('on', grid);
      guides.classList.toggle('grid', grid);
    };
    snapBtn.onclick = () => { snap = !snap; paint(); };
    gridBtn.onclick = () => { grid = !grid; paint(); };
    bar.replaceChildren(h('div', { class: 'eb' },
      h('span', { class: 'ebt' }, icon('move'), h('b', null, 'Edit layout'), h('span', null, 'Drag to move · scroll to resize')),
      h('span', { class: 'sep' }),
      snapBtn, gridBtn,
      h('button', { class: 'btn ghost', onclick: () => H.resetLayout() }, icon('restore'), 'Reset layout'),
      h('button', { class: 'btn ac', onclick: () => stop(false) }, icon('check'), 'Done')));
    paint();
  }

  // direct: opened by /hud edit, so Done closes everything.
  function start(direct) {
    if (!H.state.settings) return;
    fromMenu = H.state.menu && direct !== true;
    H.state.editing = true;
    if (H.menu.closePicker) H.menu.closePicker();
    document.body.classList.add('editing');
    document.getElementById('menu').hidden = true;
    buildBar();
    bar.hidden = false;
    tags = {};
    for (const k of H.ELEMENTS) tags[k] = tag(k);
    H.render();
    paintTags();
  }

  // all: the menu is closing too.
  function stop(all) {
    if (!H.state.editing) return;
    H.state.editing = false;
    drag = null;
    selected = null;
    document.body.classList.remove('editing');
    bar.hidden = true;
    guides.textContent = '';
    guides.classList.remove('grid');
    for (const t of Object.values(tags)) t.t.remove();
    for (const k of H.ELEMENTS) H.els[k].box.classList.remove('sel', 'dragging', 'ghost');
    tags = {};
    H.flush();
    if (!all && fromMenu && H.state.menu) {
      document.getElementById('menu').hidden = false;
      H.menu.rebuild();
    } else if (!all) {
      H.menu.close(true);
    }
    H.render();
  }

  // ---------------------------------------------------------------- lining up

  function rectOf(k) { return H.els[k].box.getBoundingClientRect(); }

  function lines(except) {
    const m = 16 * u();
    const xs = [m, innerWidth / 2, innerWidth - m];
    const ys = [m, innerHeight / 2, innerHeight - m];
    for (const k of H.ELEMENTS) {
      if (k === except || H.els[k].box.classList.contains('off')) continue;
      const r = rectOf(k);
      if (!r.width) continue;
      xs.push(r.left, r.left + r.width / 2, r.right);
      ys.push(r.top, r.top + r.height / 2, r.bottom);
    }
    return { xs, ys };
  }

  function nearest(pos, size, targets) {
    let best = null;
    for (const [off] of [[0], [size / 2], [size]]) {
      for (const t of targets) {
        const d = Math.abs(pos + off - t);
        if (d <= SNAP_PX && (!best || d < best.d)) best = { d, pos: t - off, line: t };
      }
    }
    return best;
  }

  function showGuides(gx, gy) {
    guides.textContent = '';
    if (gx !== null) guides.append(h('i', { class: 'gx', style: { left: `${gx}px` } }));
    if (gy !== null) guides.append(h('i', { class: 'gy', style: { top: `${gy}px` } }));
  }

  // ---------------------------------------------------------------- dragging

  function onDown(e) {
    if (!H.state.editing || e.button !== 0) return;
    const box = e.target.closest('.el');
    if (!box || e.target.closest('.tag button')) return;
    const k = box.dataset.el;
    if (H.locked(`elements.${k}`)) return;
    const r = box.getBoundingClientRect();
    selected = k;
    // While held it hangs from its top left corner, so it follows the pointer exactly.
    const b = box.style;
    b.left = `${r.left}px`;
    b.top = `${r.top}px`;
    b.right = b.bottom = '';
    b.translate = '0 0';
    b.setProperty('--ox', 'left');
    b.setProperty('--oy', 'top');
    drag = { k, box, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, t: lines(k) };
    box.classList.add('dragging');
    box.setPointerCapture(e.pointerId);
    paintTags();
    e.preventDefault();
  }

  function onMove(e) {
    if (!drag) return;
    let x = e.clientX - drag.dx;
    let y = e.clientY - drag.dy;
    let gx = null;
    let gy = null;
    if (snap) {
      const sx = nearest(x, drag.w, drag.t.xs);
      const sy = nearest(y, drag.h, drag.t.ys);
      if (sx) { x = sx.pos; gx = sx.line; }
      if (sy) { y = sy.pos; gy = sy.line; }
    }
    if (grid) {
      const g = 8 * u();
      if (gx === null) x = Math.round(x / g) * g;
      if (gy === null) y = Math.round(y / g) * g;
    }
    x = H.clamp(x, -drag.w * 0.5, innerWidth - drag.w * 0.5);
    y = H.clamp(y, -drag.h * 0.5, innerHeight - drag.h * 0.5);
    drag.box.style.left = `${x}px`;
    drag.box.style.top = `${y}px`;
    showGuides(gx, gy);
  }

  // Let go: it hangs from the side of the screen it is nearest, so another screen size or a
  // bigger HUD keeps it where it was put.
  function anchorOf(r) {
    const vw = innerWidth;
    const vh = innerHeight;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const ax = cx < vw / 3 ? 'l' : cx > (vw * 2) / 3 ? 'r' : 'c';
    const ay = cy < vh / 3 ? 't' : cy > (vh * 2) / 3 ? 'b' : 'c';
    const x = ax === 'l' ? r.left / vw : ax === 'r' ? (vw - r.right) / vw : cx / vw;
    const y = ay === 't' ? r.top / vh : ay === 'b' ? (vh - r.bottom) / vh : cy / vh;
    const round = (n) => Math.round(n * 10000) / 10000;
    return { ax, ay, x: round(x), y: round(y) };
  }

  function onUp() {
    if (!drag) return;
    const { k, box } = drag;
    drag = null;
    box.classList.remove('dragging');
    guides.textContent = '';
    const p = { ...H.state.settings.elements[k], ...anchorOf(box.getBoundingClientRect()) };
    H.change(`elements.${k}`, p);
    paintTags();
  }

  function onWheel(e) {
    if (!H.state.editing) return;
    const box = e.target.closest('.el');
    if (!box) return;
    const k = box.dataset.el;
    if (H.locked(`elements.${k}`)) return;
    e.preventDefault();
    const p = H.state.settings.elements[k];
    const s = H.clamp(Math.round((p.s + (e.deltaY < 0 ? 0.05 : -0.05)) * 100) / 100, 0.5, 2);
    if (s !== p.s) H.change(`elements.${k}.s`, s);
    selected = k;
    paintTags();
  }

  // Arrow keys move the part last touched: one pixel, ten with shift.
  function nudge(key, big) {
    if (!H.state.editing || !selected || H.locked(`elements.${selected}`)) return false;
    const step = big ? 10 : 1;
    const d = { left: [-step, 0], right: [step, 0], up: [0, -step], down: [0, step] }[key];
    if (!d) return false;
    const box = H.els[selected].box;
    const r = box.getBoundingClientRect();
    const moved = { left: r.left + d[0], right: r.right + d[0], top: r.top + d[1], bottom: r.bottom + d[1], width: r.width, height: r.height };
    H.change(`elements.${selected}`, { ...H.state.settings.elements[selected], ...anchorOf(moved) });
    return true;
  }

  hud.addEventListener('pointerdown', onDown);
  hud.addEventListener('pointermove', onMove);
  hud.addEventListener('pointerup', onUp);
  hud.addEventListener('pointercancel', onUp);
  hud.addEventListener('wheel', onWheel, { passive: false });

  H.listen('settings', () => { if (H.state.editing) paintTags(); });

  H.editor = { start, stop, nudge };
})();
