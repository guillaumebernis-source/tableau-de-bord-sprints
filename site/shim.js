// Petit moteur qui remplace l'environnement des tableaux de bord Claude :
// charge les fichiers de data/, calcule les indicateurs (dash.calc) et dessine (dash.draw).
(function () {
  const SOURCES = ['sprint_en_cours', 'burndown', 'historique', 'amelio_tickets', 'amelio_sprints', 'sprint_type'];
  const store = {};
  SOURCES.forEach((id) => { store[id] = { status: 'loading', data: [] }; });
  const calcs = {};
  const draws = {};
  const onData = [];

  function dataOf(id) {
    if (store[id]) {
      const d = store[id];
      return { ...d, columns: d.data && d.data[0] ? Object.keys(d.data[0]) : [] };
    }
    const c = calcs[id];
    if (!c) return { status: 'missing', data: [] };
    if (c.cache) return c.cache;
    const ins = c.inputs.map(dataOf);
    const bad = ins.find((d) => d.status !== 'ok');
    if (bad) return { status: bad.status, data: null };
    try {
      c.cache = { status: 'ok', data: c.fn(...ins.map((d) => d.data)) };
    } catch (e) {
      console.error('calc', id, e);
      c.cache = { status: 'error', data: null, message: String(e) };
    }
    return c.cache;
  }

  window.dash = {
    data: dataOf,
    calc(id, opts) { calcs[id] = { ...opts, cache: null }; },
    loader() {},
    draw(name, fn) { draws[name] = fn; },
    onData(fn) { onData.push(fn); },
    colors: ['#2f6fd6', '#e8833a', '#2fa37a', '#9b59b6', '#d6455a', '#8c8c8c'],
    setLink(id) { try { history.replaceState(null, '', '#' + id); } catch (e) { /* ignore */ } },
    params: () => ({}),
    setParams() {},
    resetParams() {},
    refresh() {},
  };

  const visible = (el) => !el.closest('[hidden]');

  function runAll() {
    Object.values(calcs).forEach((c) => { c.cache = null; });
    onData.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    Object.entries(draws).forEach(([name, fn]) => {
      document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
        if (!visible(el)) return;
        try { fn(el); } catch (e) { console.error('draw', name, e); }
      });
    });
  }

  async function load() {
    await Promise.all(SOURCES.map(async (id) => {
      try {
        const r = await fetch(`data/${id}.json`, { cache: 'no-cache' });
        if (!r.ok) throw new Error(r.status);
        const j = await r.json();
        store[id] = { status: 'ok', data: Array.isArray(j) ? j : j.rows || [] };
      } catch (e) {
        store[id] = { status: 'error', data: [], message: 'Chargement impossible' };
      }
    }));
    try {
      const meta = await (await fetch('data/meta.json', { cache: 'no-cache' })).json();
      const el = document.getElementById('maj');
      if (el && meta.updated_at) {
        el.textContent = 'Données mises à jour le ' + new Date(meta.updated_at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' }) + ', depuis le projet GitHub « Immersion Facilitée ».';
      }
    } catch (e) { /* pas de date */ }
    runAll();
  }

  document.addEventListener('DOMContentLoaded', () => {
    runAll();
    load();
    const obs = new MutationObserver(() => runAll());
    document.querySelectorAll('.sd-panel').forEach((p) => obs.observe(p, { attributes: true, attributeFilter: ['hidden'] }));
    let t;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(runAll, 150); });
  });
})();
