/* RefCheck insights: live scan view, citation galaxy, timeline, health profile, world map,
   missing papers, on-device relevance, scanned PDFs and app install.
   Loaded after the main script in index.html and uses its helpers. */

const LIBS = {
  transformers: 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2',
  tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js',
  topojson: 'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js',
  land: 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json'
};
const loadedScripts = {};
function loadScript(url) {
  return loadedScripts[url] || (loadedScripts[url] = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = url; s.onload = ok;
    s.onerror = () => { delete loadedScripts[url]; s.remove(); fail(new Error('Could not download ' + url)); };
    document.head.appendChild(s);
  }));
}
const el = id => document.getElementById(id);
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function sizeCanvas(cv, height) {
  const ratio = window.devicePixelRatio || 1, width = cv.parentElement.clientWidth || 300;
  cv.width = width * ratio; cv.height = height * ratio;
  cv.style.width = width + 'px'; cv.style.height = height + 'px';
  const g = cv.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { g, width, height };
}

/* ══ LIVE SCAN VIEW ══ */
const scan = {
  active: false, particles: [], settled: new Map(), indexes: [], flashes: {},
  nodes: ['CrossRef', 'Semantic Scholar', 'OpenAlex', 'DBLP', 'DataCite'],
  start(indexes) {
    this.indexes = indexes; this.particles = []; this.settled = new Map(); this.flashes = {};
    el('scanBox').hidden = false;
    this.size = sizeCanvas(el('scanCanvas'), 190);
    if (!this.active) { this.active = true; requestAnimationFrame(() => this.draw()); }
  },
  nodeAt(k) { const w = this.size.width; return [w * (k + 0.5) / this.nodes.length, 38]; },
  dotAt(i) {
    const n = this.indexes.length, w = this.size.width;
    const per = Math.max(1, Math.min(n, Math.floor((w - 20) / 12))), rows = Math.ceil(n / per);
    const k = this.indexes.indexOf(i), gap = Math.min(12, 70 / rows);
    return [w / 2 - per * 6 + (k % per) * 12 + 6, 175 - (rows - 1 - Math.floor(k / per)) * gap];
  },
  pulse(source, i, state) {
    const k = this.nodes.indexOf(source);
    if (!this.active || k < 0) return;
    this.particles.push({ from: this.nodeAt(k), to: this.dotAt(i), t: 0, state });
    this.flashes[source] = 1;
  },
  settle(i, status) { this.settled.set(i, status); },
  stop() { this.active = false; el('scanBox').hidden = true; },
  draw() {
    if (!this.active) return;
    const { g, width, height } = this.size;
    g.clearRect(0, 0, width, height);
    const teal = css('--teal'), ink = css('--ink-mid'), idle = css('--s-checking');
    this.indexes.forEach(i => {
      const [x, y] = this.dotAt(i), s = this.settled.get(i);
      g.fillStyle = s ? css('--s-' + s) : idle;
      g.fillRect(x - 4, y - 4, 8, 8);
    });
    this.particles = this.particles.filter(p => p.t < 1);
    this.particles.forEach(p => {
      p.t += calm() ? 1 : 0.035;
      const e = p.t * p.t * (3 - 2 * p.t);
      const x = p.from[0] + (p.to[0] - p.from[0]) * e, y = p.from[1] + (p.to[1] - p.from[1]) * e;
      g.strokeStyle = p.state === 'hit' ? css('--s-verified') : p.state === 'error' ? css('--s-not-found') : teal;
      g.globalAlpha = 0.35; g.beginPath(); g.moveTo(p.from[0], p.from[1]); g.lineTo(x, y); g.stroke();
      g.globalAlpha = 1; g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
    });
    this.nodes.forEach((name, k) => {
      const [x, y] = this.nodeAt(k), f = this.flashes[name] || 0;
      g.strokeStyle = teal; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, 12 + f * 5, 0, 7); g.stroke();
      g.globalAlpha = 0.15 + f * 0.5; g.fillStyle = teal; g.fill(); g.globalAlpha = 1; g.lineWidth = 1;
      this.flashes[name] = Math.max(0, f - 0.04);
      g.fillStyle = ink; g.textAlign = 'center'; g.font = `${width < 500 ? 9 : 11}px Inter, sans-serif`;
      g.fillText(width < 500 ? name.replace('Semantic Scholar', 'S2') : name, x, 14);
    });
    requestAnimationFrame(() => this.draw());
  }
};

/* ══ BIBLIOGRAPHY DATA (from OpenAlex) ══ */
let explore = null;
const shortId = u => String(u || '').split('/').pop();
const OA = 'https://api.openalex.org/works';
const doiOf = r => String(r.record?.doi || r.doi || '').toLowerCase();

async function oaList(filter, select) {
  const r = await apiGet('OpenAlex', `${OA}?filter=${filter}&per-page=50&select=${select}&mailto=${CONTACT_EMAIL}`);
  return r.ok ? r.data?.results || [] : null;
}
const FIELDS = 'id,doi,display_name,publication_year,referenced_works,authorships,open_access,primary_topic,cited_by_count';

function resetExplore() { explore = null; const box = el('explore'); if (box) box.hidden = true; galaxy.stop(); clearInterval(timeline.timer); }

async function buildExplore() {
  const run = explore = { loading: true };
  const items = allResults.map((a, i) => ({ i, ref: a.ref, r: a.result }));
  const usable = items.filter(x => x.r.status === 'verified');
  if (!usable.length) { explore = null; return; }
  el('explore').hidden = false;
  el('exploreBody').innerHTML = '<p class="fine">Collecting citation data from OpenAlex…</p>';
  const dois = [...new Set(usable.map(x => doiOf(x.r)).filter(d => d && !/[,|]/.test(d)))];
  const works = [];
  let failed = false;
  for (let k = 0; k < dois.length; k += 40) {
    const got = await oaList('doi:' + dois.slice(k, k + 40).map(encodeURIComponent).join('|'), FIELDS);
    if (got) works.push(...got); else failed = true;
  }
  if (explore !== run) return;
  const byDoi = new Map(works.map(w => [bareDoi(w.doi).toLowerCase(), w]));
  Object.assign(run, { loading: false, failed, items, nodes: items.map(x => ({ ...x, work: x.r.status === 'verified' ? byDoi.get(doiOf(x.r)) : null })) });
  showTab(run.tab || 'galaxy');
}

function showTab(name) {
  if (!explore || explore.loading) return;
  explore.tab = name;
  document.querySelectorAll('#exploreTabs button').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  galaxy.stop(); clearInterval(timeline.timer);
  const body = el('exploreBody');
  body.innerHTML = '';
  const found = explore.nodes.filter(n => n.work).length, verified = explore.nodes.filter(n => n.r.status === 'verified').length;
  const note = `<p class="fine">${explore.failed ? 'OpenAlex did not answer every request. ' : ''}OpenAlex data was found for ${found} of ${verified} verified references.</p>`;
  ({ galaxy: () => galaxy.show(body), timeline: () => timeline.show(body), health: () => showHealth(body), map: () => showMap(body), missing: () => showMissing(body) })[name]();
  body.insertAdjacentHTML('beforeend', note);
}

/* ══ CITATION GALAXY ══ */
const CLUSTER_COLORS = ['#4EA8DE', '#B388EB', '#F4A261', '#52B788', '#F28482', '#E9C46A', '#90BE6D', '#F15BB5'];

/* Label propagation: linked works that cite each other end up with the same label. */
function findClusters(count, edges) {
  const label = [...Array(count).keys()], near = label.map(() => []);
  edges.forEach(([a, b]) => { near[a].push(b); near[b].push(a); });
  for (let round = 0; round < 20; round++) {
    let moved = false;
    for (let i = 0; i < count; i++) {
      if (!near[i].length) continue;
      const votes = new Map();
      [i, ...near[i]].forEach(j => votes.set(label[j], (votes.get(label[j]) || 0) + 1));
      const best = [...votes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      if (best !== label[i]) { label[i] = best; moved = true; }
    }
    if (!moved) break;
  }
  return label;
}

function citationEdges(nodes) {
  const at = new Map();
  nodes.forEach((n, i) => n.work && !at.has(shortId(n.work.id)) && at.set(shortId(n.work.id), i));
  const edges = [];
  nodes.forEach((n, i) => (n.work?.referenced_works || []).forEach(u => {
    const j = at.get(shortId(u));
    if (j !== undefined && j !== i) edges.push([i, j]);
  }));
  return edges;
}

const galaxy = {
  frame: 0,
  stop() { cancelAnimationFrame(this.frame); this.frame = 0; },
  show(body) {
    const nodes = explore.nodes, edges = citationEdges(nodes), label = findClusters(nodes.length, edges);
    const sizes = new Map();
    label.forEach(l => sizes.set(l, (sizes.get(l) || 0) + 1));
    const clusters = [...sizes].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([l, n], k) => {
      const topics = tally(nodes.filter((_, i) => label[i] === l).map(x => x.work?.primary_topic?.display_name).filter(Boolean)).sort((a, b) => b[1] - a[1]);
      return { l, n, color: CLUSTER_COLORS[k], name: topics[0]?.[0] || 'Linked works' };
    });
    body.innerHTML = `<div class="galaxy-box"><canvas id="galaxyCanvas" aria-label="Citation network of the references"></canvas><div class="galaxy-tip" id="galaxyTip" hidden></div></div>
      <div class="legend">${clusters.map(c => `<span class="leg"><span class="dot" style="background:${c.color}"></span>${esc(c.name)} (${c.n})</span>`).join('')}
        <span class="leg"><span class="dot" style="background:#D39B2A"></span>Needs review</span><span class="leg"><span class="dot" style="background:#E5484D"></span>Not found or retracted</span></div>
      <p class="fine">${edges.length} citation links among your references. A line means one listed work cites another. Drag a star to move it; select it to open the reference. Clusters are named after their most common OpenAlex topic.</p>
      <button class="btn-ghost" onclick="saveGalaxy()">Save image</button>`;
    const cv = el('galaxyCanvas');
    const { g, width, height } = sizeCanvas(cv, Math.min(520, Math.max(340, window.innerHeight * 0.6)));
    const degree = nodes.map(() => 0);
    edges.forEach(([a, b]) => { degree[a]++; degree[b]++; });
    const pts = nodes.map((n, i) => {
      const angle = i * 2.399963, r = 14 * Math.sqrt(i + 1);
      const cluster = clusters.find(c => c.l === label[i]);
      const status = n.r.notice === 'retracted' || n.r.status === 'not-found' ? '#E5484D' : n.r.status === 'uncertain' ? '#D39B2A' : n.r.status === 'unchecked' ? '#8A8680' : null;
      return { x: width / 2 + r * Math.cos(angle), y: height / 2 + r * Math.sin(angle), vx: 0, vy: 0,
        size: 4 + Math.min(9, Math.sqrt(degree[i]) * 2.5), color: status || cluster?.color || '#CFE8E3', retracted: n.r.notice === 'retracted' };
    });
    const stars = Array.from({ length: 90 }, (_, k) => [(k * 137.5) % width, (k * 89.3) % height, (k % 3) / 2 + 0.4]);
    let heat = 1, held = null, over = null, moved = false;
    const spread = Math.sqrt(width * height / Math.max(1, pts.length));
    const step = () => {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        a.vx += (width / 2 - a.x) * 0.012 * Math.max(1, height / width); a.vy += (height / 2 - a.y) * 0.012 * Math.max(1, width / height);
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j], dx = a.x - b.x || 0.1, dy = a.y - b.y || 0.1, d2 = Math.max(80, dx * dx + dy * dy);
          const f = spread * spread * 0.0022 / d2;
          a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
        }
      }
      edges.forEach(([i, j]) => {
        const a = pts[i], b = pts[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        const f = (d - spread * 0.6) * 0.008;
        a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f;
      });
      pts.forEach(p => {
        p.vx *= 0.82; p.vy *= 0.82;
        if (p !== held) { p.x += p.vx * heat; p.y += p.vy * heat; }
        p.x = Math.max(14, Math.min(width - 14, p.x)); p.y = Math.max(14, Math.min(height - 14, p.y));
      });
      heat = Math.max(held ? 0.5 : 0, heat * 0.992);
    };
    const paint = time => {
      g.fillStyle = '#0B1220'; g.fillRect(0, 0, width, height);
      stars.forEach(([x, y, r], k) => { g.globalAlpha = calm() ? 0.3 : 0.2 + 0.2 * Math.sin(time / 700 + k); g.fillStyle = '#fff'; g.fillRect(x, y, r, r); });
      g.globalAlpha = 1;
      edges.forEach(([i, j]) => {
        const lit = over !== null && (i === over || j === over);
        g.strokeStyle = lit ? '#fff' : 'rgba(150,200,255,0.28)'; g.lineWidth = lit ? 1.6 : 1;
        g.beginPath(); g.moveTo(pts[i].x, pts[i].y); g.lineTo(pts[j].x, pts[j].y); g.stroke();
      });
      pts.forEach((p, i) => {
        g.shadowColor = p.color; g.shadowBlur = i === over ? 24 : 12; g.fillStyle = p.color;
        g.beginPath(); g.arc(p.x, p.y, p.size, 0, 7); g.fill(); g.shadowBlur = 0;
        if (p.retracted) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, p.size + 4, 0, 7); g.stroke(); }
        g.fillStyle = '#E6EDF7'; g.font = '10px Inter, sans-serif'; g.textAlign = 'center';
        if (pts.length <= 80 || i === over) g.fillText(nodes[i].ref.index, p.x, p.y - p.size - 5);
      });
    };
    if (calm()) for (let k = 0; k < 300; k++) step();
    const loop = time => { if (!calm() || held) step(); paint(time); this.frame = requestAnimationFrame(loop); };
    this.stop(); this.frame = requestAnimationFrame(loop);
    const find = e => {
      const box = cv.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
      const i = pts.findIndex(p => Math.hypot(p.x - x, p.y - y) < p.size + 8);
      return { x, y, i };
    };
    cv.onpointerdown = e => { const f = find(e); if (f.i >= 0) { held = pts[f.i]; over = f.i; moved = false; cv.setPointerCapture(e.pointerId); } };
    cv.onpointermove = e => {
      const f = find(e), tip = el('galaxyTip');
      if (held) { moved = moved || Math.hypot(held.x - f.x, held.y - f.y) > 4; held.x = f.x; held.y = f.y; return; }
      over = f.i >= 0 ? f.i : null; cv.style.cursor = f.i >= 0 ? 'pointer' : 'default';
      tip.hidden = f.i < 0;
      if (f.i >= 0) {
        const n = nodes[f.i];
        tip.textContent = `[${n.ref.index}] ${n.work?.display_name || n.r.matchedTitle || n.ref.raw.slice(0, 90)} · ${n.r.notice === 'retracted' ? 'Retracted' : LABELS[n.r.status]}`;
        tip.style.left = Math.min(f.x + 12, width - 230) + 'px'; tip.style.top = f.y + 12 + 'px';
      }
    };
    cv.onpointerup = () => { if (held && !moved) jumpTo(pts.indexOf(held)); held = null; };
    cv.onpointerleave = () => { over = null; el('galaxyTip').hidden = true; };
    explore.galaxy = { edges: edges.length, clusters: clusters.length };
  }
};
function saveGalaxy() { el('galaxyCanvas').toBlob(b => dl(b, 'refcheck-galaxy.png', 'image/png')); }

/* ══ TIMELINE ══ */
const timeline = {
  timer: 0,
  show(body) {
    const dated = explore.nodes.filter(n => n.r.status === 'verified')
      .map(n => ({ n, year: Number(n.work?.publication_year || n.r.year) })).filter(x => x.year).sort((a, b) => a.year - b.year);
    if (!dated.length) { body.innerHTML = '<p>No publication years are available.</p>'; return; }
    const min = dated[0].year, max = dated[dated.length - 1].year;
    const counts = Array.from({ length: max - min + 1 }, (_, k) => dated.filter(x => x.year === min + k).length);
    const top = Math.max(...counts);
    body.innerHTML = `<div class="time-bars">${counts.map((c, k) => `<span data-year="${min + k}" title="${min + k}: ${c}" style="height:${c / top * 100}%"></span>`).join('')}</div>
      <div class="time-ends"><span>${min}</span><span>${max}</span></div>
      <div class="time-controls"><button class="btn-ghost" id="timePlay">▶ Play</button>
        <input type="range" id="timeRange" min="${min}" max="${max}" value="${max}" aria-label="Year"><b id="timeYear"></b></div>
      <ul class="time-list" id="timeList"></ul>`;
    const range = el('timeRange');
    const set = year => {
      range.value = year;
      const upto = dated.filter(x => x.year <= year);
      el('timeYear').textContent = `Up to ${year}: ${upto.length} of ${dated.length}`;
      body.querySelectorAll('.time-bars span').forEach(s => s.classList.toggle('on', Number(s.dataset.year) <= year));
      el('timeList').innerHTML = upto.slice(-5).reverse().map(x => `<li><b>${x.year}</b> <button onclick="jumpTo(${x.n.i})">${esc(x.n.r.matchedTitle || x.n.ref.raw.slice(0, 100))}</button></li>`).join('');
    };
    range.oninput = () => { clearInterval(this.timer); set(Number(range.value)); };
    el('timePlay').onclick = () => {
      clearInterval(this.timer);
      let year = min; set(year);
      this.timer = setInterval(() => { if (year >= max) clearInterval(this.timer); else set(++year); }, Math.max(80, 5000 / (max - min + 1)));
    };
    set(max);
  }
};

/* ══ HEALTH PROFILE ══ */
let ownNames = '';
function healthMetrics() {
  const nodes = explore.nodes, thisYear = new Date().getFullYear();
  const judged = nodes.filter(n => n.r.status !== 'unchecked'), verified = nodes.filter(n => n.r.status === 'verified');
  const share = (part, whole) => whole ? Math.round(part / whole * 100) : null;
  const years = verified.map(n => Number(n.work?.publication_year || n.r.year)).filter(Boolean);
  const venues = verified.map(n => norm(n.r.record?.venue)).filter(Boolean);
  const withOa = verified.filter(n => n.work?.open_access);
  const out = [
    ['Verified', share(verified.length, judged.length), `${verified.length} of ${judged.length} judged references`],
    ['Recent', share(years.filter(y => y >= thisYear - 5).length, years.length), `published since ${thisYear - 5}`],
    ['Venue variety', share(new Set(venues).size, venues.length), `${new Set(venues).size} venues across ${venues.length} references`],
    ['Open access', share(withOa.filter(n => n.work.open_access.is_oa).length, withOa.length), `of ${withOa.length} with OpenAlex data`]
  ];
  const names = ownNames.split(',').map(s => s.trim()).filter(s => s.length > 1);
  if (names.length && verified.length) {
    const own = verified.filter(n => (n.r.record?.people || []).some(p => {
      const text = ` ${norm(nameText(p))} `;
      return names.some(x => text.includes(` ${norm(x)} `));
    })).length;
    out.push(['Not self-cited', share(verified.length - own, verified.length), `${own} ${own === 1 ? 'reference shares' : 'references share'} a name you entered`]);
  }
  return out.filter(m => m[1] !== null);
}
function radarSVG(metrics) {
  const c = 170, R = 105, n = metrics.length;
  const at = (k, r) => [c + r * Math.sin(k / n * 2 * Math.PI), c - r * Math.cos(k / n * 2 * Math.PI)];
  const ring = f => metrics.map((_, k) => at(k, R * f).join(',')).join(' ');
  return `<svg viewBox="-80 20 500 300" class="radar" role="img" aria-label="${esc(metrics.map(m => `${m[0]} ${m[1]}%`).join(', '))}">
    ${[0.25, 0.5, 0.75, 1].map(f => `<polygon points="${ring(f)}" class="radar-ring"/>`).join('')}
    <polygon points="${metrics.map((m, k) => at(k, R * m[1] / 100).join(',')).join(' ')}" class="radar-shape"/>
    ${metrics.map((m, k) => { const [x, y] = at(k, R + 22); return `<text x="${x}" y="${y}" text-anchor="${Math.abs(x - c) < 20 ? 'middle' : x > c ? 'start' : 'end'}">${esc(m[0])} ${m[1]}%</text>`; }).join('')}
  </svg>`;
}
function showHealth(body) {
  if (explore.nodes.every(n => n.r.status !== 'verified')) { body.innerHTML = '<p>No verified references to profile.</p>'; return; }
  const m = healthMetrics();
  body.innerHTML = `${m.length >= 3 ? radarSVG(m) : ''}
    <ul class="metric-list">${m.map(x => `<li><b>${esc(x[0])}: ${x[1]}%</b> ${esc(x[2])}</li>`).join('')}</ul>
    <label class="fine">Author surnames of this paper, separated by commas (for self-citation)
      <input id="ownNames" value="${esc(ownNames)}" placeholder="e.g. Léost, Choi"></label>
    <p class="fine">These describe the list. Higher is not automatically better: older or closed-access sources can be the right ones.</p>`;
  el('ownNames').onchange = e => { ownNames = e.target.value; showTab('health'); };
}

/* ══ WORLD MAP ══ */
const PLACES = { US:[39,-98],CN:[35,104],GB:[54,-2],DE:[51,10],FR:[46,2],IN:[22,79],JP:[36,138],KR:[36,128],CA:[56,-106],AU:[-25,134],IT:[42,12],ES:[40,-4],NL:[52,5],CH:[47,8],SE:[62,15],BR:[-10,-52],RU:[61,90],TW:[24,121],HK:[22,114],SG:[1,104],IL:[31,35],IR:[32,53],TR:[39,35],SA:[24,45],AE:[24,54],PK:[30,70],BD:[24,90],NP:[28,84],LK:[7,81],MY:[3,102],TH:[15,101],VN:[16,107],ID:[-2,118],PH:[13,122],NZ:[-41,172],ZA:[-29,24],EG:[27,30],NG:[9,8],KE:[0,38],ET:[9,40],MA:[32,-6],TN:[34,9],DZ:[28,2],GH:[8,-1],MX:[23,-102],AR:[-35,-65],CL:[-33,-71],CO:[4,-73],PE:[-10,-76],CU:[22,-79],PT:[39.5,-8],IE:[53,-8],BE:[50.6,4.6],AT:[47.5,14],DK:[56,10],NO:[62,9],FI:[64,26],IS:[65,-18],PL:[52,19],CZ:[50,15],SK:[48.7,19.5],HU:[47,19],RO:[46,25],BG:[43,25],GR:[39,22],RS:[44,21],HR:[45,16],SI:[46,15],EE:[59,26],LV:[57,25],LT:[55,24],UA:[49,32],BY:[53.7,28],LU:[49.8,6.1],CY:[35,33],QA:[25.3,51.2],KW:[29.3,47.7],OM:[21,56],JO:[31,36],LB:[34,36],IQ:[33,44],KZ:[48,67],UZ:[41,64],MO:[22.2,113.5],MN:[47,104],MM:[21,96],KH:[12.5,105],AF:[34,66],VE:[7,-66],EC:[-1.5,-78],UY:[-33,-56],BO:[-17,-65],CR:[10,-84],PA:[9,-80],PR:[18,-66],CM:[6,12],UG:[1,32],TZ:[-6,35],SN:[14,-14],SD:[15,30],ZW:[-19,30],ZM:[-14,28],MW:[-13,34],BW:[-22,24],NA:[-22,17],MZ:[-18,35],CI:[7.5,-5.5],MT:[35.9,14.4],MK:[41.6,21.7],BA:[44,18],AL:[41,20],MD:[47,29],GE:[42,43.5],AM:[40,45],AZ:[40.5,47.5],BN:[4.5,114.7],FJ:[-18,178] };
function countryCounts() {
  const counts = new Map();
  let covered = 0;
  explore.nodes.forEach(n => {
    const here = new Set((n.work?.authorships || []).flatMap(a => [...(a.countries || []), ...(a.institutions || []).map(i => i.country_code)]).filter(Boolean));
    if (here.size) covered++;
    here.forEach(c => counts.set(c, (counts.get(c) || 0) + 1));
  });
  return { list: [...counts].sort((a, b) => b[1] - a[1]), covered };
}
const countryName = code => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code); } catch { return code; } };
async function showMap(body) {
  const { list, covered } = countryCounts();
  if (!list.length) { body.innerHTML = '<p>OpenAlex lists no institution countries for these references.</p>'; return; }
  const max = list[0][1];
  const xy = (lat, lon) => [(lon + 180) * 2, (85 - lat) * 2];
  body.innerHTML = `<svg viewBox="0 0 720 290" class="map" role="img" aria-label="Countries of cited authors' institutions">
      <path id="landPath" class="land"/>
      ${list.filter(([c]) => PLACES[c]).map(([c, n]) => { const [x, y] = xy(...PLACES[c]); return `<circle cx="${x}" cy="${y}" r="${4 + 13 * Math.sqrt(n / max)}"><title>${esc(countryName(c))}: ${n}</title></circle>`; }).join('')}
    </svg>
    <div class="chart">${bars(list.slice(0, 10).map(([c, n]) => [countryName(c), n]))}</div>
    <p class="fine">Counts references with at least one author institution in that country (${covered} references have this data). A shared paper counts for each country.</p>`;
  try {
    await loadScript(LIBS.topojson);
    const world = await (await fetch(LIBS.land)).json();
    const land = topojson.feature(world, world.objects.land);
    const shapes = (land.features || [land]).flatMap(f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
    const d = shapes.map(poly => poly.map(ring => ring.map(([lon, lat], k) => {
      const [x, y] = xy(lat, lon), jump = k && Math.abs(lon - ring[k - 1][0]) > 180;
      return `${!k || jump ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join('')).join('')).join('');
    el('landPath')?.setAttribute('d', d);
  } catch { body.insertAdjacentHTML('beforeend', '<p class="fine">The land outline could not be downloaded, so only the country circles are shown.</p>'); }
}

/* ══ MISSING PAPERS ══ */
function frequentlyCited(nodes, limit = 8) {
  const have = new Set(nodes.map(n => n.work && shortId(n.work.id)).filter(Boolean));
  const counts = new Map();
  nodes.forEach(n => new Set((n.work?.referenced_works || []).map(shortId)).forEach(id => !have.has(id) && counts.set(id, (counts.get(id) || 0) + 1)));
  const need = nodes.filter(n => n.work).length > 20 ? 3 : 2;
  return [...counts].filter(([, n]) => n >= need).sort((a, b) => b[1] - a[1]).slice(0, limit);
}
async function showMissing(body) {
  const run = explore;
  const top = frequentlyCited(run.nodes);
  if (!top.length) { body.innerHTML = '<p>No unlisted work is cited by several of your references (or OpenAlex has too little data).</p>'; return; }
  body.innerHTML = '<p class="fine">Looking up titles…</p>';
  if (!run.missing) run.missing = await oaList('openalex:' + top.map(t => t[0]).join('|'), 'id,doi,display_name,publication_year,authorships');
  if (explore !== run || run.tab !== 'missing') return;
  if (!run.missing) { body.innerHTML = '<p>OpenAlex did not answer. Open this tab again to retry.</p>'; return; }
  body.innerHTML = `<p>Works your references often cite that are not in your list:</p><ol class="missing">${top.map(([id, n]) => {
    const w = run.missing.find(x => shortId(x.id) === id);
    if (!w) return '';
    return `<li><a href="${esc(safeUrl(w.doi) || 'https://openalex.org/' + id)}" target="_blank" rel="noopener">${esc(stripTags(w.display_name) || id)}</a>
      <span class="fine">${esc(w.authorships?.[0]?.author?.display_name || '')} ${esc(w.publication_year || '')} · cited by ${n} of your references</span></li>`;
  }).join('')}</ol><p class="fine">Frequently cited does not mean you must cite it. Read it before adding it.</p>`;
}

/* ══ ON-DEVICE RELEVANCE ══ */
let embedder = null;
async function getEmbedder(onNote) {
  if (embedder) return embedder;
  onNote('Downloading the model (first time only, tens of MB)…');
  const lib = await import(LIBS.transformers);
  const pipe = await lib.pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8' });
  return embedder = async texts => (await pipe(texts, { pooling: 'mean', normalize: true })).tolist();
}
const cosine = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);
const bandOf = s => s >= 0.5 ? ['high', 'Closely related'] : s >= 0.3 ? ['mid', 'Somewhat related'] : ['low', 'Little overlap: read both'];

async function scoreRelevance(i, button) {
  const { ref, result } = allResults[i];
  const out = el('rel-' + i);
  button.disabled = true;
  try {
    const embed = await getEmbedder(t => out.textContent = t);
    out.textContent = 'Comparing on this device…';
    const abstract = [result.record.title, ...result.record.abstract.split(/(?<=[.!?])\s+/)].filter(Boolean).slice(0, 25);
    const claims = ref.contexts.map(s => s.replace(/\[[\d\s,;–-]+\]/g, ''));
    const vectors = await embed([...claims, ...abstract]);
    const own = vectors.slice(claims.length);
    ref.relevance = claims.map((_, k) => Math.max(...own.map(v => cosine(vectors[k], v))));
    out.innerHTML = relevanceHTML(ref);
  } catch (e) {
    out.textContent = 'The model could not run here: ' + e.message;
  }
  button.disabled = false;
}
function relevanceHTML(ref) {
  return (ref.relevance || []).map((s, k) => { const [c, t] = bandOf(s); return `<div class="rel rel-${c}">Sentence ${k + 1}: ${t} (similarity ${s.toFixed(2)})</div>`; }).join('');
}
function relevanceBlock(i) {
  const { ref, result } = allResults[i];
  if (!result.record?.abstract || result.status === 'not-found') return '';
  return `<button class="btn-ghost" onclick="scoreRelevance(${i}, this)">Score relevance on this device</button>
    <div id="rel-${i}">${relevanceHTML(ref)}</div>
    <div class="fine">Measures whether the sentence and abstract are about similar things. It cannot tell whether the paper supports the claim. Your text stays in the browser.</div>`;
}

/* ══ SCANNED PDFs ══ */
const looksScanned = (text, pages) => text.replace(/\s/g, '').length < 80 * pages;

async function ocrPdf(file, onNote) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  onNote('Downloading text recognition (first time only)…');
  await loadScript(LIBS.tesseract);
  const worker = await Tesseract.createWorker('eng', 1, window.OCR_OPTIONS || {});
  const pages = [];
  try {
    // references are at the end, so read backwards until the heading appears
    for (let n = pdf.numPages; n >= 1 && pages.length < 15; n--) {
      onNote(`Recognising page ${n} of ${pdf.numPages}…`);
      const page = await pdf.getPage(n), viewport = page.getViewport({ scale: 2.2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width; canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      const text = (await worker.recognize(canvas)).data.text;
      pages.unshift(text);
      if (text.split('\n').some(isReferenceHeading)) break;
    }
  } finally { await worker.terminate(); }
  return pages.join('\n');
}

/* ══ APP INSTALL ══ */
let installPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; el('btnInstall').hidden = false; });
window.addEventListener('appinstalled', () => el('btnInstall').hidden = true);
async function installApp() {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  el('btnInstall').hidden = true;
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
