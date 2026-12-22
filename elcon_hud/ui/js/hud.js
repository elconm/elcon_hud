// elcon_hud: the parts of the HUD, built once and brought up to date as news comes in.
'use strict';

(() => {
  const H = window.H;
  const { h, s, icon } = H;
  const root = document.getElementById('hud');
  const cinema = document.getElementById('cinema');

  const ORDER = ['money', 'job', 'ammo', 'status', 'location', 'vehicle', 'compass', 'info'];
  const NAMES = {
    money: 'Money', job: 'Job & gang', ammo: 'Ammo', status: 'Status',
    location: 'Location', vehicle: 'Speedometer', compass: 'Compass bar', info: 'Server info',
  };
  H.ELEMENTS = ORDER;
  H.NAMES = NAMES;

  // Shown in the menu and the editor where the player has nothing of their own yet.
  const SAMPLE = {
    hp: 86, ar: 42, st: 74, hu: 63, th: 48, sr: 12, vr: 'normal', rad: false, tk: false,
    job: { n: 'mechanic', l: 'Coastline Auto Works', gl: 'Apprentice', b: false, d: true },
    gang: { n: 'saltwater', l: 'Saltwater Kings', gl: 'Soldier', b: false },
    cnt: { j: 5, g: 3 },
    cash: 2450, bank: 18230, dirty: 320, soc: 52000,
    hd: 12, loc: { st: 'Ocean Drive', cr: '8th Street', ar: 'Washington Beach', pc: '3104' },
    id: 12, clk: '21:30', ping: 45, pl: 18,
    car: { s: 39.3, f: 64, e: true, li: 1, lk: true, b: 92, dr: true, k: 'car' },
    ammo: { c: 12, t: 84, w: 'Pistol' },
  };

  function view() {
    const d = H.state.data;
    if (!H.state.menu && !H.state.editing) return d;
    const out = { ...SAMPLE, ...d };
    for (const k of ['car', 'ammo', 'gang', 'job', 'loc']) if (!d[k]) out[k] = SAMPLE[k];
    for (const k of ['hp', 'ar', 'st', 'hu', 'th', 'cash', 'bank', 'hd']) if (typeof d[k] !== 'number') out[k] = SAMPLE[k];
    if (typeof d.sr !== 'number') out.sr = SAMPLE.sr;
    if (typeof d.vr !== 'string') out.vr = SAMPLE.vr;
    return out;
  }

  // Text only when it changed: the HUD is updated many times a second.
  function text(el, value) {
    const v = value === null || value === undefined ? '' : String(value);
    if (el.__t !== v) {
      el.__t = v;
      el.textContent = v;
    }
  }
  // A CSS value only when it changed: setting one makes the browser look at the styles again.
  function prop(el, name, value) {
    const v = String(value);
    const memo = el.__p || (el.__p = {});
    if (memo[name] !== v) {
      memo[name] = v;
      el.style.setProperty(name, v);
    }
  }
  function flag(el, name, on) {
    if (on) { if (!el.hasAttribute(name)) el.setAttribute(name, ''); } else if (el.hasAttribute(name)) el.removeAttribute(name);
  }

  // ---------------------------------------------------------------- job and gang

  // A format such as "{job} - {grade}" made into spans. The words before a part go with it
  // (and after the last part, too), so a part with nothing in it takes its words along:
  // "{job} ({grade})" with no grade is just the job.
  function parts(format, values) {
    const list = [];
    const re = /\{(\w+)\}/g;
    let last = 0;
    let m;
    while ((m = re.exec(format))) {
      if (m.index > last) list.push({ lit: format.slice(last, m.index) });
      list.push({ tok: m[1] });
      last = re.lastIndex;
    }
    if (last < format.length) list.push({ lit: format.slice(last) });
    const toks = [];
    let words = '';
    for (const p of list) {
      if (p.lit !== undefined) words += p.lit;
      else { toks.push({ name: p.tok, pre: words, post: '' }); words = ''; }
    }
    if (!toks.length) return [h('span', { class: 'sep' }, words)];
    toks[toks.length - 1].post = words;
    const out = [];
    toks.forEach((t, i) => {
      const v = values[t.name];
      if (!v || !v.text) return;
      if (t.pre && (out.length || i === 0)) out.push(['sep', t.pre]);
      out.push([v.cls, v.text]);
      if (t.post) out.push(['sep', t.post]);
    });
    if (out.length) {
      out[0][1] = out[0][1].replace(/^\s+/, '');
      out[out.length - 1][1] = out[out.length - 1][1].replace(/\s+$/, '');
    }
    return out.filter(([, text]) => text).map(([cls, text]) => h('span', { class: cls }, text));
  }

  function buildJob() {
    const node = h('div', { class: 'job disp' });
    const l1 = h('div', { class: 'line l1' });
    const l2 = h('div', { class: 'line l2' });
    node.append(l1, l2);
    let key1 = '';
    let key2 = '';
    return {
      node,
      update(d, st) {
        const o = st.job;
        const cfg = H.state.config.job || {};
        if (node.dataset.align !== o.align) node.dataset.align = o.align;
        const cls = `job disp sh-${o.shadow}`;
        if (node.className !== cls) node.className = cls;
        flag(node, 'data-upper', o.upper);
        const vars = { '--js': o.size, '--gz': o.gangSize, '--cj': o.colors.job, '--cg': o.colors.grade, '--con': o.colors.on, '--coff': o.colors.off, '--cgn': o.colors.gang, '--cgg': o.colors.gangGrade };
        for (const [k, v] of Object.entries(vars)) prop(node, k, v);

        const job = d.job && typeof d.job === 'object' ? d.job : null;
        const gang = d.gang && typeof d.gang === 'object' && d.gang.n !== 'none' ? d.gang : null;
        const counts = cfg.counts || {};
        const cnt = d.cnt || {};
        const s1 = job && o.job ? JSON.stringify([job, o.grade, o.duty, o.boss, counts.job && cnt.j, cfg.format, cfg.onDuty, cfg.offDuty]) : '';
        if (s1 !== key1) {
          key1 = s1;
          l1.textContent = '';
          if (s1) {
            const values = {
              job: { text: job.l, cls: 'j' },
              grade: { text: o.grade && !job.ng ? job.gl : '', cls: 'g' },
              count: { text: counts.job && typeof cnt.j === 'number' ? String(cnt.j) : '', cls: 'cnt' },
            };
            if (counts.job && typeof cnt.j === 'number' && !/\{count\}/.test(cfg.format || '')) l1.append(h('span', { class: 'cnt' }, `+${cnt.j}`));
            if (o.boss && job.b) l1.append(icon('crown', 'crown drop'));
            l1.append(h('span', { class: 'txt', style: { whiteSpace: 'pre' } }, parts(cfg.format || '{job} - {grade}', values)));
            if (o.duty && !job.nd && typeof job.d === 'boolean') {
              l1.append(h('span', { class: `duty${job.d ? '' : ' off'}` }, job.d ? (cfg.onDuty || '[ON DUTY]') : (cfg.offDuty || '[OFF DUTY]')));
            }
          }
        }
        const s2 = gang && o.gang ? JSON.stringify([gang, o.gangGrade, o.boss, counts.gang && cnt.g, cfg.gangFormat]) : '';
        if (s2 !== key2) {
          key2 = s2;
          l2.textContent = '';
          if (s2) {
            const values = {
              gang: { text: gang.l, cls: 'gn' },
              grade: { text: o.gangGrade ? gang.gl : '', cls: 'gg' },
              count: { text: counts.gang && typeof cnt.g === 'number' ? String(cnt.g) : '', cls: 'cnt' },
            };
            if (o.boss && gang.b) l2.append(icon('crown', 'crown drop'));
            l2.append(h('span', { class: 'txt', style: { whiteSpace: 'pre' } }, parts(cfg.gangFormat || '{gang} - {grade}', values)));
            if (counts.gang && typeof cnt.g === 'number' && !/\{count\}/.test(cfg.gangFormat || '')) l2.append(h('span', { class: 'cnt' }, `+${cnt.g}`));
          }
        }
        return Boolean(s1 || s2);
      },
    };
  }

  // ---------------------------------------------------------------- money

  function buildMoney() {
    const node = h('div', { class: 'money disp sh-strong' });
    const rows = {};
    const ICON = { cash: 'wallet', bank: 'bank', dirty: 'bills', society: 'briefcase' };
    for (const k of ['cash', 'bank', 'dirty', 'society']) {
      const amt = h('span', { class: 'amt' });
      const row = h('div', { class: 'mrow', 'data-k': k }, icon(ICON[k], 'drop'), amt);
      rows[k] = { row, amt, last: null, pop: null };
      node.append(row);
    }
    return {
      node,
      update(d, st, side) {
        const o = st.money;
        if (node.dataset.side !== side) node.dataset.side = side;
        prop(node, '--msz', o.size);
        let any = false;
        const values = { cash: d.cash, bank: d.bank, dirty: d.dirty, society: d.soc };
        for (const [k, r] of Object.entries(rows)) {
          const v = values[k];
          const show = o[k] && typeof v === 'number' && (k !== 'dirty' || v > 0 || H.state.menu || H.state.editing);
          r.row.hidden = !show;
          if (!show) { r.last = typeof v === 'number' ? v : null; continue; }
          any = true;
          text(r.amt, H.money(v));
          if (o.changes && r.last !== null && v !== r.last && !H.state.editing) {
            const by = v - r.last;
            if (r.pop) r.pop.remove();
            r.pop = h('div', { class: `mdiff ${by > 0 ? 'up' : 'down'}` }, `${by > 0 ? '+' : '-'}${H.money(Math.abs(by))}`);
            r.row.append(r.pop);
            const pop = r.pop;
            setTimeout(() => { pop.remove(); if (r.pop === pop) r.pop = null; }, 2900);
          }
          r.last = v;
        }
        return any;
      },
    };
  }

  // ---------------------------------------------------------------- statuses

  const ST = ['health', 'armor', 'hunger', 'thirst', 'stamina', 'stress', 'voice'];
  const ST_ICON = { health: 'heart', armor: 'shield', hunger: 'burger', thirst: 'droplet', stamina: 'bolt', stress: 'brain', voice: 'mic' };
  const RANGE = { whisper: 33, normal: 66, shout: 100 };
  H.STATUS = ST;
  H.STATUS_ICON = ST_ICON;

  function gaugeFor(style) {
    if (style === 'ring') {
      return s('svg', { class: 'gauge', viewBox: '0 0 48 48' },
        s('circle', { class: 'plate', cx: 24, cy: 24, r: 20 }),
        s('circle', { class: 'trk', cx: 24, cy: 24, r: 21.6 }),
        s('circle', { class: 'bar', cx: 24, cy: 24, r: 21.6, pathLength: 100, transform: 'rotate(-90 24 24)' }));
    }
    if (style === 'diamond') {
      const d = 'M24 1.6 L46.4 24 L24 46.4 L1.6 24 Z';
      return s('svg', { class: 'gauge', viewBox: '0 0 48 48' },
        s('path', { class: 'plate', d: 'M24 5.4 L42.6 24 L24 42.6 L5.4 24 Z' }),
        s('path', { class: 'trk', d, 'stroke-linejoin': 'round' }),
        s('path', { class: 'bar', d, pathLength: 100, 'stroke-linejoin': 'round' }));
    }
    if (style === 'box') {
      return s('svg', { class: 'gauge', viewBox: '0 0 48 48' },
        s('rect', { class: 'edge', x: 0.6, y: 0.6, width: 46.8, height: 46.8, rx: 13 }),
        s('rect', { class: 'plate', x: 4.6, y: 4.6, width: 38.8, height: 38.8, rx: 9.5 }),
        s('rect', { class: 'trk', x: 4.6, y: 4.6, width: 38.8, height: 38.8, rx: 9.5 }),
        s('rect', { class: 'bar', x: 4.6, y: 4.6, width: 38.8, height: 38.8, rx: 9.5, pathLength: 100 }));
    }
    return null;
  }

  function statusItem(k, style) {
    const el = h('div', { class: 'st', 'data-k': k });
    const frame = h('div', { class: 'frame' });
    const val = h('span', { class: 'val' });
    const ic = icon(ST_ICON[k]);
    const g = gaugeFor(style);
    if (style === 'fill') frame.append(h('div', { class: 'lvl' }), ic);
    else if (g) frame.append(g, ic);
    else if (style === 'bar') frame.append(ic, h('div', { class: 'track' }, h('i')));
    else frame.append(ic);
    el.append(frame, val);
    return { el, frame, val, ic, bar: g ? g.querySelector('.bar') : null, shown: ST_ICON[k], v: -1 };
  }

  // A few icons in one style, for the menu's choices: [[key, share], ...].
  H.statusPreview = function statusPreview(style, list, colors) {
    const node = h('div', { class: 'status', 'data-style': style, 'data-dir': style === 'bar' ? 'column' : 'row', 'data-values': '' });
    node.style.setProperty('--ss', '34');
    node.style.setProperty('--sg', '6');
    for (const [k, v] of list) {
      const it = statusItem(k, style);
      it.el.style.setProperty('--c', colors[k]);
      it.el.style.setProperty('--v', String(v));
      if (it.bar) it.bar.style.strokeDashoffset = String(100 - v);
      it.val.textContent = `${v}%`;
      node.append(it.el);
    }
    return node;
  };

  function buildStatus() {
    const node = h('div', { class: 'status' });
    let items = {};
    let style = null;
    function rebuild(st) {
      style = st.status.style;
      node.textContent = '';
      items = {};
      for (const k of ST) {
        items[k] = statusItem(k, style);
        node.append(items[k].el);
      }
    }
    function setIcon(it, name) {
      if (it.shown === name) return;
      const next = icon(name);
      it.ic.replaceWith(next);
      it.ic = next;
      it.shown = name;
    }
    return {
      node,
      update(d, st) {
        const o = st.status;
        if (o.style !== style) rebuild(st);
        if (node.dataset.style !== style) node.dataset.style = style;
        if (node.dataset.dir !== o.dir) node.dataset.dir = o.dir;
        flag(node, 'data-values', o.values);
        prop(node, '--ss', o.size);
        prop(node, '--sg', o.gap);
        const custom = st.health === 'custom';
        const full = (v) => o.hideFull && v >= 99.5 && !H.state.menu && !H.state.editing;
        let any = false;
        for (const k of ST) {
          const it = items[k];
          let v = 0;
          let label = null;
          let show = Boolean(o.show[k]);
          let low = false;
          if (k === 'health') {
            v = H.num(d.hp, 100);
            show = show && custom;
            low = v <= o.low;
          } else if (k === 'armor') {
            v = H.num(d.ar, 0);
            show = show && custom && !(o.hideArmorEmpty && v <= 0 && !H.state.menu && !H.state.editing);
          } else if (k === 'hunger' || k === 'thirst' || k === 'stamina') {
            v = H.num(d[{ hunger: 'hu', thirst: 'th', stamina: 'st' }[k]], 100);
            show = show && !full(v) && typeof d[{ hunger: 'hu', thirst: 'th', stamina: 'st' }[k]] === 'number';
            low = v <= o.low;
          } else if (k === 'stress') {
            v = H.num(d.sr, 0);
            show = show && typeof d.sr === 'number' && !(o.hideFull && v <= 0.5 && !H.state.menu && !H.state.editing);
            low = v >= 100 - o.low;
          } else if (k === 'voice') {
            // A range name once the voice resource says it; true: voice runs, range unknown.
            const known = typeof d.vr === 'string';
            v = known ? RANGE[d.vr] || 66 : 100;
            label = d.rad === true ? 'RADIO' : known ? d.vr.toUpperCase() : 'VOICE';
            show = show && (known || d.vr === true);
          }
          v = H.clamp(v, 0, 100);
          if (it.el.classList.contains('hide') === show) it.el.classList.toggle('hide', !show);
          if (!show) continue;
          any = true;
          prop(it.el, '--c', k === 'voice' && d.rad === true ? st.accent : o.colors[k]);
          if (it.v !== v) {
            it.v = v;
            prop(it.el, '--v', v);
            if (it.bar) it.bar.style.strokeDashoffset = String(100 - v);
          }
          text(it.val, label || `${Math.round(v)}%`);
          flag(it.el, 'data-low', low);
          if (k === 'health') {
            const dead = d.dead === true;
            flag(it.el, 'data-dead', dead);
            setIcon(it, dead ? 'skull' : 'heart');
          }
          if (k === 'voice') {
            flag(it.el, 'data-radio', d.rad === true);
            flag(it.el, 'data-talk', d.tk === true);
            setIcon(it, d.rad === true ? 'radio' : 'mic');
          }
        }
        return any;
      },
    };
  }

  // ---------------------------------------------------------------- location

  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  function buildLocation() {
    const dir = h('div', { class: 'dir' });
    const area = h('div', { class: 'area' });
    const name = h('span');
    const cross = h('span', { class: 'cross' });
    const street = h('div', { class: 'street' }, name, cross);
    const postal = h('span');
    const id = h('span');
    const clock = h('span');
    const meta = h('div', { class: 'meta sh-soft' }, postal, id, clock);
    const node = h('div', { class: 'loc disp sh-strong' }, dir, h('div', { class: 'lines' }, area, street, meta));
    let metaKey = '';
    return {
      node,
      update(d, st) {
        const o = st.location;
        const loc = d.loc || {};
        dir.hidden = !o.compass;
        const b = ((H.num(d.hd) % 360) + 360) % 360;
        const letter = DIRS[Math.round(b / 45) % 8];
        text(dir, letter);
        dir.classList.toggle('wide', letter.length > 1);
        text(area, o.area ? loc.ar : '');
        text(name, o.street ? loc.st : '');
        text(cross, o.street && o.cross && loc.cr ? `/ ${loc.cr}` : '');
        street.hidden = !(o.street && loc.st);
        const key = JSON.stringify([o.postal && loc.pc, o.id && d.id, o.clock && d.clk]);
        if (key !== metaKey) {
          metaKey = key;
          postal.replaceChildren(...(o.postal && loc.pc ? ['Postal ', h('b', null, String(loc.pc))] : []));
          id.replaceChildren(...(o.id && d.id !== undefined && d.id !== null ? ['ID ', h('b', null, String(d.id))] : []));
          clock.replaceChildren(...(o.clock && d.clk ? [h('b', null, String(d.clk))] : []));
        }
        return Boolean(o.compass || (o.area && loc.ar) || (o.street && loc.st) || (o.postal && loc.pc) || (o.id && d.id !== undefined) || (o.clock && d.clk));
      },
    };
  }

  // ---------------------------------------------------------------- compass bar

  const PX = 3.2; // u per degree
  function buildCompass() {
    const strip = h('div', { class: 'strip' });
    for (let a = -360; a <= 720; a += 15) {
      const n = ((a % 360) + 360) % 360;
      const x = `calc(var(--u) * ${a * PX})`;
      strip.append(h('i', { class: `t${n % 45 === 0 ? ' m' : ''}`, style: { left: x } }));
      if (n % 45 === 0) {
        const label = DIRS[n / 45];
        strip.append(h('span', { class: `n disp${label === 'N' ? ' c' : ''} sh-strong`, style: { left: x } }, label));
      }
    }
    const node = h('div', { class: 'cbar' }, strip, h('i', { class: 'caret' }));
    return { node, strip, update: () => true };
  }

  // ---------------------------------------------------------------- vehicle

  const C = 118;
  function pt(r, deg) {
    const a = (deg * Math.PI) / 180;
    return [C + r * Math.cos(a), C + r * Math.sin(a)];
  }
  function arc(r, a0, a1, sweep = 1) {
    const [x0, y0] = pt(r, a0);
    const [x1, y1] = pt(r, a1);
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  function stepFor(max) {
    for (const step of [10, 20, 30, 40, 50]) if (max / step <= 9) return step;
    return 50;
  }
  function speedText(el, n) {
    const v = Math.max(0, Math.min(999, Math.round(n)));
    const str = String(v).padStart(3, '0');
    const lead = str.length - String(v).length;
    const key = str;
    if (el.__t === key) return;
    el.__t = key;
    el.textContent = '';
    const isSvg = el instanceof SVGElement;
    if (lead) el.append(isSvg ? s('tspan', { class: 'z' }, str.slice(0, lead)) : h('span', { class: 'z' }, str.slice(0, lead)));
    el.append(isSvg ? s('tspan', null, str.slice(lead)) : str.slice(lead));
  }

  function buildVehicle() {
    const node = h('div', { class: 'veh' });
    let style = null;
    let unit = null;
    let max = 160;
    let parts_ = {};
    const ind = () => ({ engine: icon('engine'), bulb: icon('bulb'), lock: icon('lock') });

    function analog() {
      const span = 270;
      const step = stepFor(max);
      const minor = step / 2;
      const svg = s('svg', { class: 'dial', viewBox: '0 0 236 236' });
      svg.append(s('defs', null, s('radialGradient', { id: 'dialbg', cx: '50%', cy: '42%', r: '62%' },
        s('stop', { offset: '0%', 'stop-color': 'rgb(28,28,38)', 'stop-opacity': '.86' }),
        s('stop', { offset: '100%', 'stop-color': 'rgb(6,6,10)', 'stop-opacity': '.82' }))));
      svg.append(s('circle', { class: 'disc', cx: C, cy: C, r: 114 }));
      svg.append(s('path', { class: 'arc-t', d: arc(96, 135, 405) }));
      const arcV = s('path', { class: 'arc-v', d: arc(96, 135, 405), pathLength: 100 });
      svg.append(arcV);
      for (let v = 0; v <= max + 0.001; v += minor) {
        const a = 135 + (span * v) / max;
        const major = Math.abs(v / step - Math.round(v / step)) < 0.001;
        const [x0, y0] = pt(major ? 84 : 88, a);
        const [x1, y1] = pt(92, a);
        svg.append(s('line', { class: `tk${major ? ' m' : ''}${v >= max * 0.82 ? ' red' : ''}`, x1: x0, y1: y0, x2: x1, y2: y1 }));
        if (major) {
          const [tx, ty] = pt(72, a);
          svg.append(s('text', { class: 'num', x: tx.toFixed(1), y: ty.toFixed(1) }, String(Math.round(v))));
        }
      }
      svg.append(s('path', { class: 'fuel-t', d: arc(106, 145, 215) }));
      const fuelV = s('path', { class: 'fuel-v', d: arc(106, 145, 215), pathLength: 100 });
      svg.append(fuelV);
      svg.append(s('path', { class: 'body-t', d: arc(106, 35, -35, 0) }));
      const bodyV = s('path', { class: 'body-v', d: arc(106, 35, -35, 0), pathLength: 100 });
      svg.append(bodyV);
      const needle = s('g', null, s('line', { class: 'needle', x1: C + 58, y1: C, x2: C + 91, y2: C }));
      svg.append(needle);
      const spd = s('text', { class: 'spd', x: C, y: C - 4 });
      const un = s('text', { class: 'unit', x: C, y: C + 30 }, unit === 'kmh' ? 'KM/H' : 'MPH');
      svg.append(spd, un);
      const icons = ind();
      const row = h('div', { class: 'vind' }, icons.engine, icons.bulb, icons.lock);
      const fuelIc = icon('fuel', 'vfuel');
      const bodyIc = icon('car', 'vbody');
      node.append(svg, row, fuelIc, bodyIc);
      return { kind: 'analog', arcV, fuelV, bodyV, needle, spd, icons, fuelIc, bodyIc, span };
    }

    function digital() {
      const spd = h('div', { class: 'spd disp' });
      const un = h('div', { class: 'unit' }, unit === 'kmh' ? 'KM/H' : 'MPH');
      const fbar = h('div', { class: 'fbar' }, h('i'));
      const icons = ind();
      const fuelIc = icon('fuel', 'fuelic');
      const panel = h('div', { class: 'dig' }, spd, un, h('div', { class: 'drow' }, fuelIc, fbar, h('div', { class: 'vind' }, icons.engine, icons.bulb, icons.lock)));
      node.append(panel);
      return { kind: 'digital', spd, fbar, icons, panel };
    }

    function build(st) {
      style = st.vehicle.style;
      unit = st.vehicle.unit;
      const dial = H.state.config.dial || {};
      max = Math.max(40, H.num(dial[unit], unit === 'kmh' ? 260 : 160));
      node.textContent = '';
      parts_ = style === 'digital' ? digital() : analog();
    }

    const self = {
      node,
      speed: 0,
      update(d, st) {
        const o = st.vehicle;
        const dial = H.state.config.dial || {};
        const wantMax = Math.max(40, H.num(dial[o.unit], o.unit === 'kmh' ? 260 : 160));
        if (o.style !== style || o.unit !== unit || wantMax !== max) build(st);
        const car = d.car && typeof d.car === 'object' ? d.car : null;
        if (!car || (!car.dr && !o.passenger && !H.state.menu && !H.state.editing)) return false;
        const k = o.unit === 'kmh' ? 3.6 : 2.236936;
        H.anim.target('speed', Math.max(0, H.num(car.s) * k));
        const fuel = H.num(car.f, -1);
        const p = parts_;
        p.icons.engine.classList.toggle('on', car.e === true);
        p.icons.bulb.classList.toggle('on', H.num(car.li) >= 1);
        p.icons.bulb.classList.toggle('warn', H.num(car.li) >= 2);
        p.icons.lock.classList.toggle('on', car.lk === true);
        if (p.kind === 'analog') {
          const showFuel = o.fuel && fuel >= 0;
          p.fuelV.style.strokeDashoffset = String(100 - H.clamp(fuel, 0, 100));
          p.fuelV.classList.toggle('low', fuel >= 0 && fuel < 15);
          for (const el of [p.fuelV, p.fuelIc, p.fuelV.previousSibling]) el.style.display = showFuel ? '' : 'none';
          p.fuelIc.classList.toggle('low', fuel >= 0 && fuel < 15);
          const body = H.num(car.b, -1);
          const showBody = body >= 0;
          p.bodyV.style.strokeDashoffset = String(100 - H.clamp(body, 0, 100));
          p.bodyV.classList.toggle('low', body >= 0 && body < 30);
          for (const el of [p.bodyV, p.bodyIc, p.bodyV.previousSibling]) el.style.display = showBody ? '' : 'none';
        } else {
          const showFuel = o.fuel && fuel >= 0;
          p.fbar.style.setProperty('--f', String(H.clamp(fuel, 0, 100)));
          p.fbar.classList.toggle('low', fuel >= 0 && fuel < 15);
          p.fbar.style.display = showFuel ? '' : 'none';
        }
        return true;
      },
      draw(v) {
        const p = parts_;
        if (!p.spd) return;
        speedText(p.spd, v);
        if (p.kind === 'analog') {
          const pct = H.clamp(v / max, 0, 1);
          p.needle.setAttribute('transform', `rotate(${(135 + p.span * pct).toFixed(2)} ${C} ${C})`);
          p.arcV.style.strokeDashoffset = String(100 - pct * 100);
        }
      },
    };
    return self;
  }

  // ---------------------------------------------------------------- ammo, info

  function buildAmmo() {
    const w = h('div', { class: 'w' });
    const c = h('span', { class: 'c' });
    const r = h('span', { class: 'r' });
    const node = h('div', { class: 'ammo disp sh-strong' }, w, h('div', { class: 'n' }, icon('bullet', 'drop'), c, r));
    return {
      node,
      update(d, st, side) {
        if (node.dataset.side !== side) node.dataset.side = side;
        const a = d.ammo && typeof d.ammo === 'object' ? d.ammo : null;
        if (!a || typeof a.c !== 'number') return false;
        text(w, a.w || '');
        w.hidden = !a.w;
        text(c, String(Math.max(0, Math.round(a.c))));
        c.classList.toggle('empty', a.c <= 0);
        text(r, typeof a.t === 'number' ? `/ ${Math.max(0, Math.round(a.t))}` : '');
        return true;
      },
    };
  }

  function buildInfo() {
    const id = h('span');
    const pl = h('span');
    const ping = h('span');
    const clk = h('span');
    const node = h('div', { class: 'info' }, id, pl, ping, clk);
    let key = '';
    return {
      node,
      update(d) {
        const k = JSON.stringify([d.id, d.pl, d.ping, d.clk]);
        if (k !== key) {
          key = k;
          id.replaceChildren(...(d.id !== undefined && d.id !== null ? [icon('user'), 'ID ', h('b', null, String(d.id))] : []));
          pl.replaceChildren(...(typeof d.pl === 'number' ? [icon('users'), h('b', null, String(d.pl)), ' online'] : []));
          ping.replaceChildren(...(typeof d.ping === 'number' ? [icon('wifi'), h('b', null, String(Math.round(d.ping))), ' ms'] : []));
          clk.replaceChildren(...(d.clk ? [icon('clock'), h('b', null, String(d.clk))] : []));
        }
        return true;
      },
    };
  }

  // ---------------------------------------------------------------- the whole HUD

  const BUILD = { money: buildMoney, job: buildJob, ammo: buildAmmo, status: buildStatus, location: buildLocation, vehicle: buildVehicle, compass: buildCompass, info: buildInfo };
  const els = {};
  H.els = els;
  for (const k of ORDER) {
    const part = BUILD[k]();
    const box = h('section', { class: 'el off', 'data-el': k }, part.node);
    els[k] = { ...part, box, has: false };
    root.append(box);
  }

  // Where an element stands, from the side it hangs on.
  H.place = function place(k) {
    const st = H.state.settings;
    const e = els[k];
    if (!st || !e) return;
    const p = st.elements[k];
    const b = e.box.style;
    b.left = b.right = b.top = b.bottom = '';
    if (p.ax === 'r') b.right = `${p.x * 100}vw`; else b.left = `${p.x * 100}vw`;
    if (p.ay === 'b') b.bottom = `${p.y * 100}vh`; else b.top = `${p.y * 100}vh`;
    b.translate = `${p.ax === 'c' ? '-50%' : '0'} ${p.ay === 'c' ? '-50%' : '0'}`;
    b.setProperty('--s', String(p.s));
    b.setProperty('--ox', { l: 'left', c: 'center', r: 'right' }[p.ax]);
    b.setProperty('--oy', { t: 'top', c: 'center', b: 'bottom' }[p.ay]);
    e.box.dataset.side = p.ax;
  };

  function shown() {
    const st = H.state.settings;
    const d = H.state.data;
    if (!st) return false;
    if (H.state.menu || H.state.editing) return d.paused !== true;
    if (!d.loaded || d.paused || d.ext || !st.visible) return false;
    if (st.cinema.on && st.cinema.hideHud) return false;
    if (st.follow === 'game' && d.gameHud !== true) return false;
    return true;
  }

  H.render = function render() {
    const st = H.state.settings;
    if (!st) return;
    const d = view();
    const on = shown();
    root.hidden = false;
    if (root.classList.contains('gone') === on) root.classList.toggle('gone', !on);
    for (const k of ORDER) {
      const e = els[k];
      const side = st.elements[k].ax;
      let has = false;
      try { has = e.update(d, st, side); } catch (err) { console.error(k, err); }
      e.has = has;
      const visible = has && (st.elements[k].on || H.state.editing);
      if (e.box.classList.contains('off') === visible) e.box.classList.toggle('off', !visible);
      const ghost = H.state.editing && !st.elements[k].on;
      if (e.box.classList.contains('ghost') !== ghost) e.box.classList.toggle('ghost', ghost);
    }
    H.anim.target('heading', H.num(d.hd));
    const bars = Boolean(st.cinema.on) && d.loaded === true && !H.state.menu && !H.state.editing;
    if (cinema.classList.contains('on') !== bars) cinema.classList.toggle('on', bars);
    prop(cinema, '--cin', `${st.cinema.size}vh`);
  };

  H.applyLook = function applyLook() {
    const st = H.state.settings;
    if (!st) return;
    const r = document.documentElement;
    r.dataset.font = st.font;
    r.style.setProperty('--gs', String(st.scale));
    r.style.setProperty('--accent', st.accent);
    root.style.setProperty('--op', String(st.opacity));
    for (const k of ORDER) H.place(k);
  };

  // ---------------------------------------------------------------- smooth motion

  // The game sends a few readings a second; the needle and the compass ease between them.
  const anim = { speed: { cur: 0, to: 0 }, heading: { cur: 0, to: 0 } };
  let raf = 0;
  let lastT = 0;
  function step(t) {
    raf = 0;
    const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0.016;
    lastT = t;
    let moving = false;
    const sp = anim.speed;
    const ds = sp.to - sp.cur;
    if (Math.abs(ds) > 0.05) { sp.cur += ds * Math.min(1, dt * 10); moving = true; } else sp.cur = sp.to;
    const hd = anim.heading;
    let dh = ((hd.to - hd.cur + 540) % 360) - 180;
    if (Math.abs(dh) > 0.05) { hd.cur = (hd.cur + dh * Math.min(1, dt * 12) + 360) % 360; moving = true; } else { hd.cur = hd.to; dh = 0; }
    if (els.vehicle.has) els.vehicle.draw(sp.cur);
    if (els.compass.has) els.compass.strip.style.transform = `translateX(calc(var(--u) * ${(-hd.cur * PX).toFixed(2)}))`;
    if (moving) raf = requestAnimationFrame(step); else lastT = 0;
  }
  H.anim = {
    target(k, v) {
      const a = anim[k];
      if (!a || !Number.isFinite(v)) return;
      a.to = k === 'heading' ? ((v % 360) + 360) % 360 : v;
      if (!raf) raf = requestAnimationFrame(step);
    },
  };

  H.listen('settings', () => { H.applyLook(); H.render(); });
  H.listen('data', () => H.render());
})();
