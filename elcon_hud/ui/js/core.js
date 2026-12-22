// elcon_hud: what every other file uses. One global, H.
'use strict';

window.H = window.H || {};

(() => {
  const H = window.H;

  // h('div', {class: 'x', onclick}, child, 'text', ...): text always goes in as text.
  H.h = function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) {
          if (sv === null || sv === undefined) continue;
          if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv;
        }
      } else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.append(c instanceof Node ? c : String(c));
    }
    return el;
  };

  const NS = 'http://www.w3.org/2000/svg';
  H.s = function s(tag, attrs, ...children) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      el.setAttribute(k, String(v));
    }
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  };

  // An icon from icons.js: only ever our own markup.
  H.icon = function icon(name, cls) {
    const def = (window.ICONS || {})[name] || (window.ICONS || {}).info;
    const el = document.createElementNS(NS, 'svg');
    el.setAttribute('viewBox', '0 0 24 24');
    el.setAttribute('class', `ic${cls ? ` ${cls}` : ''}`);
    el.setAttribute('aria-hidden', 'true');
    if (def && def.f) el.setAttribute('fill', 'currentColor');
    else {
      el.setAttribute('fill', 'none');
      el.setAttribute('stroke', 'currentColor');
      el.setAttribute('stroke-width', '2');
      el.setAttribute('stroke-linecap', 'round');
      el.setAttribute('stroke-linejoin', 'round');
    }
    el.innerHTML = def ? def.m : '';
    return el;
  };

  // The Luau side of this game.
  H.post = async function post(route, body = {}) {
    try {
      const response = await fetch(`/${route}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      return await response.json();
    } catch {
      return { ok: false };
    }
  };

  H.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  H.num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  H.clone = (o) => JSON.parse(JSON.stringify(o));
  // Luau has one empty table: a list with nothing in it arrives as {}.
  H.list = (v) => (Array.isArray(v) ? v : []);
  H.isColor = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

  H.get = function get(obj, path) {
    return path.split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj);
  };
  H.set = function set(obj, path, value) {
    const keys = path.split('.');
    let o = obj;
    for (const k of keys.slice(0, -1)) {
      if (typeof o[k] !== 'object' || o[k] === null) o[k] = {};
      o = o[k];
    }
    o[keys[keys.length - 1]] = value;
  };

  // What each choice may be. Anything else falls back to the server's default.
  const ENUMS = {
    follow: ['always', 'game'],
    font: ['bebas', 'oswald', 'barlow', 'rajdhani', 'teko', 'chakra'],
    health: ['custom', 'native'],
    'status.style': ['fill', 'ring', 'diamond', 'box', 'bar', 'minimal'],
    'status.dir': ['row', 'column'],
    'job.align': ['left', 'center', 'right'],
    'job.shadow': ['none', 'soft', 'strong'],
    'vehicle.style': ['analog', 'digital'],
    'vehicle.unit': ['mph', 'kmh'],
  };
  const RANGES = {
    scale: [0.6, 1.6], opacity: [0.3, 1], 'cinema.size': [4, 20],
    'status.size': [30, 72], 'status.gap': [0, 30], 'status.low': [5, 50],
    'job.size': [16, 52], 'job.gangSize': [12, 44], 'money.size': [16, 44],
  };
  H.ENUMS = ENUMS;
  H.RANGES = RANGES;

  // The player's settings in the shape of the server's defaults: a missing or wrong value
  // is the default's. Only what the defaults have is kept.
  H.merge = function merge(def, val, path = '') {
    if (def !== null && typeof def === 'object' && !Array.isArray(def)) {
      const out = {};
      const src = val !== null && typeof val === 'object' && !Array.isArray(val) ? val : {};
      for (const k of Object.keys(def)) out[k] = merge(def[k], src[k], path ? `${path}.${k}` : k);
      return out;
    }
    if (typeof val !== typeof def) return def;
    const tail = path.split('.').pop();
    if (typeof def === 'number') {
      if (!Number.isFinite(val)) return def;
      let range = RANGES[path];
      if (!range && path.startsWith('elements.')) range = tail === 's' ? [0.5, 2] : [-0.2, 1.2];
      return range ? H.clamp(val, range[0], range[1]) : val;
    }
    if (typeof def === 'string') {
      if (ENUMS[path]) return ENUMS[path].includes(val) ? val : def;
      if (path.startsWith('elements.')) {
        if (tail === 'ax') return ['l', 'c', 'r'].includes(val) ? val : def;
        if (tail === 'ay') return ['t', 'c', 'b'].includes(val) ? val : def;
      }
      if (H.isColor(def)) return H.isColor(val) ? val.toLowerCase() : def;
    }
    return val;
  };

  // ---------------------------------------------------------------- colours

  H.hexToRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  H.rgbToHex = (r, g, b) => `#${[r, g, b].map((x) => Math.round(H.clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
  H.hsvToRgb = (h, s, v) => {
    const f = (n) => {
      const k = (n + h / 60) % 6;
      return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return [f(5) * 255, f(3) * 255, f(1) * 255];
  };
  H.rgbToHsv = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    let h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return [h, max ? d / max : 0, max];
  };

  // ---------------------------------------------------------------- state

  H.state = {
    config: { job: {}, text: {}, lock: [], weapons: {} },
    defaults: null,
    settings: null,
    currency: '$',
    data: {},
    menu: false,
    editing: false,
  };

  // Settings the server keeps for everyone: a path, or a path under one.
  H.locked = function locked(path) {
    for (const l of H.list(H.state.config.lock)) {
      if (typeof l === 'string' && (path === l || path.startsWith(`${l}.`) || l.startsWith(`${path}.`))) return true;
    }
    return false;
  };

  // Every part of the page that shows settings or data listens here.
  const listeners = { settings: [], data: [] };
  H.listen = (kind, fn) => listeners[kind].push(fn);
  H.emit = (kind, arg) => {
    for (const fn of listeners[kind]) {
      try { fn(arg); } catch (err) { console.error(err); }
    }
  };

  // A change made in the menu or the editor: shown at once, kept a moment later.
  let saveTimer = null;
  H.change = function change(path, value) {
    if (H.locked(path)) return;
    H.set(H.state.settings, path, value);
    H.state.settings = H.merge(H.state.defaults, H.state.settings);
    H.emit('settings', path);
    H.save();
  };
  H.save = function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => H.post('save', { settings: H.state.settings }), 450);
  };
  H.flush = function flush() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
      H.post('save', { settings: H.state.settings });
    }
  };

  H.money = function money(n) {
    const v = Math.round(H.num(n));
    const s = Math.abs(v).toLocaleString('en-US');
    return `${v < 0 ? '-' : ''}${H.state.currency}${s}`;
  };
})();
