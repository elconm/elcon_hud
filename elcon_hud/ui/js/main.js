// elcon_hud: news from the Luau side, and the keys.
'use strict';

(() => {
  const H = window.H;

  function init(m) {
    const cfg = m.config && typeof m.config === 'object' ? m.config : {};
    H.state.config = {
      job: cfg.job || {},
      text: cfg.text || {},
      lock: H.list(cfg.lock),
      dial: cfg.dial || {},
    };
    if (cfg.job) {
      H.state.config.job.counts = cfg.job.counts || {};
    }
    H.state.defaults = m.defaults;
    H.state.currency = typeof m.currency === 'string' ? m.currency : '$';
    H.state.settings = H.merge(m.defaults, m.settings);
    H.applyLook();
    H.render();
    if (H.state.menu) H.menu.rebuild();
  }

  // Back out of whatever is on top: the colour picker, the editor, the menu.
  function back() {
    if (H.menu.picking()) H.menu.closePicker();
    else if (H.state.editing) H.editor.stop(false);
    else if (H.state.menu) H.menu.close(true);
  }

  // Keys the page may not get itself: the Luau side reads them and hands them over. A page
  // that has the keyboard gets the same keys itself, so those are used once.
  let ownKeys = 0;
  function typed(m) {
    if (performance.now() - ownKeys < 400) return;
    const text = typeof m.text === 'string' ? m.text : '';
    if (text.includes('\u001b')) back();
    for (const key of H.list(m.keys)) H.editor.nudge(key, m.shift === true);
  }

  const routes = {
    init,
    data(m) {
      if (m.d && typeof m.d === 'object') Object.assign(H.state.data, m.d);
      H.emit('data');
    },
    settings(m) {
      if (!H.state.defaults) return;
      H.state.settings = H.merge(H.state.defaults, m.settings);
      H.emit('settings', '*');
    },
    menu(m) {
      if (m.open) H.menu.open(m.edit === true);
      else H.menu.close(false);
    },
    typed,
  };

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (!m || typeof m !== 'object' || typeof m.action !== 'string') return;
    const fn = routes[m.action];
    if (!fn) return;
    try { fn(m); } catch (err) { console.error(m.action, err); }
  });

  window.addEventListener('keydown', (e) => {
    ownKeys = performance.now();
    if (e.key === 'Escape') { e.preventDefault(); back(); return; }
    const key = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
    if (key && H.editor.nudge(key, e.shiftKey)) e.preventDefault();
  });

  H.post('ready');
})();
