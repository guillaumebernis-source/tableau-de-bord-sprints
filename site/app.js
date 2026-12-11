// ---- Réglages modifiables -------------------------------------------------

// Cibles de la politique de remplissage, en % (repère sur les barres de l'onglet « Constitution sprint »).
window.stGoals = {
  roadmap: { min: 40, max: 40 },
  amelioration_continue: { min: 20, max: 20 },
  tech: { min: 20, max: 20 },
  bug: { min: 5, max: 10 },
  imprevus: { min: 10, max: 10 },
  securite: { min: 2, max: 2 },
};

// Coefficients d'effort par type de ticket (vue « temps »).
window.stCoefs = {
  roadmap: 2,
  amelioration_continue: 1,
  tech: 0.8,
  bug: 0.5,
  securite: 1,
  autre: 1,
};

// ---- Outils communs --------------------------------------------------------

window.sdTeams = [
  { key: 'convention', name: 'Convention' },
  { key: 'recherche', name: 'Recherche' },
  { key: 'convention_recherche', name: 'Convention / Recherche' },
];
window.sdStatusOrder = ['Vrac', 'À clarifier', 'À analyser dev & bizdev', 'Prêt à concevoir', 'En cours de conception', 'Prêt à groomer', 'Prêt à développer', 'En développement', 'Ready for review', 'En staging', 'En production', 'Monitoring Déploiement', 'Sans statut'];
window.sdFmtDay = d3.utcFormat('%d/%m');
window.sdParse = d3.utcParse('%Y-%m-%d');
window.sdLocale = d3.timeFormatLocale({
  dateTime: '%A %e %B %Y à %X', date: '%d/%m/%Y', time: '%H:%M:%S', periods: ['', ''],
  days: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  shortDays: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
  months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  shortMonths: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
});
window.sdFmtLong = window.sdLocale.utcFormat('%-d %B');
window.sdFmtShort = window.sdLocale.utcFormat('%-d %b');
window.sdNum = (v) => (v == null || Number.isNaN(+v) ? '—' : d3.format(',')(+v).replace(/,/g, ' '));
window.sdTip = (host) => {
  let tip = host.querySelector('.sd-tip');
  if (!tip) { tip = document.createElement('div'); tip.className = 'sd-tip'; tip.hidden = true; host.appendChild(tip); }
  return {
    show(html, x, y) {
      tip.replaceChildren();
      html.forEach(([label, value], i) => {
        const line = document.createElement(i === 0 ? 'strong' : 'div');
        if (i === 0) line.textContent = label;
        else { const s = document.createElement('span'); s.textContent = label + ' : '; line.append(s, document.createTextNode(value)); }
        tip.appendChild(line);
      });
      tip.hidden = false;
      const w = host.clientWidth, tw = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(w - tw, x + 12)) + 'px';
      tip.style.top = Math.max(0, y - tip.offsetHeight - 8) + 'px';
    },
    hide() { tip.hidden = true; },
  };
};

// ---- Calculs : sprint en cours et historique ------------------------------

dash.calc('kpis', {
  inputs: ['sprint_en_cours'],
  fn: (tickets) => {
    const sum = (f) => d3.sum(tickets, (t) => +t[f]);
    return [{
      sprint: tickets[0] ? tickets[0].sprint : null,
      debut_sprint: tickets[0] ? tickets[0].debut_sprint : null,
      fin_sprint: tickets[0] ? tickets[0].fin_sprint : null,
      tickets: tickets.length,
      faits: sum('fait'),
      restants: tickets.length - sum('fait'),
      au_lancement: sum('au_lancement'),
      ajoutes_en_cours: tickets.length - sum('au_lancement'),
      sprint_goal: sum('sprint_goal'),
      sprint_goal_faits: tickets.filter((t) => +t.sprint_goal && +t.fait).length,
      intrusions: sum('intrusion'),
      bugs: sum('bug'),
      bonus: sum('bonus'),
    }];
  },
});

dash.calc('statut_equipe', {
  inputs: ['sprint_en_cours'],
  fn: (tickets) => {
    const teams = [['convention', 'Convention'], ['recherche', 'Recherche'], ['convention_recherche', 'Convention / Recherche']];
    const order = sdStatusOrder;
    const present = new Set(tickets.map((t) => t.statut));
    const statuses = order.filter((s) => present.has(s)).concat([...present].filter((s) => !order.includes(s)));
    const row = (label, subset) => {
      const r = { statut: label, total: subset.length };
      teams.forEach(([key, name]) => { r[key] = subset.filter((t) => t.equipe === name).length; });
      return r;
    };
    return statuses.map((s) => row(s, tickets.filter((t) => t.statut === s))).concat([row('Total', tickets)]);
  },
});

dash.calc('historique_sprint', {
  inputs: ['historique'],
  fn: (rows) => d3.groups(rows, (r) => r.sprint).map(([sprint, rs]) => ({
    sprint,
    debut: rs[0].debut,
    tickets: d3.sum(rs, (r) => +r.tickets),
    faits: d3.sum(rs, (r) => +r.faits),
    au_lancement: d3.sum(rs, (r) => +r.au_lancement),
    ajoutes_en_cours: d3.sum(rs, (r) => +r.ajoutes_en_cours),
  })).sort((a, b) => d3.ascending(a.debut, b.debut)),
});

dash.calc('moyenne_historique', {
  inputs: ['historique_sprint'],
  fn: (sprints) => {
    const mean1 = (f) => (sprints.length ? Math.round(10 * d3.mean(sprints, (s) => +s[f])) / 10 : null);
    return [{
      moyenne_faits: sprints.length ? Math.round(d3.mean(sprints, (s) => s.faits)) : null,
      moyenne_au_lancement: mean1('au_lancement'),
      moyenne_ajoutes_en_cours: mean1('ajoutes_en_cours'),
    }];
  },
});

// ---- Dessins : sprint en cours et historique ------------------------------

document.querySelectorAll('[data-swatch]').forEach((el) => {
  const c = dash.colors[+el.dataset.swatch];
  if (el.classList.contains('sd-sw-line')) el.style.borderTopColor = c; else el.style.background = c;
});

const kpiValue = (el) => {
  const d = dash.data(el.dataset.source);
  if (d.status !== 'ok' || !d.data || !d.data[0]) return { status: d.status, value: null };
  return { status: d.status, value: d.data[0][el.dataset.kpi] };
};

dash.draw('kpi', (el) => {
  const { status, value } = kpiValue(el);
  if (status === 'loading') return;
  el.classList.remove('dash-skeleton');
  el.textContent = status === 'ok' ? sdNum(value) : '—';
});

dash.draw('kpiText', (el) => {
  const { status, value } = kpiValue(el);
  if (status !== 'ok') { el.textContent = '—'; return; }
  el.textContent = typeof value === 'number' ? sdNum(value) : (value ?? '—');
});

dash.draw('sprintDates', (el) => {
  const d = dash.data('kpis');
  const k = d.status === 'ok' && d.data && d.data[0];
  if (!k || !k.debut_sprint) { el.textContent = '—'; return; }
  el.textContent = `du ${sdFmtLong(sdParse(k.debut_sprint))} au ${sdFmtLong(sdParse(k.fin_sprint))}`;
});

dash.draw('statusTable', (tbody) => {
  const d = dash.data('statut_equipe');
  tbody.replaceChildren();
  if (d.status !== 'ok') {
    if (d.status === 'error') { const tr = tbody.insertRow(); const td = tr.insertCell(); td.colSpan = 5; td.className = 'sd-err sd-left'; td.textContent = 'Impossible de charger les tickets du sprint.'; }
    return;
  }
  const body = d.data.filter((r) => r.statut !== 'Total');
  const max = d3.max(body, (r) => d3.max(sdTeams, (t) => r[t.key])) || 1;
  d.data.forEach((r) => {
    const tr = tbody.insertRow();
    if (r.statut === 'Total') tr.className = 'sd-total';
    tr.insertCell().textContent = r.statut;
    sdTeams.forEach((t) => {
      const td = tr.insertCell();
      const v = r[t.key];
      if (r.statut !== 'Total' && v > 0) {
        const chip = document.createElement('span');
        chip.className = 'sd-heat';
        chip.style.background = `color-mix(in srgb, ${dash.colors[0]} ${Math.round(8 + 42 * v / max)}%, transparent)`;
        chip.textContent = sdNum(v);
        td.appendChild(chip);
      } else {
        td.textContent = sdNum(v);
        if (!v) td.classList.add('sd-zero');
      }
    });
    tr.insertCell().textContent = sdNum(r.total);
  });
});

dash.draw('ticketTable', (tbody) => {
  const d = dash.data('sprint_en_cours');
  tbody.replaceChildren();
  if (d.status !== 'ok') {
    if (d.status === 'error') { const tr = tbody.insertRow(); const td = tr.insertCell(); td.colSpan = 7; td.className = 'sd-err sd-left'; td.textContent = 'Impossible de charger les tickets du sprint.'; }
    return;
  }
  const rank = (s) => { const i = sdStatusOrder.indexOf(s); return i < 0 ? 99 : i; };
  const rows = d.data.slice().sort((a, b) => d3.ascending(rank(a.statut), rank(b.statut)) || d3.ascending(+a.numero, +b.numero));
  rows.forEach((r) => {
    const tr = tbody.insertRow();
    tr.insertCell().textContent = String(r.numero);
    const title = tr.insertCell();
    title.className = 'sd-left sd-wrap';
    if (typeof r.url === 'string' && /^https?:\/\//.test(r.url)) {
      const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.titre; title.appendChild(a);
    } else title.textContent = r.titre;
    [r.statut, r.equipe, r.type].forEach((v) => { const td = tr.insertCell(); td.className = 'sd-left'; td.textContent = v; });
    const labels = tr.insertCell(); labels.className = 'sd-left';
    (r.marqueurs ? String(r.marqueurs).split(', ') : []).forEach((l) => { const c = document.createElement('span'); c.className = 'sd-chip'; c.textContent = l; labels.appendChild(c); });
    const entered = tr.insertCell(); entered.className = 'sd-left';
    entered.textContent = +r.au_lancement ? 'Au lancement' : `Le ${sdFmtShort(sdParse(r.entre_le))}`;
  });
});

dash.draw('historyTable', (tbody) => {
  const d = dash.data('historique');
  tbody.replaceChildren();
  if (d.status !== 'ok') {
    if (d.status === 'error') { const tr = tbody.insertRow(); const td = tr.insertCell(); td.colSpan = 6; td.className = 'sd-err sd-left'; td.textContent = "Impossible de charger l'historique."; }
    return;
  }
  const teamRank = (e) => { const i = sdTeams.findIndex((t) => t.name === e); return i < 0 ? 99 : i; };
  d.data.slice().sort((a, b) => d3.descending(a.debut, b.debut) || d3.ascending(teamRank(a.equipe), teamRank(b.equipe))).forEach((r) => {
    const tr = tbody.insertRow();
    tr.insertCell().textContent = r.sprint;
    const team = tr.insertCell(); team.className = 'sd-left'; team.textContent = r.equipe;
    ['tickets', 'faits', 'au_lancement', 'ajoutes_en_cours'].forEach((f) => { tr.insertCell().textContent = sdNum(r[f]); });
  });
});

const sdEmptyMsg = (el, status, msg) => {
  el.replaceChildren();
  if (status === 'error') { const p = document.createElement('p'); p.className = 'sd-err'; p.textContent = msg; el.appendChild(p); }
  else { el.textContent = '—'; }
};

const sdMeasure = (svg, texts) => {
  const t = svg.append('text').style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'var(--font-anthropic-sans)');
  const w = d3.max(texts, (s) => { t.text(s); return t.node().getComputedTextLength(); }) || 0;
  t.remove();
  return w;
};

dash.draw('burndown', (el) => {
  const d = dash.data('burndown');
  if (d.status !== 'ok' || !d.data.length) { sdEmptyMsg(el, d.status, 'Impossible de charger le burndown.'); return; }
  el.replaceChildren();
  const rows = d.data.map((r) => ({ ...r, date: sdParse(r.jour) }));
  const actual = rows.filter((r) => r.restants != null);
  const W = Math.max(280, el.clientWidth), H = 280;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
    .attr('role', 'img').attr('aria-label', 'Burndown du sprint : tickets restants, périmètre et ligne idéale par jour');
  const yMax = d3.max(rows, (r) => Math.max(r.perimetre ?? 0, r.ideal ?? 0, r.restants ?? 0)) || 1;
  const y = d3.scaleLinear().domain([0, yMax]).nice();
  const left = sdMeasure(svg, y.ticks(5).map(String)) + 10;
  const m = { top: 12, right: 14, bottom: 26, left };
  y.range([H - m.bottom, m.top]);
  const x = d3.scaleUtc().domain(d3.extent(rows, (r) => r.date)).range([m.left, W - m.right]);
  const tickEvery = W < 480 ? 3 : W < 720 ? 2 : 1;
  svg.append('g').attr('transform', `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).tickValues(rows.filter((_, i) => i % tickEvery === 0).map((r) => r.date)).tickFormat(sdFmtDay).tickSizeOuter(0));
  svg.append('g').attr('transform', `translate(${m.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.left - m.right)).tickFormat(d3.format('d')))
    .call((g) => g.select('.domain').remove())
    .call((g) => g.selectAll('.tick line').style('stroke', 'var(--cds-chart-grid)'));
  const line = (f) => d3.line().defined((r) => r[f] != null).x((r) => x(r.date)).y((r) => y(r[f]));
  svg.append('path').datum(rows).attr('fill', 'none').style('stroke', 'var(--cds-chart-reference)').attr('stroke-width', 1.5).attr('stroke-dasharray', '5 4').attr('d', line('ideal'));
  svg.append('path').datum(actual).attr('fill', 'none').style('stroke', dash.colors[1]).attr('stroke-width', 1.5).attr('d', line('perimetre'));
  svg.append('path').datum(actual).attr('fill', 'none').style('stroke', dash.colors[0]).attr('stroke-width', 2.5).attr('d', line('restants'));
  svg.append('g').selectAll('circle').data(actual).join('circle').attr('r', 3).attr('cx', (r) => x(r.date)).attr('cy', (r) => y(r.restants)).style('fill', dash.colors[0]);
  const last = actual[actual.length - 1];
  if (last) {
    svg.append('text').attr('x', x(last.date) - 6).attr('y', y(last.restants) - 8).attr('text-anchor', 'end')
      .style('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--color-fg)').style('font-weight', 'var(--cds-font-weight-medium)')
      .text(`${last.restants} restants`);
  }
  const tip = sdTip(el);
  const rule = svg.append('line').attr('y1', m.top).attr('y2', H - m.bottom).style('stroke', 'var(--cds-chart-axis)').attr('visibility', 'hidden');
  svg.append('rect').attr('x', m.left).attr('y', m.top).attr('width', W - m.left - m.right).attr('height', H - m.top - m.bottom).attr('fill', 'transparent')
    .on('pointermove', (ev) => {
      const [px] = d3.pointer(ev);
      const scale = el.clientWidth / W;
      const r = rows[d3.minIndex(rows, (rr) => Math.abs(x(rr.date) - px))];
      rule.attr('x1', x(r.date)).attr('x2', x(r.date)).attr('visibility', 'visible');
      const lines = [[sdFmtLong(r.date)]];
      if (r.restants != null) lines.push(['Restants', sdNum(r.restants)], ['Faits', sdNum(r.faits)], ['Périmètre', sdNum(r.perimetre)]);
      lines.push(['Idéal', d3.format('.1f')(r.ideal).replace('.', ',')]);
      tip.show(lines, x(r.date) * scale, y(r.restants ?? r.ideal) * scale);
    })
    .on('pointerleave', () => { rule.attr('visibility', 'hidden'); tip.hide(); });
});

const sdStackedBars = (el, rows, keys, colors, labelFor, ariaLabel) => {
  el.replaceChildren();
  const W = Math.max(260, el.clientWidth), H = 260;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', ariaLabel);
  const totals = rows.map((r) => d3.sum(keys, (k) => +r[k.key] || 0));
  const y = d3.scaleLinear().domain([0, d3.max(totals) || 1]).nice();
  const left = sdMeasure(svg, y.ticks(5).map(String)) + 10;
  const m = { top: 18, right: 8, bottom: 26, left };
  y.range([H - m.bottom, m.top]);
  const x = d3.scaleBand().domain(rows.map((r) => r.sprint)).range([m.left, W - m.right]).padding(0.3);
  const shortName = x.bandwidth() < 56;
  svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).tickSizeOuter(0).tickFormat((s) => shortName ? s.replace('Sprint ', 'S') : s));
  svg.append('g').attr('transform', `translate(${m.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.left - m.right)).tickFormat(d3.format('d')))
    .call((g) => g.select('.domain').remove())
    .call((g) => g.selectAll('.tick line').style('stroke', 'var(--cds-chart-grid)'));
  const stack = d3.stack().keys(keys.map((k) => k.key)).value((r, k) => +r[k] || 0)(rows);
  const tip = sdTip(el);
  stack.forEach((layer, li) => {
    svg.append('g').selectAll('rect').data(layer).join('rect')
      .attr('x', (s) => x(s.data.sprint)).attr('width', x.bandwidth())
      .attr('y', (s) => y(s[1])).attr('height', (s) => Math.max(0, y(s[0]) - y(s[1]) - (s[1] > s[0] ? 1 : 0)))
      .style('fill', colors[li]);
  });
  svg.append('g').selectAll('text').data(rows).join('text')
    .attr('x', (r) => x(r.sprint) + x.bandwidth() / 2).attr('y', (r, i) => y(totals[i]) - 5).attr('text-anchor', 'middle')
    .style('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--color-fg)').style('font-variant-numeric', 'tabular-nums')
    .text((r, i) => totals[i]);
  svg.append('g').selectAll('rect').data(rows).join('rect')
    .attr('x', (r) => x(r.sprint) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', m.top).attr('height', H - m.top - m.bottom).attr('fill', 'transparent')
    .on('pointermove', (ev, r) => {
      const scale = el.clientWidth / W;
      tip.show([[labelFor(r)], ...keys.map((k) => [k.name, sdNum(r[k.key] || 0)])], (x(r.sprint) + x.bandwidth()) * scale, d3.pointer(ev)[1] * scale);
    })
    .on('pointerleave', () => tip.hide());
};

dash.draw('doneByTeam', (el) => {
  const d = dash.data('historique');
  const s = dash.data('historique_sprint');
  if (d.status !== 'ok' || s.status !== 'ok' || !d.data.length) { sdEmptyMsg(el, d.status === 'error' ? 'error' : s.status, "Impossible de charger l'historique."); return; }
  const rows = s.data.map((sp) => {
    const r = { sprint: sp.sprint, debut: sp.debut };
    sdTeams.forEach((t) => { r[t.key] = d3.sum(d.data.filter((x) => x.sprint === sp.sprint && x.equipe === t.name), (x) => +x.faits); });
    return r;
  });
  sdStackedBars(el, rows, sdTeams, [dash.colors[0], dash.colors[1], dash.colors[2]],
    (r) => `${r.sprint} · début le ${sdFmtShort(sdParse(r.debut))}`, 'Tickets faits par sprint, empilés par équipe, sur les 5 derniers sprints');
});

dash.draw('launchVsAdded', (el) => {
  const s = dash.data('historique_sprint');
  if (s.status !== 'ok' || !s.data.length) { sdEmptyMsg(el, s.status, "Impossible de charger l'historique."); return; }
  el.replaceChildren();
  const a = dash.data('moyenne_historique');
  const avg = a.status === 'ok' && a.data && a.data[0] ? a.data[0] : {};
  const rows = s.data;
  const fmt1 = (v) => d3.format('.1f')(+v).replace('.', ',');
  const keys = [
    { key: 'au_lancement', name: 'Au lancement', color: dash.colors[0], avg: avg.moyenne_au_lancement },
    { key: 'ajoutes_en_cours', name: 'Ajoutés en cours', color: dash.colors[3], avg: avg.moyenne_ajoutes_en_cours },
  ];
  const W = Math.max(260, el.clientWidth), H = 260;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img')
    .attr('aria-label', 'Tickets ajoutés au lancement et en cours de sprint, côte à côte pour chaque sprint, avec la moyenne de chacun en pointillés');
  const yMax = d3.max([...rows.flatMap((r) => keys.map((k) => +r[k.key] || 0)), ...keys.map((k) => +k.avg || 0)]) || 1;
  const y = d3.scaleLinear().domain([0, yMax]).nice();
  const avgLabels = keys.filter((k) => k.avg != null).map((k) => `moy. ${fmt1(k.avg)}`);
  const left = sdMeasure(svg, y.ticks(5).map(String)) + 10;
  const right = (avgLabels.length ? sdMeasure(svg, avgLabels) : 0) + 10;
  const m = { top: 16, right, bottom: 26, left };
  y.range([H - m.bottom, m.top]);
  const x0 = d3.scaleBand().domain(rows.map((r) => r.sprint)).range([m.left, W - m.right]).padding(0.25);
  const x1 = d3.scaleBand().domain(keys.map((k) => k.key)).range([0, x0.bandwidth()]).padding(0.08);
  const shortName = x0.bandwidth() < 56;
  svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x0).tickSizeOuter(0).tickFormat((t) => shortName ? t.replace('Sprint ', 'S') : t));
  svg.append('g').attr('transform', `translate(${m.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.left - m.right)).tickFormat(d3.format('d')))
    .call((g) => g.select('.domain').remove())
    .call((g) => g.selectAll('.tick line').style('stroke', 'var(--cds-chart-grid)'));
  const groups = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => `translate(${x0(r.sprint)},0)`);
  keys.forEach((k) => {
    groups.append('rect').attr('x', x1(k.key)).attr('width', x1.bandwidth())
      .attr('y', (r) => y(+r[k.key] || 0)).attr('height', (r) => Math.max(0, y(0) - y(+r[k.key] || 0)))
      .style('fill', k.color);
    if (x1.bandwidth() >= 14) {
      groups.append('text').attr('x', x1(k.key) + x1.bandwidth() / 2).attr('y', (r) => y(+r[k.key] || 0) - 4).attr('text-anchor', 'middle')
        .style('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--color-fg)').style('font-variant-numeric', 'tabular-nums')
        .text((r) => sdNum(r[k.key]));
    }
  });
  keys.filter((k) => k.avg != null).forEach((k) => {
    svg.append('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', y(k.avg)).attr('y2', y(k.avg))
      .style('stroke', k.color).attr('stroke-width', 2).attr('stroke-dasharray', '6 4');
    svg.append('text').attr('x', W - m.right + 6).attr('y', y(k.avg)).attr('dy', '0.35em')
      .style('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--color-fg)').style('font-variant-numeric', 'tabular-nums')
      .text(`moy. ${fmt1(k.avg)}`);
  });
  const tip = sdTip(el);
  svg.append('g').selectAll('rect').data(rows).join('rect')
    .attr('x', (r) => x0(r.sprint) - x0.step() * x0.paddingInner() / 2).attr('width', x0.step()).attr('y', m.top).attr('height', H - m.top - m.bottom).attr('fill', 'transparent')
    .on('pointermove', (ev, r) => {
      const scale = el.clientWidth / W;
      tip.show([
        [`${r.sprint} · début le ${sdFmtShort(sdParse(r.debut))}`],
        ...keys.map((k) => [k.name, sdNum(r[k.key] || 0)]),
        ...keys.filter((k) => k.avg != null).map((k) => [`Moyenne ${k.name.toLowerCase()}`, fmt1(k.avg)]),
      ], (x0(r.sprint) + x0.bandwidth()) * scale, d3.pointer(ev)[1] * scale);
    })
    .on('pointerleave', () => tip.hide());
});

// ---- Amelio Bizdev ----------------------------------------------------------

dash.calc('amelio_kpis', {
  inputs: ['amelio_tickets', 'amelio_sprints'],
  fn: (tickets, sprints) => [{
    moyenne_par_sprint: sprints.length ? Math.round(10 * d3.mean(sprints, (s) => +s.tickets_amelio)) / 10 : null,
    nb_sprints: sprints.length,
    faits_depuis_janvier: d3.sum(tickets, (t) => +t.fait_depuis_janvier),
    total: tickets.length,
    ouverts: tickets.filter((t) => t.etat === 'Ouvert').length,
  }],
});

dash.calc('amelio_statuts', {
  inputs: ['amelio_tickets'],
  fn: (tickets) => {
    const order = sdStatusOrder;
    const counts = d3.rollup(tickets, (v) => v.length, (t) => t.statut);
    const statuses = order.filter((s) => counts.has(s)).concat([...counts.keys()].filter((s) => !order.includes(s)));
    return statuses.map((statut) => ({ statut, tickets: counts.get(statut) }));
  },
});

const sdFmtNum = (v) => (v == null || Number.isNaN(+v) ? '—' : Number.isInteger(+v) ? sdNum(v) : d3.format('.1f')(+v).replace('.', ','));
const sdAmelioValue = (el) => {
  const d = dash.data(el.dataset.source);
  if (d.status !== 'ok' || !d.data || !d.data[0]) return { status: d.status, value: null };
  return { status: d.status, value: d.data[0][el.dataset.kpi] };
};

dash.draw('amelioKpi', (el) => {
  const { status, value } = sdAmelioValue(el);
  if (status === 'loading') return;
  el.classList.remove('dash-skeleton');
  el.textContent = status === 'ok' ? sdFmtNum(value) : '—';
});

dash.draw('amelioText', (el) => {
  const { status, value } = sdAmelioValue(el);
  el.textContent = status === 'ok' ? sdFmtNum(value) : '—';
});

dash.draw('amelioStatus', (el) => {
  const d = dash.data('amelio_statuts');
  if (d.status !== 'ok' || !d.data.length) { sdEmptyMsg(el, d.status, 'Impossible de charger les tickets Amelio Bizdev.'); return; }
  el.replaceChildren();
  const rows = d.data;
  const W = Math.max(260, el.clientWidth), rowH = 26, m = { top: 4, right: 36, bottom: 4 };
  const H = m.top + m.bottom + rowH * rows.length;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
    .attr('role', 'img').attr('aria-label', 'Nombre de tickets Amelio Bizdev pour chaque statut');
  m.left = Math.min(W * 0.55, sdMeasure(svg, rows.map((r) => r.statut)) + 12);
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => +r.tickets) || 1]).range([m.left, W - m.right]);
  const y = d3.scaleBand().domain(rows.map((r) => r.statut)).range([m.top, H - m.bottom]).padding(0.25);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => `translate(0,${y(r.statut)})`);
  g.append('text').attr('x', m.left - 8).attr('y', y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'end')
    .style('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--cds-text-secondary)').text((r) => r.statut);
  g.append('rect').attr('x', m.left).attr('height', y.bandwidth()).attr('width', (r) => Math.max(1, x(+r.tickets) - m.left)).attr('rx', 2)
    .style('fill', dash.colors[0]);
  g.append('text').attr('x', (r) => x(+r.tickets) + 6).attr('y', y.bandwidth() / 2).attr('dy', '0.35em')
    .style('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--color-fg)').style('font-variant-numeric', 'tabular-nums')
    .text((r) => sdNum(r.tickets));
});

dash.draw('amelioSprints', (el) => {
  const d = dash.data('amelio_sprints');
  const k = dash.data('amelio_kpis');
  if (d.status !== 'ok' || !d.data.length) { sdEmptyMsg(el, d.status, 'Impossible de charger les sprints.'); return; }
  el.replaceChildren();
  const rows = d.data;
  const avg = k.status === 'ok' && k.data && k.data[0] ? k.data[0].moyenne_par_sprint : null;
  const W = Math.max(260, el.clientWidth), H = 260;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
    .attr('role', 'img').attr('aria-label', 'Nombre de tickets Amelio Bizdev par sprint depuis janvier, avec la moyenne');
  const y = d3.scaleLinear().domain([0, Math.max(d3.max(rows, (r) => +r.tickets_amelio) || 1, avg || 0)]).nice();
  const left = sdMeasure(svg, y.ticks(5).map(String)) + 10;
  const m = { top: 14, right: 8, bottom: 26, left };
  y.range([H - m.bottom, m.top]);
  const x = d3.scaleBand().domain(rows.map((r) => r.sprint)).range([m.left, W - m.right]).padding(0.2);
  const label = (s) => s.replace('Sprint ', x.bandwidth() < 40 ? '' : 'S');
  const every = Math.ceil(28 / Math.max(1, x.step()));
  svg.append('g').attr('transform', `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).tickSizeOuter(0).tickValues(rows.map((r) => r.sprint).filter((_, i) => i % every === 0)).tickFormat(label));
  svg.append('g').attr('transform', `translate(${m.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.left - m.right)).tickFormat(d3.format('d')))
    .call((g) => g.select('.domain').remove())
    .call((g) => g.selectAll('.tick line').style('stroke', 'var(--cds-chart-grid)'));
  svg.append('g').selectAll('rect').data(rows).join('rect')
    .attr('x', (r) => x(r.sprint)).attr('width', x.bandwidth())
    .attr('y', (r) => y(+r.tickets_amelio)).attr('height', (r) => Math.max(0, y(0) - y(+r.tickets_amelio)))
    .style('fill', dash.colors[0]);
  if (avg != null) {
    svg.append('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', y(avg)).attr('y2', y(avg))
      .style('stroke', 'var(--cds-chart-reference)').attr('stroke-width', 1.5).attr('stroke-dasharray', '5 4');
    svg.append('text').attr('x', W - m.right).attr('y', y(avg) - 5).attr('text-anchor', 'end')
      .style('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--color-fg)')
      .text(`moyenne ${sdFmtNum(avg)}`);
  }
  const tip = sdTip(el);
  svg.append('g').selectAll('rect').data(rows).join('rect')
    .attr('x', (r) => x(r.sprint) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', m.top).attr('height', H - m.top - m.bottom).attr('fill', 'transparent')
    .on('pointermove', (ev, r) => {
      const scale = el.clientWidth / W;
      tip.show([[`${r.sprint} · du ${sdFmtShort(sdParse(r.debut))} au ${sdFmtShort(sdParse(r.fin))}`], ['Tickets Amelio Bizdev', sdNum(r.tickets_amelio)]],
        (x(r.sprint) + x.bandwidth()) * scale, d3.pointer(ev)[1] * scale);
    })
    .on('pointerleave', () => tip.hide());
});

dash.draw('amelioTable', (tbody) => {
  const d = dash.data('amelio_tickets');
  tbody.replaceChildren();
  if (d.status !== 'ok') {
    if (d.status === 'error') { const tr = tbody.insertRow(); const td = tr.insertCell(); td.colSpan = 6; td.className = 'sd-err sd-left'; td.textContent = 'Impossible de charger les tickets Amelio Bizdev.'; }
    return;
  }
  const rank = (s) => { const i = sdStatusOrder.indexOf(s); return i < 0 ? 99 : i; };
  d.data.slice().sort((a, b) => d3.ascending(rank(a.statut), rank(b.statut)) || d3.descending(+a.numero, +b.numero)).forEach((r) => {
    const tr = tbody.insertRow();
    tr.insertCell().textContent = String(r.numero);
    const title = tr.insertCell();
    title.className = 'sd-left sd-wrap';
    if (typeof r.url === 'string' && /^https?:\/\//.test(r.url)) {
      const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.titre; title.appendChild(a);
    } else title.textContent = r.titre;
    [r.statut, r.etat, r.sprint].forEach((v) => { const td = tr.insertCell(); td.className = 'sd-left'; td.textContent = v; });
    const closed = tr.insertCell(); closed.className = 'sd-left';
    closed.textContent = r.ferme_le ? sdFmtShort(sdParse(r.ferme_le)) + ' ' + r.ferme_le.slice(0, 4) : '—';
  });
});

// ---- Constitution sprint : sprint type ------------------------------------

dash.calc('sprint_type_total', {
  inputs: ['sprint_type'],
  fn: (tickets) => {
    const sprints = d3.groups(tickets, (t) => t.sprint).map(([sprint, ts]) => ({ sprint, debut: ts[0].debut_sprint })).sort((a, b) => d3.ascending(a.debut, b.debut));
    return [{
      nb_sprints: sprints.length,
      premier: sprints.length ? sprints[0].sprint : null,
      dernier: sprints.length ? sprints[sprints.length - 1].sprint : null,
      tickets: tickets.length,
      tickets_par_sprint: sprints.length ? Math.round(tickets.length / sprints.length) : null,
    }];
  },
});

dash.calc('sprint_type_cats', {
  inputs: ['sprint_type'],
  fn: (tickets) => {
    const sprintCount = new Set(tickets.map((t) => t.sprint)).size;
    const total = tickets.length;
    const is = (...cats) => (t) => cats.includes(t.categorie);
    const groups = [
      ['roadmap', is('roadmap')],
      ['amelioration_continue', is('amelio_bizdev', 'amelioration_continue')],
      ['amelio_bizdev', is('amelio_bizdev')],
      ['epics_ac', is('amelioration_continue')],
      ['tech', is('tech')],
      ['bug', is('bug')],
      ['imprevus', (t) => +t.imprevu === 1],
      ['securite', is('securite')],
      ['autre', is('autre')],
    ];
    return groups.map(([categorie, keep]) => {
      const n = tickets.filter(keep).length;
      return {
        categorie,
        tickets: n,
        par_sprint: sprintCount ? Math.round(n / sprintCount) : null,
        part: total ? Math.round((100 * n) / total) : null,
      };
    });
  },
});

dash.calc('sprint_type_temps', {
  inputs: ['sprint_type'],
  fn: (tickets) => {
    const coefs = window.stCoefs;
    const coefOf = (cat) => (cat === 'amelio_bizdev' ? coefs.amelioration_continue : (coefs[cat] ?? coefs.autre));
    const sprintCount = new Set(tickets.map((t) => t.sprint)).size;
    const totalWeight = d3.sum(tickets, (t) => coefOf(t.categorie));
    const groups = [
      ['roadmap', ['roadmap'], coefs.roadmap],
      ['amelioration_continue', ['amelio_bizdev', 'amelioration_continue'], coefs.amelioration_continue],
      ['amelio_bizdev', ['amelio_bizdev'], coefs.amelioration_continue],
      ['epics_ac', ['amelioration_continue'], coefs.amelioration_continue],
      ['tech', ['tech'], coefs.tech],
      ['bug', ['bug'], coefs.bug],
      ['securite', ['securite'], coefs.securite],
      ['autre', ['autre'], coefs.autre],
    ];
    return groups.map(([categorie, cats, coef]) => {
      const n = tickets.filter((t) => cats.includes(t.categorie)).length;
      const poids = n * coef;
      return {
        categorie,
        tickets: n,
        coef,
        poids: Math.round(poids * 10) / 10,
        par_sprint: sprintCount ? Math.round(n / sprintCount) : null,
        part: totalWeight ? Math.round((100 * poids) / totalWeight) : null,
      };
    });
  },
});

const stRow = (cat, src) => {
  const d = dash.data(src || 'sprint_type_cats');
  if (d.status !== 'ok' || !d.data) return { status: d.status, row: null };
  return { status: d.status, row: d.data.find((r) => r.categorie === cat) || null };
};
const stGoalText = (g) => (g.min === g.max ? `${g.min} %` : `${g.min} à ${g.max} %`);

dash.draw('stCoefText', (el) => {
  const c = stCoefs[el.dataset.cat];
  el.textContent = c == null ? '—' : String(c).replace('.', ',');
});

dash.draw('stText', (el) => {
  const d = dash.data('sprint_type_total');
  const v = d.status === 'ok' && d.data && d.data[0] ? d.data[0][el.dataset.k] : null;
  el.textContent = v == null ? '—' : typeof v === 'number' ? sdNum(v) : v;
});

dash.draw('stPct', (el) => {
  const { row } = stRow(el.dataset.cat, el.dataset.source);
  el.textContent = row && row.part != null ? `${row.part} %` : '—';
});

dash.draw('stPer', (el) => {
  const { row } = stRow(el.dataset.cat, el.dataset.source);
  el.textContent = row && row.par_sprint != null ? sdNum(row.par_sprint) : '—';
});

dash.draw('stGoal', (el) => {
  const g = stGoals[el.dataset.cat];
  const { row } = stRow(el.dataset.cat, el.dataset.source);
  if (!g) { el.textContent = ''; return; }
  if (!row || row.part == null) { el.textContent = `cible ${stGoalText(g)}`; return; }
  const gap = row.part < g.min ? row.part - g.min : row.part > g.max ? row.part - g.max : 0;
  el.textContent = `cible ${stGoalText(g)} · ${gap === 0 ? 'dans la cible' : `${gap > 0 ? '+' : '−'}${Math.abs(gap)} pts`}`;
});

dash.draw('stBar', (el) => {
  const { row } = stRow(el.dataset.cat, el.dataset.source);
  const g = stGoals[el.dataset.cat];
  el.replaceChildren();
  const fill = document.createElement('div');
  fill.className = 'st-fill';
  fill.style.width = `${Math.max(0, Math.min(100, row && row.part != null ? row.part : 0))}%`;
  if (!row) fill.style.opacity = '0';
  el.appendChild(fill);
  if (g) {
    const goal = document.createElement('span');
    goal.className = g.min === g.max ? 'st-goal st-point' : 'st-goal';
    goal.style.left = `calc(${g.min}% - 1px)`;
    goal.style.width = g.min === g.max ? '0' : `${g.max - g.min}%`;
    goal.title = `Cible ${stGoalText(g)}`;
    el.appendChild(goal);
  }
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', row && row.part != null ? `${row.part} % ${el.dataset.source === 'sprint_type_temps' ? 'du temps estimé' : 'des tickets'}, cible ${g ? stGoalText(g) : 'non définie'}` : 'Données non chargées');
});

dash.draw('stOther', (el) => {
  const { row } = stRow('autre');
  el.textContent = row && row.tickets > 0 ? `${sdNum(row.tickets)} ticket(s) sans type reconnu ne figurent dans aucune barre.` : '';
});

// ---- Onglets ----------------------------------------------------------------

const sdPanels = () => [...document.querySelectorAll('.sd-panel')];
const sdOpenTab = (id, remember) => {
  const panels = sdPanels();
  if (!panels.some((p) => p.id === id)) return;
  panels.forEach((p) => { p.hidden = p.id !== id; });
  document.querySelectorAll('[data-tab]').forEach((t) => {
    const on = t.dataset.tab === id;
    t.setAttribute('aria-selected', on ? 'true' : 'false');
    t.tabIndex = on ? 0 : -1;
  });
  if (remember) dash.setLink(id);
};
document.querySelectorAll('[data-tab]').forEach((t) => {
  t.addEventListener('click', () => sdOpenTab(t.dataset.tab, true));
  t.addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
    const tabs = [...document.querySelectorAll('[data-tab]')];
    const next = tabs[(tabs.indexOf(t) + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    if (next) { next.focus(); sdOpenTab(next.dataset.tab, true); }
  });
});
const sdStartHash = decodeURIComponent(location.hash.slice(1));
if (sdStartHash) {
  const target = document.getElementById(sdStartHash);
  const panel = target && target.closest('.sd-panel');
  if (panel) sdOpenTab(panel.id, false);
}
let sdBeforePrint = null;
window.addEventListener('beforeprint', () => {
  if (!sdBeforePrint) sdBeforePrint = sdPanels().map((p) => p.hidden);
  sdPanels().forEach((p) => { p.hidden = false; });
});
window.addEventListener('afterprint', () => {
  if (!sdBeforePrint) return;
  const saved = sdBeforePrint; sdBeforePrint = null;
  sdPanels().forEach((p, i) => { p.hidden = saved[i]; });
});
