// PTPD Live Rig reference. All content comes from songs.json.
const NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const OCT_COLORS = ['#bdbdbd','#bdbdbd','#ffb74d','#4fc3f7','#9ccc65','#f48fb1','#fff176','#ce93d8','#80cbc4'];
const noteName = n => NAMES[n % 12] + (Math.floor(n / 12) - 2);   // Reason: 60 = C3
const isBlack = n => [1,3,6,8,10].includes(n % 12);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const conf = s => /to confirm/i.test(s || '') ? `<span class="confirm">${esc(s)}</span>` : esc(s);

// ---------- keyboard graphic ----------
function keyboard(steps, chord) {
  const ns = steps.map(s => s.n);
  // show only the span the pattern uses, plus one white key each side
  let lo = Math.min(...ns), hi = Math.max(...ns);
  if (isBlack(lo)) lo--; lo--; if (isBlack(lo)) lo--;
  if (isBlack(hi)) hi++; hi++; if (isBlack(hi)) hi++;
  const W = 40, H = 170, BW = 24, BH = 105, LBL = 34;
  const whites = [];
  for (let n = lo; n <= hi; n++) if (!isBlack(n)) whites.push(n);
  const xOf = n => isBlack(n) ? whites.indexOf(n - 1) * W + W - BW / 2 : whites.indexOf(n) * W;
  const width = whites.length * W;
  let svg = `<svg class="kb" viewBox="0 0 ${width} ${H + LBL}" xmlns="http://www.w3.org/2000/svg">`;
  whites.forEach((n, i) => {
    svg += `<rect x="${i*W}" y="0" width="${W}" height="${H}" fill="#fff" stroke="#000" stroke-width="2"/>`;
    const oc = OCT_COLORS[Math.floor(n / 12)] || '#ccc';
    svg += `<rect x="${i*W}" y="${H}" width="${W}" height="${LBL}" fill="${oc}" stroke="#000" stroke-width="1"/>`;
    svg += `<text x="${i*W + W/2}" y="${H + 23}" font-size="17" font-weight="700" text-anchor="middle" fill="#000">${noteName(n)}</text>`;
  });
  for (let n = lo; n <= hi; n++) if (isBlack(n))
    svg += `<rect x="${xOf(n)}" y="0" width="${BW}" height="${BH}" fill="#000"/>`;
  // dots, stacked per key
  const perKey = {};
  steps.forEach((s, i) => (perKey[s.n] ||= []).push(chord ? '' : i + 1));
  Object.entries(perKey).forEach(([n, labels]) => {
    n = +n;
    const cx = xOf(n) + (isBlack(n) ? BW / 2 : W / 2);
    const base = isBlack(n) ? BH - 16 : H - 18, r = isBlack(n) ? 11 : 15;
    labels.slice(0, isBlack(n) ? 3 : 5).forEach((lab, k) => {
      const cy = base - k * (r * 2 + 3);
      svg += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e53935" stroke="#fff" stroke-width="2"/>`;
      svg += `<text x="${cx}" y="${cy + 5}" font-size="${r > 12 ? 15 : 12}" font-weight="700" text-anchor="middle" fill="#fff">${lab}</text>`;
    });
  });
  return svg + '</svg>';
}

// ---------- song timeline (like Reason's track view) ----------
const LANE_COLORS = { intro: '#f7941d', lh: '#a4c64a', rh: '#1fb8a2', pad: '#ffd54f' };
function timeline(tl, at, opts = {}) {
  if (!tl) return '';
  const bpb = tl.beatsPerBar, ev = opts.events || [], bars = Math.max(tl.bars, ...ev.map(e => e.bar + 6)), LH = opts.laneH || 26, RULER = 4, PX = 8;  // PX = svg units per bar
  const lanes = tl.lanes, W = bars * PX, H = lanes.length * LH + RULER;
  let svg = `<svg class="tl" style="height:${opts.h || 60}px" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">`;
  svg += `<rect width="${W}" height="${H}" fill="#2b2f36"/>`;
  lanes.forEach((ln, li) => {
    const y0 = RULER + li * LH, col = LANE_COLORS[ln.lane] || '#999';
    const ps = ln.notes.map(n => n[2]); const lo = Math.min(...ps), hi = Math.max(...ps), span = Math.max(hi - lo, 1);
    // clip blocks: group notes with gaps under 2 bars
    let blocks = [], cur = null;
    ln.notes.forEach(([b, d]) => { const s0 = b / bpb, e0 = (b + d) / bpb;
      if (cur && s0 - cur[1] < 2) cur[1] = Math.max(cur[1], e0); else { cur = [s0, e0]; blocks.push(cur); } });
    blocks.forEach(([a, e]) => svg += `<rect x="${a*PX}" y="${y0+1}" width="${Math.max((e-a)*PX,2)}" height="${LH-2}" fill="${col}"/>`);
    ln.notes.forEach(([b, d, n]) => {
      const y = y0 + 3 + (1 - (n - lo) / span) * (LH - 8);
      svg += `<rect x="${b/bpb*PX}" y="${y}" width="${Math.max(d/bpb*PX, 1.5)}" height="2.5" fill="rgba(0,0,0,.6)"/>`;
    });
  });
  for (let b = 0; b <= bars; b += 16) {
    svg += `<line x1="${b*PX}" x2="${b*PX}" y1="0" y2="${H}" stroke="rgba(255,255,255,.15)" stroke-width="1"/>`;
  }
  if (at && at.length) {  // dim everything outside this pattern's bars
    const sorted = [...at].sort((a, b) => a[0] - b[0]); let x = 0;
    sorted.forEach(([a, e]) => { const ax = (a - 1) * PX;
      if (ax > x) svg += `<rect x="${x}" y="${RULER}" width="${ax - x}" height="${H-RULER}" fill="rgba(0,0,0,.62)"/>`;
      x = Math.max(x, (e - 1) * PX); });
    if (x < W) svg += `<rect x="${x}" y="${RULER}" width="${W - x}" height="${H-RULER}" fill="rgba(0,0,0,.62)"/>`;
    sorted.forEach(([a, e]) => svg += `<rect x="${(a-1)*PX}" y="${RULER}" width="${(e-a)*PX}" height="${H-RULER}" fill="none" stroke="#fff" stroke-width="1.5"/>`);
  }
  ev.forEach(e => svg += `<rect x="${(e.bar-1)*PX - 1}" y="0" width="3" height="${H}" fill="#ffd54f"/>`);
  let ruler = '';
  for (let b = 0; b < bars - 8; b += 32) if (!ev.some(e => Math.abs(e.bar - 1 - b) < 12)) ruler += `<span style="left:${b / bars * 100}%">${b + 1}</span>`;
  const flags = ev.map(e => `<span class="flag" style="left:${(e.bar-1) / bars * 100}%">${esc(e.label)}</span>`).join('');
  return `<div class="tlwrap">${svg}</svg><div class="ruler">${ruler}${flags}</div></div>`;
}
const laneKey = tl => tl ? `<div class="lanekey">${tl.lanes.map(l => `<span><i style="background:${LANE_COLORS[l.lane]}"></i>${esc(l.label)}</span>`).join('')}</div>` : '';

// ---------- controller pad maps (match the physical layouts) ----------
// Akai MPK Mini: 2 rows x 4. Bank A notes 48-51 top row, 52-55 bottom row (Coty's pad 1-8 order).
function akaiGrid(pads, lit) {
  const cell = p => {
    const on = !lit || lit.includes(p.note);
    return `<div class="apad ${on ? 'on' : 'off'}"><div class="pn">${p.pad}</div><div class="ps">${esc(p.sample)}</div>
      <div class="pb">${esc(p.behavior.split('.')[0])}</div><div class="pnote">${noteName(p.note)} · ${p.note}</div></div>`;
  };
  return `<div class="akai">${[...pads].sort((a, b) => a.note - b.note).map(cell).join('')}</div>`;
}
function akaiBankB(nav) {
  const byNote = Object.fromEntries(nav.map(n => [n.note, n]));
  const notes = [36, 37, 38, 39, 32, 33, 34, 35];  // top row, then bottom row
  return `<div class="akai bankb">${notes.map(n => byNote[n]
    ? `<div class="apad on nav"><div class="ps">${byNote[n].label.startsWith('Prev') ? '◀ Prev' : 'Next ▶'}</div><div class="pnote">${noteName(n)} · ${n}</div></div>`
    : `<div class="apad off"></div>`).join('')}</div>`;
}
// Oxygen Pro 61: 2 rows x 8. Top-row pads switch Combinator buttons.
function oxygenGrid(switches) {
  const byPad = Object.fromEntries(switches.map(sw => [sw.pad, sw]));
  let h = '<div class="oxy">';
  for (let i = 1; i <= 16; i++) {
    const sw = i <= 8 ? byPad[i] : null;
    h += sw ? `<div class="opad on"><b>${i}</b><span>${esc(sw.short || 'Switch ' + i)}</span></div>` : `<div class="opad off"></div>`;
  }
  return h + '</div>';
}

// ---------- cards ----------
const card = (html) => `<section class="card">${html}</section>`;

function songCard(s, rig, total) {
  const built = s.status === 'built';
  let h = `<div class="kicker">Set ${s.set} of ${total} · ${esc(s.combinator)}</div><h2 class="big">${esc(s.name)}</h2>
  <div class="stats">
    <div class="stat"><div class="lbl">Tempo</div><div class="big">${s.bpm}</div></div>
    <div class="stat"><div class="lbl">Time</div><div class="big">${esc(s.timeSig)}</div></div>
  </div>`;
  if (!built) return card(h + `<p class="empty">Not built yet. Old number: ${esc(s.oldNumber)}.</p>`);

  let r = `<h3>Arrive</h3><p>${conf(s.arrive)}</p><h3>Leave</h3><p>${conf(s.leave)}</p>`;
  if (s.confirm?.length) r += `<div class="tbc"><b>To confirm</b><ul>${s.confirm.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>`;
  return card(`<div class="cols"><div>${h}<p class="hint">Swipe left for cards · up/down for songs</p></div><div>${r}</div></div>`);
}

function roadCard(s) {
  const rows = s.roadmap.map(r => `<tr><td>${esc(r.bars)}</td><td>${r.lh ? `<div class="lh">LH ${esc(r.lh)}</div>` : ''}${r.rh ? `<div class="rh">RH ${esc(r.rh)}</div>` : ''}${r.pad ? `<div class="padrow">${esc(r.pad)}</div>` : ''}</td></tr>`).join('');
  return card(`<h2>Road map</h2><div class="kicker">${esc(s.barNote)}</div>
    ${timeline(s.tl, null, { laneH: 34, h: 104, events: s.events })}${laneKey(s.tl)}
    <table class="road"><tr><td>Bars</td><td>Play</td></tr>${rows}</table>`);
}

function patternCard(p, s) {
  const steps = p.notes.map(x => typeof x === 'number' ? { n: x, x: 1 } : x);
  const chips = steps.map((st, i) => `<span class="chip">${p.chord ? '' : `<b>${i+1}</b>`}${noteName(st.n)} <small>${st.n}</small>${st.x > 1 ? ` ×${st.x}` : ''}</span>`).join('');
  return card(`${timeline(s.tl, p.at, { events: s.events })}
    <div class="cols pat">
      <div>${keyboard(steps, p.chord)}<div class="seq">${chips}</div></div>
      <div><div class="kicker"><span class="tag ${p.hand}">${p.hand}</span> ${conf(p.instrument)}</div>
        <h2>${esc(p.name)} <span class="times">× ${p.times}</span></h2>
        <h3>Rhythm</h3><p>${esc(p.rhythm)}</p>
        <h3>Where</h3><p>${esc(p.where)}</p></div>
    </div>`);
}

function instrumentCard(s) {
  const ins = s.instruments.map(i => `<div class="pad"><div class="num slot" style="border-color:${LANE_COLORS[i.slot.toLowerCase()] || '#888'}">${esc(i.slot)}</div><div><b>${esc(i.name)}</b><div class="sub">${esc(i.detail)}</div></div></div>`).join('');
  const sw = s.padSwitches.map(p => `<div class="pad"><div class="num">${p.pad}</div><div><b>Oxygen pad ${p.pad}</b>: ${esc(p.does)}<div class="sub">Starts: ${conf(p.start)}<br>Flip: ${conf(p.when)}</div></div></div>`).join('');
  return card(`<div class="cols"><div><h2>Instruments</h2>${ins}</div><div><h3>Oxygen pads</h3>${oxygenGrid(s.padSwitches)}${sw}</div></div>`);
}

function samplesCard(s, rig) {
  const rows = s.samples.map(p => `<div class="pad"><div class="num">${p.pad}</div><div><b>${esc(p.sample)}</b> <small>${noteName(p.note)} · ${p.note}</small><div class="sub">${esc(p.behavior)}</div><div>${conf(p.when)}</div></div></div>`).join('');
  return card(`<div class="cols"><div><h2>Sample pads</h2><div class="kicker">Akai bank A · 00 - Transitions</div>${akaiGrid(rig.samplePads, s.samples.map(x => x.note))}</div><div>${rows}</div></div>`);
}

function effectsCard(s) {
  return card(`<h2>Effects check</h2><ul>${s.effects.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`);
}

function changeCard(s) {
  return card(`<div class="kicker">Next: ${esc(s.change.next)}</div><h2>Song change</h2>
    <ol class="steps">${s.change.steps.map(x => `<li>${conf(x)}</li>`).join('')}</ol>`);
}

function rigCard(rig) {
  return [
    card(`<div class="rigtop"><div><div class="kicker">Akai bank A · samples</div>${akaiGrid(rig.samplePads)}</div>
      <div><div class="kicker">Bank B · songs</div>${akaiBankB(rig.navPads)}</div></div>`),
    card(`<div class="cols"><div><h2>Carry a sample over</h2><ol class="steps">${rig.carryOver.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>
      <div><h3>Notes</h3><p>${esc(rig.noteNaming)}</p><p>Pad numbers here run top row then bottom row. The Akai prints them the other way round.</p></div></div>`)
  ].join('');
}

// ---------- build + navigation ----------
let state = { songs: [] };

function render(data) {
  const main = document.getElementById('songs'), menu = document.getElementById('menu');
  const total = data.songs.length;
  state.songs = [{ name: 'Rig', label: 'Rig setup' }, ...data.songs];
  let html = `<div class="song" data-i="0">${rigCard(data.rig)}</div>`;
  data.songs.forEach((s, i) => {
    let cards = songCard(s, data.rig, total);
    if (s.status === 'built') {
      cards += roadCard(s) + s.patterns.map(p => patternCard(p, s)).join('') + instrumentCard(s) + samplesCard(s, data.rig) + effectsCard(s) + changeCard(s);
    }
    html += `<div class="song" data-i="${i + 1}">${cards}</div>`;
  });
  main.innerHTML = html;
  menu.innerHTML = state.songs.map((s, i) => i === 0
    ? `<button data-go="0"><span>Pads</span></button>`
    : `<button data-go="${i}" class="${s.status === 'built' ? '' : 'off'}"><span>${s.set}. ${esc(s.name)}</span><span class="meta">${s.bpm} · ${esc(s.timeSig)}</span></button>`).join('');
  menu.onclick = e => { const b = e.target.closest('[data-go]'); if (!b) return;
    main.children[+b.dataset.go].scrollIntoView(); menu.hidden = true; };
  document.getElementById('menuBtn').onclick = () => { menu.hidden = !menu.hidden; };
  main.addEventListener('scroll', updateTitle, { passive: true });
  [...main.children].forEach(el => el.addEventListener('scroll', updateTitle, { passive: true }));
  updateTitle();
}

function updateTitle() {
  const main = document.getElementById('songs');
  const i = Math.round(main.scrollTop / main.clientHeight);
  const row = main.children[i]; if (!row) return;
  const c = Math.round(row.scrollLeft / row.clientWidth) + 1;
  const s = state.songs[i];
  document.getElementById('songName').textContent = i === 0 ? 'Pads' : `${s.set}. ${s.name}`;
  document.getElementById('cardPos').textContent = `${c}/${row.children.length}`;
}

fetch('songs.json', { cache: 'no-cache' })
  .then(r => r.json())
  .then(data => Promise.all(data.songs.filter(x => x.status === 'built').map(x =>
      fetch(`timelines/${x.id}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(tl => { x.tl = tl; }).catch(() => {})
    )).then(() => data))
  .then(render)
  .catch(err => { document.getElementById('songName').textContent = 'Could not load songs.json'; console.error(err); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
