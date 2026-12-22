// elcon_hud: the /hud menu. Every change shows on the HUD behind it at once and is kept
// by itself a moment later.
'use strict';

(() => {
  const H = window.H;
  const { h, icon } = H;
  const menu = document.getElementById('menu');
  const pop = document.getElementById('pop');

  const TABS = [
    { id: 'general', label: 'General', icon: 'adjust' },
    { id: 'health', label: 'Health & armour', icon: 'heart' },
    { id: 'status', label: 'Status icons', icon: 'bolt' },
    { id: 'job', label: 'Job & gang', icon: 'briefcase' },
    { id: 'money', label: 'Money', icon: 'wallet' },
    { id: 'location', label: 'Location', icon: 'pin' },
    { id: 'vehicle', label: 'Vehicle', icon: 'gauge' },
    { id: 'layout', label: 'Layout', icon: 'layout' },
  ];
  const STATUS_NAMES = { health: 'Health', armor: 'Armour', hunger: 'Hunger', thirst: 'Thirst', stamina: 'Stamina', stress: 'Stress', voice: 'Voice' };
  const PRESETS = ['#ff2d55', '#ff5d5d', '#ff8a3d', '#ffa62b', '#ffd84a', '#45e08a', '#25d0ee', '#3d8bff', '#8b7bff', '#e45bd8', '#ffffff', '#9aa0ae'];

  let tab = 'general';
  let binds = [];
  let pane = null;
  let nav = null;
  let panel = null;
  let offset = { x: 0, y: 0 };

  const val = (path) => H.get(H.state.settings, path);
  const words = () => H.state.config.text || {};
  const pct = (v) => `${Math.round(v * 100)}%`;

  // ---------------------------------------------------------------- controls

  function lockBadge(path) {
    return path && H.locked(path) ? h('span', { class: 'lockb', title: words().locked || 'The server sets this one.' }, icon('lock')) : null;
  }
  function row(label, hint, control, path) {
    return h('div', { class: `row${path && H.locked(path) ? ' locked' : ''}` },
      h('div', { class: 'lab' }, h('span', { class: 't' }, label), hint ? h('span', { class: 'hint' }, hint) : null),
      h('div', { class: 'ctl' }, lockBadge(path), control));
  }
  function section(title, ...children) {
    return h('section', { class: 'sec' }, title ? h('h3', null, title) : null, ...children);
  }
  function toggleBtn(path) {
    const btn = h('button', { class: 'tg', role: 'switch', disabled: H.locked(path), onclick: () => H.change(path, !val(path)) }, h('i'));
    binds.push(() => btn.setAttribute('aria-checked', String(Boolean(val(path)))));
    return btn;
  }
  function toggle(path, label, hint) {
    return row(label, hint, toggleBtn(path), path);
  }
  function seg(path, label, options, hint) {
    const wrap = h('div', { class: 'seg' });
    const btns = options.map(([v, l]) => {
      const b = h('button', { disabled: H.locked(path), onclick: () => H.change(path, v) }, l);
      b.dataset.v = String(v);
      wrap.append(b);
      return b;
    });
    binds.push(() => btns.forEach((b) => b.classList.toggle('on', b.dataset.v === String(val(path)))));
    return row(label, hint, wrap, path);
  }
  function slider(path, label, min, max, step, fmt, hint) {
    const input = h('input', { type: 'range', min, max, step, disabled: H.locked(path) });
    const out = h('span', { class: 'out' });
    input.addEventListener('input', () => H.change(path, Number(input.value)));
    binds.push(() => {
      const v = val(path);
      if (document.activeElement !== input) input.value = String(v);
      out.textContent = fmt(v);
      input.style.setProperty('--p', `${((v - min) / (max - min)) * 100}%`);
    });
    return row(label, hint, h('div', { class: 'sld' }, input, out), path);
  }
  function swatch(path) {
    const sw = h('button', { class: 'sw', disabled: H.locked(path), title: 'Pick a colour' });
    sw.addEventListener('click', (e) => { e.stopPropagation(); picker(path, sw); });
    binds.push(() => sw.style.setProperty('--c', val(path)));
    return sw;
  }
  function color(path, label) {
    return row(label, null, swatch(path), path);
  }
  function cards(path, options, cls) {
    const wrap = h('div', { class: `cards ${cls || ''}` });
    const list = options.map((o) => {
      const card = h('button', { class: 'card', disabled: H.locked(path), onclick: () => H.change(path, o.v) },
        h('div', { class: 'pv' }, o.preview()), h('span', { class: 'cl' }, o.label), o.sub ? h('span', { class: 'cs' }, o.sub) : null);
      card.dataset.v = o.v;
      wrap.append(card);
      return card;
    });
    binds.push(() => list.forEach((c) => c.classList.toggle('on', c.dataset.v === String(val(path)))));
    return h('div', null, lockBadge(path), wrap);
  }

  // ---------------------------------------------------------------- the colour picker

  let pickerClose = null;
  function picker(path, anchor) {
    if (pickerClose) pickerClose();
    let [hu, sa, va] = H.rgbToHsv(...H.hexToRgb(val(path)));
    const knobSv = h('i', { class: 'knob' });
    const sv = h('div', { class: 'sv' }, h('div', { class: 'sv-w' }), h('div', { class: 'sv-b' }), knobSv);
    const knobHue = h('i', { class: 'knob' });
    const hue = h('div', { class: 'hue' }, knobHue);
    const hex = h('span', { class: 'hex' });
    const chip = h('span', { class: 'pchip' });
    const presets = h('div', { class: 'presets' }, PRESETS.map((c) => {
      const b = h('button', { class: 'sw sm', title: c, onclick: () => setHex(c) });
      b.style.setProperty('--c', c);
      return b;
    }));
    const def = h('button', { class: 'btn ghost sm', onclick: () => setHex(H.get(H.state.defaults, path)) }, icon('restore'), 'Default');
    const box = h('div', { class: 'picker' }, sv, hue, h('div', { class: 'prow' }, chip, hex, h('span', { class: 'sp' }), def), presets);
    pop.replaceChildren(box);
    pop.hidden = false;

    function paint() {
      const [r, g, b] = H.hsvToRgb(hu, sa, va);
      const c = H.rgbToHex(r, g, b);
      sv.style.setProperty('--hue', `hsl(${hu} 100% 50%)`);
      knobSv.style.left = `${sa * 100}%`;
      knobSv.style.top = `${(1 - va) * 100}%`;
      knobHue.style.left = `${(hu / 360) * 100}%`;
      hex.textContent = c.toUpperCase();
      chip.style.setProperty('--c', c);
      return c;
    }
    function apply() { H.change(path, paint()); }
    function setHex(c) {
      if (!H.isColor(c)) return;
      [hu, sa, va] = H.rgbToHsv(...H.hexToRgb(c));
      apply();
    }
    function drag(el, fn) {
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        const move = (ev) => {
          const r = el.getBoundingClientRect();
          fn(H.clamp((ev.clientX - r.left) / r.width, 0, 1), H.clamp((ev.clientY - r.top) / r.height, 0, 1));
          apply();
        };
        move(e);
        el.onpointermove = move;
        el.onpointerup = () => { el.onpointermove = null; el.onpointerup = null; };
      });
    }
    drag(sv, (x, y) => { sa = x; va = 1 - y; });
    drag(hue, (x) => { hu = Math.min(359.9, x * 360); });
    paint();

    // Beside the swatch, kept on screen.
    const a = anchor.getBoundingClientRect();
    const w = box.offsetWidth;
    const hh = box.offsetHeight;
    let left = a.right + 12;
    if (left + w > innerWidth - 8) left = a.left - w - 12;
    const top = H.clamp(a.top + a.height / 2 - hh / 2, 8, innerHeight - hh - 8);
    pop.style.left = `${Math.max(8, left)}px`;
    pop.style.top = `${top}px`;

    const outside = (e) => { if (!pop.contains(e.target)) close(); };
    function close() {
      pop.hidden = true;
      pop.replaceChildren();
      document.removeEventListener('pointerdown', outside, true);
      pickerClose = null;
    }
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    pickerClose = close;
  }

  // ---------------------------------------------------------------- previews

  const SAMPLE3 = [['health', 86], ['armor', 54], ['hunger', 30]];
  function colors() { return val('status.colors'); }

  function nativePreview() {
    return h('div', { class: 'nat' },
      h('div', { class: 'nb' }, h('span', { class: 'nd', style: { '--c': '#5ee38f' } }), h('span', { class: 'nl', style: { '--c': '#5ee38f', '--w': '82%' } })),
      h('div', { class: 'nb' }, h('span', { class: 'nd', style: { '--c': '#f0c24a' } }), h('span', { class: 'nl', style: { '--c': '#f0c24a', '--w': '64%' } })),
      h('div', { class: 'nb' }, h('span', { class: 'nd', style: { '--c': '#6cb6ff' } }), h('span', { class: 'nl', style: { '--c': '#6cb6ff', '--w': '40%' } })));
  }

  const FONTS = [
    ['bebas', 'Bebas Neue'], ['oswald', 'Oswald'], ['barlow', 'Barlow'],
    ['rajdhani', 'Rajdhani'], ['teko', 'Teko'], ['chakra', 'Chakra Petch'],
  ];
  const STYLES = [
    ['fill', 'Fill'], ['ring', 'Ring'], ['diamond', 'Diamond'],
    ['box', 'Frame'], ['bar', 'Bars'], ['minimal', 'Minimal'],
  ];

  // ---------------------------------------------------------------- pages

  const PAGES = {
    general: () => [
      section('Display',
        toggle('visible', 'Show the HUD', '/hud toggle does the same from chat.'),
        seg('follow', 'When', [['always', 'Always'], ['game', "With the game's HUD"]], "With the game's HUD: only while the game shows its own (D-pad down)."),
        slider('scale', 'Size', 0.6, 1.6, 0.05, pct),
        slider('opacity', 'Opacity', 0.3, 1, 0.05, pct)),
      section('Font',
        cards('font', FONTS.map(([v, l]) => ({ v, label: l, preview: () => h('span', { class: 'fsample', 'data-font': v }, 'Aa 123') })), 'fonts')),
      section('Colour', color('accent', 'Accent'), h('p', { class: 'note' }, 'Used by the speedometer, the compass and the menu.')),
      section('Cinematic mode',
        toggle('cinema.on', 'Black bars', 'For clips and photos. /hud cinema does the same.'),
        slider('cinema.size', 'Bar height', 4, 20, 1, (v) => `${v}%`),
        toggle('cinema.hideHud', 'Hide the HUD with them')),
    ],

    health: () => [
      section('Health and armour bars',
        cards('health', [
          { v: 'custom', label: 'Custom', sub: 'Icons in your status style', preview: () => H.statusPreview(val('status.style'), [['health', 86], ['armor', 54]], colors()) },
          { v: 'native', label: "Game's own", sub: 'The bars the game draws', preview: nativePreview },
        ], 'two'),
        h('p', { class: 'note' }, words().nativeNote || "The game's own bars show while its HUD is up (D-pad down). FasterMP can't hide them yet, so with Custom they can appear beside yours for a few seconds.")),
      section('Armour', toggle('status.hideArmorEmpty', 'Hide armour when you wear none')),
    ],

    status: () => [
      section('Style',
        cards('status.style', STYLES.map(([v, l]) => ({ v, label: l, preview: () => H.statusPreview(v, v === 'bar' ? SAMPLE3.slice(0, 2) : SAMPLE3, colors()) })), 'styles')),
      section('Layout',
        seg('status.dir', 'Direction', [['row', 'Row'], ['column', 'Column']]),
        slider('status.size', 'Icon size', 30, 72, 1, (v) => `${v}px`),
        slider('status.gap', 'Spacing', 0, 30, 1, (v) => `${v}px`),
        toggle('status.values', 'Show the numbers'),
        toggle('status.hideFull', 'Hide when full', 'Hunger, thirst and stamina go while full, stress while at zero.'),
        slider('status.low', 'Warn below', 5, 50, 1, (v) => `${v}%`, 'The icon pulses.')),
      section('Icons', h('div', { class: 'strows' }, H.STATUS.map((k) => {
        const ic = icon(H.STATUS_ICON[k]);
        binds.push(() => ic.style.color = val(`status.colors.${k}`));
        const note = k === 'voice' ? 'Your range; lights up on the radio' : k === 'stress' ? 'Only when the server tracks it' : (k === 'health' || k === 'armor') ? 'With custom health bars' : '';
        return h('div', { class: `strow${H.locked(`status.show.${k}`) ? ' locked' : ''}` },
          h('span', { class: 'sti' }, ic), h('div', { class: 'lab' }, h('span', { class: 't' }, STATUS_NAMES[k]), note ? h('span', { class: 'hint' }, note) : null),
          lockBadge(`status.show.${k}`), swatch(`status.colors.${k}`), toggleBtn(`status.show.${k}`));
      }))),
    ],

    job: () => {
      const pv = h('div', { class: 'jobpv' });
      binds.push(() => {
        const node = H.els.job.node.cloneNode(true);
        node.style.setProperty('--js', String(Math.min(30, val('job.size'))));
        node.style.setProperty('--gz', String(Math.min(24, val('job.gangSize'))));
        pv.replaceChildren(node);
      });
      return [
        section(null, pv),
        section('Show',
          toggle('job.job', 'Job'),
          toggle('job.grade', 'Job rank'),
          toggle('job.duty', 'On duty / off duty'),
          toggle('job.gang', 'Gang'),
          toggle('job.gangGrade', 'Gang rank'),
          toggle('job.boss', 'Crown for a boss')),
        section('Look',
          toggle('job.upper', 'Capitals'),
          seg('job.align', 'Align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']]),
          seg('job.shadow', 'Shadow', [['none', 'None'], ['soft', 'Soft'], ['strong', 'Strong']]),
          slider('job.size', 'Job size', 16, 52, 1, (v) => `${v}px`),
          slider('job.gangSize', 'Gang size', 12, 44, 1, (v) => `${v}px`)),
        section('Colours',
          h('div', { class: 'colgrid' },
            colorCell('job.colors.job', 'Job'), colorCell('job.colors.grade', 'Rank'),
            colorCell('job.colors.on', 'On duty'), colorCell('job.colors.off', 'Off duty'),
            colorCell('job.colors.gang', 'Gang'), colorCell('job.colors.gangGrade', 'Gang rank'))),
      ];
    },

    money: () => [
      section('Show',
        toggle('money.cash', 'Cash'),
        toggle('money.bank', 'Bank'),
        toggle('money.dirty', 'Dirty money', 'Only while you have some.'),
        toggle('money.society', 'Company account', 'For bosses.'),
        toggle('money.changes', 'What came in and went out', '+$500 under the line for a moment.')),
      section('Look', slider('money.size', 'Size', 16, 44, 1, (v) => `${v}px`)),
    ],

    location: () => [
      section('Show',
        toggle('location.compass', 'Compass direction'),
        toggle('location.area', 'Neighbourhood'),
        toggle('location.street', 'Street'),
        toggle('location.cross', 'Crossing street'),
        toggle('location.postal', 'Nearest postal'),
        toggle('location.id', 'Your player ID'),
        toggle('location.clock', 'Game time')),
      section('Compass bar', toggle('elements.compass.on', 'Compass bar at the top', 'A strip that turns with the camera.')),
    ],

    vehicle: () => [
      section('Speedometer',
        toggle('elements.vehicle.on', 'Show the speedometer'),
        cards('vehicle.style', [
          { v: 'analog', label: 'Dial', preview: () => h('div', { class: 'vpv dialpv' }, h('i'), h('b', { class: 'disp' }, '088')) },
          { v: 'digital', label: 'Digital', preview: () => h('div', { class: 'vpv digpv' }, h('b', { class: 'disp' }, '088'), h('i')) },
        ], 'two'),
        seg('vehicle.unit', 'Units', [['mph', 'MPH'], ['kmh', 'KM/H']]),
        toggle('vehicle.fuel', 'Fuel'),
        toggle('vehicle.passenger', 'Also as a passenger')),
      section('Ammo', toggle('elements.ammo.on', 'Ammo count', 'While a gun is in your hands.')),
    ],

    layout: () => [
      section(null, h('button', { class: 'big', onclick: () => H.editor.start(false) }, icon('move'), h('div', null, h('b', null, 'Edit layout'), h('span', null, 'Drag every part where you want it, scroll on it to resize.')))),
      section('Parts of the HUD', h('div', { class: 'ellist' }, H.ELEMENTS.map((k) => {
        const reset = h('button', { class: 'btn ghost sm', disabled: H.locked(`elements.${k}`), title: 'Back to its place', onclick: () => resetElement(k) }, icon('restore'));
        return h('div', { class: 'elrow' }, h('span', { class: 't' }, H.NAMES[k]), lockBadge(`elements.${k}.on`), reset, toggleBtn(`elements.${k}.on`));
      }))),
      section(null, h('button', { class: 'btn ghost wide', onclick: resetLayout }, icon('restore'), 'Put every part back in its place')),
    ],
  };

  function colorCell(path, label) {
    return h('div', { class: `ccell${H.locked(path) ? ' locked' : ''}` }, swatch(path), h('span', null, label));
  }

  function resetElement(k) {
    const d = H.clone(H.state.defaults.elements[k]);
    d.on = val(`elements.${k}.on`);
    H.change(`elements.${k}`, d);
  }
  function resetLayout() {
    for (const k of H.ELEMENTS) if (!H.locked(`elements.${k}`)) resetElement(k);
  }
  H.resetElement = resetElement;
  H.resetLayout = resetLayout;

  // ---------------------------------------------------------------- the panel

  function showTab(id) {
    tab = id;
    binds = [];
    if (pickerClose) pickerClose();
    for (const b of nav.querySelectorAll('button')) b.classList.toggle('on', b.dataset.tab === id);
    pane.replaceChildren(...PAGES[id]());
    pane.scrollTop = 0;
    refresh();
  }
  function refresh() {
    for (const fn of binds) {
      try { fn(); } catch (err) { console.error(err); }
    }
  }

  let confirmTimer = null;
  function build() {
    nav = h('nav', { class: 'tabs' }, TABS.map((t) => {
      const b = h('button', { onclick: () => showTab(t.id) }, icon(t.icon), h('span', null, t.label));
      b.dataset.tab = t.id;
      return b;
    }));
    pane = h('main', { class: 'pane' });
    const resetBtn = h('button', { class: 'btn ghost' }, icon('restore'), h('span', null, 'Reset everything'));
    resetBtn.addEventListener('click', () => {
      if (resetBtn.classList.contains('sure')) {
        clearTimeout(confirmTimer);
        resetBtn.classList.remove('sure');
        resetBtn.lastChild.textContent = 'Reset everything';
        H.post('reset');
        return;
      }
      resetBtn.classList.add('sure');
      resetBtn.lastChild.textContent = 'Click again to reset';
      confirmTimer = setTimeout(() => { resetBtn.classList.remove('sure'); resetBtn.lastChild.textContent = 'Reset everything'; }, 3500);
    });
    const head = h('header', { class: 'mh' },
      h('div', { class: 'brand' }, h('span', { class: 'mark' }, icon('layout')), h('div', null, h('b', { class: 'disp' }, 'HUD'), h('span', null, 'Settings'))),
      h('span', { class: 'sp' }),
      h('button', { class: 'btn ac', onclick: () => H.editor.start(false) }, icon('move'), 'Edit layout'),
      h('button', { class: 'mclose', title: 'Close', onclick: () => H.menu.close(true) }, icon('x')));
    panel = h('div', { class: 'panel' }, head, h('div', { class: 'mb' }, nav, pane),
      h('footer', { class: 'mf' }, resetBtn, h('span', { class: 'hint' }, 'Changes are kept by themselves. Esc closes.'), h('button', { class: 'btn ac', onclick: () => H.menu.close(true) }, icon('check'), 'Done')));
    menu.replaceChildren(panel);

    // The panel moves by its header, out of the way of the part being changed.
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      head.setPointerCapture(e.pointerId);
      const sx = e.clientX - offset.x;
      const sy = e.clientY - offset.y;
      head.onpointermove = (ev) => {
        offset = { x: ev.clientX - sx, y: ev.clientY - sy };
        place();
      };
      head.onpointerup = () => { head.onpointermove = null; head.onpointerup = null; };
    });
  }
  function place() {
    const w = panel.offsetWidth;
    const hh = panel.offsetHeight;
    const mx = Math.max(0, (innerWidth - w) / 2 - 8);
    const my = Math.max(0, (innerHeight - hh) / 2 - 8);
    offset.x = H.clamp(offset.x, -mx, mx);
    offset.y = H.clamp(offset.y, -my, my);
    panel.style.translate = `${offset.x}px ${offset.y}px`;
  }

  H.menu = {
    open(edit) {
      if (!H.state.settings) return;
      H.state.menu = true;
      if (!panel) build();
      menu.hidden = false;
      document.body.classList.add('menu-open');
      showTab(tab);
      place();
      H.render();
      if (edit) H.editor.start(true);
    },
    close(tell) {
      if (pickerClose) pickerClose();
      if (H.state.editing) H.editor.stop(true);
      H.state.menu = false;
      menu.hidden = true;
      document.body.classList.remove('menu-open');
      H.flush();
      H.render();
      if (tell) H.post('close');
    },
    refresh() {
      if (H.state.menu) refresh();
    },
    rebuild() {
      if (H.state.menu && pane) showTab(tab);
    },
    picking: () => pickerClose !== null,
    closePicker: () => pickerClose && pickerClose(),
  };

  H.listen('settings', (path) => {
    if (!H.state.menu) return;
    // A new style or a reset changes what the page's previews show.
    if (path === '*' || path === 'status.style' || path === 'health') H.menu.rebuild();
    else refresh();
  });
  H.listen('data', () => {
    if (H.state.menu && tab === 'job') refresh();
  });
})();
