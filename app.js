// PTPD Live Rig reference. All content comes from songs.json.
const short = n => n.replace(/^The /, '').replace('Transitions', 'Trans.');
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
const LANE_COLORS = { ak: '#f7941d', intro: '#f7941d', lh: '#a4c64a', rh: '#1fb8a2', pad: '#ffd54f' };
function timeline(tl, at, opts = {}) {
  if (!tl) return '';
  const bpb = tl.beatsPerBar, ev = opts.events || [], bars = Math.max(tl.bars, ...ev.map(e => e.bar + 6)), LH = opts.laneH || 26, RULER = 4, PX = 8;  // PX = svg units per bar
  const lanes = tl.lanes, W = bars * PX, H = lanes.length * LH + RULER;
  let svg = `<svg class="tl" style="height:${opts.h || 60}px" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">`;
  svg += `<rect width="${W}" height="${H}" fill="#2b2f36"/>`;
  lanes.forEach((ln, li) => {
    const y0 = RULER + li * LH, col = ln.color || LANE_COLORS[ln.lane] || '#999';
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
const laneKey = tl => tl ? `<div class="lanekey">${tl.lanes.map(l => `<span><i style="background:${l.color || LANE_COLORS[l.lane]}"></i>${esc(l.label)}</span>`).join('')}</div>` : '';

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
// Oxygen Pro 61: 2 rows x 8 pads (1-8 top, 9-16 bottom), bank buttons, 9 sliders.
function oxygenGrid(ox, set) {
  let h = '<div class="oxy">';
  for (let i = 1; i <= 16; i++) {
    const job = ox.pads[i];
    const mine = set === undefined || i === 8 || i === 9 + set;
    h += job ? `<div class="opad on ${i === 8 ? 'all' : ''} ${mine ? '' : 'dim'}"><b>${i}</b><span>${i === 8 ? 'Kill all' : esc(short(job.replace('Kill ', '').replace(/^\d\d /, '')))}</span></div>`
             : `<div class="opad off"><b>${i}</b></div>`;
  }
  return h + '</div>';
}
function sliders(ox, set) {
  return `<div class="sliders">${ox.sliders.map((lab, i) => {
    const mine = set === undefined || i === set || i === 8;
    return `<div class="sl ${mine ? 'on' : 'dim'}"><div class="track"><div class="cap"></div></div><b>${i + 1}</b><span>${esc(short(lab.replace(/^0\d /, '')))}</span></div>`;
  }).join('')}</div>`;
}

// ---------- cards ----------
const card = (html) => `<section class="card">${html}</section>`;

function songCard(s, total, prev, next) {
  let h = `<div class="kicker">Set ${s.set} of ${total} · ${esc(s.combinator)}</div><h2 class="big">${esc(s.name)}</h2>
  <div class="stats">
    <div class="stat"><div class="lbl">Tempo</div><div class="big">${s.bpm}</div></div>
    <div class="stat"><div class="lbl">Time</div><div class="big">${esc(s.timeSig)}</div></div>
  </div>`;
  const inCarry = prev?.samples?.find(x => x.carry), outCarry = s.samples?.find(x => x.carry);
  const arrive = !prev ? 'Opens the set.' : inCarry ? `${inCarry.sample} (Akai pad ${inCarry.pad}) is still ringing from ${prev.name}.` : `Clean start after ${prev.name}.`;
  const leave = !next ? 'Ends the set.' : outCarry ? `${outCarry.sample} (Akai pad ${outCarry.pad}) rings into ${next.name}.` : `Clean ending into ${next.name}.`;
  let r = `<h3>Arrive</h3><p>${esc(arrive)}</p><h3>Leave</h3><p>${esc(leave)}</p>`;
  if (s.inProgress) r += `<div class="tbc">Still in progress: notes and patterns will change.</div>`;
  if (!s.curated) r += `<p class="hint">Patterns on this song are auto-detected from the Live Rig MIDI. Tell me what to rename, merge or drop.</p>`;
  return card(`<div class="cols"><div>${h}</div><div>${r}</div></div>`);
}

function roadCard(s) {
  const rows = s.roadmap.map(r => `<tr><td>${esc(r.bars)}</td><td>${r.ak ? `<div class="ak">AK ${esc(r.ak)}</div>` : ''}${r.lh ? `<div class="lh">LH ${esc(r.lh)}</div>` : ''}${r.rh ? `<div class="rh">RH ${esc(r.rh)}</div>` : ''}${r.pad ? `<div class="padrow">${esc(r.pad)}</div>` : ''}</td></tr>`).join('');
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

function instrumentCard(s, rig) {
  const ins = s.instruments.map(i => `<div class="pad"><div class="num slot" style="border-color:${LANE_COLORS[i.slot.toLowerCase()] || '#888'}">${esc(i.slot)}</div><div><b>${esc(i.name)}</b><div class="sub">${conf(i.detail)}</div></div></div>`).join('');
  const ox = rig.oxygen;
  return card(`<div class="cols"><div><h2>Instruments</h2>${ins}<p class="sub">${esc(ox.knobs)}. <span class="confirm">Knob order to confirm</span></p></div>
    <div><h3>Oxygen</h3>${oxygenGrid(ox, s.set)}
      <p class="sub">Pad ${9 + s.set} kills ${esc(s.name)}. Pad 8 kills everything. Slider ${s.set + 1} is ${esc(s.name)}'s volume.</p>
      ${sliders(ox, s.set + 0)}</div></div>`);
}

function samplesCard(s, rig) {
  if (!s.samples.length) return card(`<h2>Sample pads</h2><p class="empty">No samples in this song.</p>`);
  const rows = s.samples.map(p => `<div class="pad"><div class="num">${p.pad}</div><div><b>${esc(p.sample)}</b> <small>${noteName(p.note)} · ${p.note}</small><div class="sub">${esc(p.behavior)}</div><div>${conf(p.when)}</div></div></div>`).join('');
  return card(`<div class="cols"><div><h2>Sample pads</h2><div class="kicker">Akai bank A · 00 - Transitions</div>${akaiGrid(rig.samplePads, s.samples.map(x => x.note))}</div><div>${rows}</div></div>`);
}

function effectsCard(s) {
  return card(`<h2>Effects check</h2><div class="kicker">Tempo unsync list</div><ul class="fx">${s.effects.map(e => `<li class="${e.startsWith('✓') ? 'done' : ''}">${esc(e)}</li>`).join('')}</ul>`);
}

function changeCard(s, next) {
  if (!next) return card(`<h2>End of set</h2><ol class="steps"><li>Let the last sound ring out</li><li>Kill anything still ringing: Oxygen pad 8</li></ol>`);
  const carry = s.samples.find(x => x.carry);
  const steps = [];
  if (carry) steps.push(`Hit ${carry.sample} on Akai pad ${carry.pad} (bar ${carry.bars[carry.bars.length - 1].toFixed(0)})`);
  steps.push('Press the Oxygen Next bank button');
  steps.push(`Check Reason shows ${next.combinator}`);
  steps.push(carry ? `Let ${carry.sample} ring. Kill it with Oxygen pad 9 (00 Transitions) if needed` : `If ${s.name} is still ringing: Oxygen pad ${9 + s.set}`);
  return card(`<div class="kicker">Next: ${esc(next.name)}</div><h2>Song change</h2><ol class="steps">${steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`);
}

function rigCard(rig) {
  const ox = rig.oxygen;
  return [
    card(`<div class="kicker">Akai bank A · samples (00 - Transitions)</div><div class="rigtop">${akaiGrid(rig.samplePads)}</div>`),
    card(`<div class="cols wideleft"><div><div class="kicker">Oxygen pads · bottom row kills that song's ringing sounds</div>${oxygenGrid(ox)}
        <div class="bankbtns"><span>Bank ◀ ${esc(ox.bank.prev)}</span><span>Bank ▶ ${esc(ox.bank.next)}</span></div>
        <p class="sub">Pads 1-7: no assignment. ${esc(ox.knobs)}.</p></div>
      <div><div class="kicker">Oxygen sliders · volume</div>${sliders(ox)}</div></div>`),
    card(`<div class="cols"><div><h2>Carry a sample over</h2><ol class="steps">${rig.carryOver.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>
      <div><h3>Notes</h3><p>${esc(rig.noteNaming)}</p><p>Akai pad numbers run top row, then bottom row. The Akai prints them the other way round.</p></div></div>`)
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
    const prev = data.songs[i - 1], next = data.songs[i + 1];
    let cards = songCard(s, total, prev, next);
    cards += roadCard(s) + s.patterns.map(p => patternCard(p, s)).join('') + instrumentCard(s, data.rig) + samplesCard(s, data.rig) + effectsCard(s) + changeCard(s, next);
    html += `<div class="song" data-i="${i + 1}">${cards}</div>`;
  });
  main.innerHTML = html;
  menu.innerHTML = state.songs.map((s, i) => i === 0
    ? `<button data-go="0"><span>Pads</span></button>`
    : `<button data-go="${i}" class="${s.inProgress ? 'off' : ''}"><span>${s.set}. ${esc(s.name)}</span><span class="meta">${s.bpm} · ${esc(s.timeSig)}</span></button>`).join('');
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
  .then(data => Promise.all(data.songs.map(x =>
      fetch(`timelines/${x.id}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(tl => { x.tl = tl; }).catch(() => {})
    )).then(() => data))
  .then(render)
  .catch(err => { document.getElementById('songName').textContent = 'Could not load songs.json'; console.error(err); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
