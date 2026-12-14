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
  return card(`<h2>Road map <button class="playbtn" data-play="${s._i}" data-bar="1">▶ Play along</button></h2><div class="kicker">${esc(s.barNote)}</div>
    ${timeline(s.tl, null, { laneH: 34, h: 104, events: s.events })}${laneKey(s.tl)}
    <table class="road"><tr><td>Bars</td><td>Play</td></tr>${rows}</table>`);
}

// ---------- falling notes (keys along the bottom, notes sit above their key) ----------
function keyRange(ns, pad = 1) {
  let lo = Math.min(...ns), hi = Math.max(...ns);
  for (let i = 0; i < pad; i++) { lo--; if (isBlack(lo)) lo--; hi++; if (isBlack(hi)) hi++; }
  if (isBlack(lo)) lo--; if (isBlack(hi)) hi++;
  const whites = []; for (let n = lo; n <= hi; n++) if (!isBlack(n)) whites.push(n);
  return { lo, hi, whites };
}
// one pass of a pattern, with real timing, taken from the song timeline
function patternPass(p, s) {
  const tl = s.tl; if (!tl || !p.at?.length) return null;
  const lanes = tl.lanes.filter(l => l.lane !== 'pad');
  const lane = lanes.find(l => l.label === p.lane) ||
    lanes.find(l => p.hand === 'AK' ? l.lane === 'ak' : l.label.includes(`(${p.hand})`)) ||
    lanes.find(l => l.label.startsWith(p.hand));
  if (!lane) return null;
  const count = p.notes.reduce((t, x) => t + (typeof x === 'number' ? 1 : x.x), 0);
  const startBeat = (p.at[0][0] - 1) * tl.beatsPerBar - 0.01;
  const first = typeof p.notes[0] === 'number' ? p.notes[0] : p.notes[0].n;
  let i0 = lane.notes.findIndex(x => x[0] >= startBeat && x[2] === first);
  if (i0 < 0 || lane.notes[i0][0] > startBeat + 2 * tl.beatsPerBar) i0 = lane.notes.findIndex(x => x[0] >= startBeat);
  if (i0 < 0) return null;
  const notes = p.chord ? lane.notes.filter(x => Math.abs(x[0] - lane.notes[i0][0]) < 0.3) : lane.notes.slice(i0, i0 + count);
  const t0 = notes[0][0];
  return { notes: notes.map(([b, d, n]) => [b - t0, d, n]), color: lane.color || LANE_COLORS[lane.lane], bpb: tl.beatsPerBar, bar0: t0 / tl.beatsPerBar + 1 };
}
function fallingSVG(pass) {
  const { notes, color, bpb } = pass;
  const { whites, lo, hi } = keyRange(notes.map(x => x[2]));
  const W = 36, KH = 64, LBL = 34;
  const width = whites.length * W + LBL;
  const xOf = n => LBL + (isBlack(n) ? whites.indexOf(n - 1) * W + W * 0.68 : whites.indexOf(n) * W);
  const wOf = n => isBlack(n) ? W * 0.64 : W;
  // merge hammered repeats of one key into a single block labeled "C1 x24"
  const blocks = [];
  for (const [b, d, n] of [...notes].sort((p, q) => p[0] - q[0])) {
    const last = blocks.findLast?.(k => k.n === n) || [...blocks].reverse().find(k => k.n === n);
    if (last && last === blocks[blocks.length - 1] && b - (last.b + last.d) < 1) { last.d = b + d - last.b; last.x++; }
    else blocks.push({ b, d, n, x: 1 });
  }
  const len = Math.max(...blocks.map(k => k.b + k.d));
  const beats = Math.max(bpb, Math.ceil(len / bpb) * bpb);
  const gaps = blocks.slice(1).map((k, i) => k.b - blocks[i].b).filter(g => g > 0.05);
  const ppb = Math.min(30, Math.max(230 / beats, gaps.length ? 16 / Math.min(...gaps) : 0));
  const FALL = Math.round(beats * ppb);
  let s = `<svg class="fall" viewBox="0 0 ${width} ${FALL + KH}" xmlns="http://www.w3.org/2000/svg">`;
  for (let b = 0; b <= beats; b += bpb) {
    const y = FALL - b * ppb;
    s += `<line x1="${LBL}" x2="${width}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.18)" stroke-width="1"/>`;
    if (b < beats) s += `<text x="${LBL - 4}" y="${y - 3}" font-size="12" fill="#999" text-anchor="end">${Math.round(pass.bar0 + b / bpb)}</text>`;
  }
  for (const { b, d, n, x: reps } of blocks) {
    const y1 = FALL - b * ppb, h = Math.max(d * ppb - 2, 15), x = xOf(n) + 2, w = wOf(n) - 4;
    s += `<rect x="${x}" y="${y1 - h}" width="${w}" height="${h}" rx="3" fill="${color}" stroke="#000" stroke-width="1"/>`;
    s += `<text x="${x + w / 2}" y="${y1 - 5}" font-size="${isBlack(n) ? 10 : 12}" font-weight="700" text-anchor="middle" fill="#000">${noteName(n)}</text>`;
    if (reps > 1) s += `<text x="${x + w / 2}" y="${y1 - 19}" font-size="12" font-weight="800" text-anchor="middle" fill="#000">×${reps}</text>`;
  }
  const used = new Set(notes.map(x => x[2]));
  whites.forEach((n, i) => {
    s += `<rect x="${LBL + i * W}" y="${FALL}" width="${W}" height="${KH}" fill="#fff" stroke="#000"/>`;
    if (used.has(n)) s += `<rect x="${LBL + i * W}" y="${FALL}" width="${W}" height="${KH}" fill="${color}" fill-opacity=".75" stroke="#000"/>`;
    s += `<text x="${LBL + i * W + W / 2}" y="${FALL + KH - 8}" font-size="12" font-weight="700" text-anchor="middle" fill="#000">${noteName(n)}</text>`;
  });
  for (let n = lo; n <= hi; n++) if (isBlack(n))
    s += `<rect x="${xOf(n)}" y="${FALL}" width="${wOf(n)}" height="${KH * 0.6}" fill="#111" stroke="#000"/>` +
      (used.has(n) ? `<rect x="${xOf(n)}" y="${FALL}" width="${wOf(n)}" height="${KH * 0.6}" fill="${color}" fill-opacity=".75" stroke="#000"/>` : '');
  return s + '</svg>';
}

function patternCard(p, s, songIdx) {
  const pass = patternPass(p, s);
  const steps = p.notes.map(x => typeof x === 'number' ? { n: x, x: 1 } : x);
  const graphic = pass ? fallingSVG(pass) : keyboard(steps, p.chord);
  return card(`${timeline(s.tl, p.at, { events: s.events, h: 46 })}
    <div class="cols pat">
      <div>${graphic}</div>
      <div><div class="kicker"><span class="tag ${p.hand}">${p.hand}</span> ${conf(p.instrument)}</div>
        <h2>${esc(p.name)} <span class="times">× ${p.times}</span></h2>
        <button class="playbtn" data-play="${songIdx}" data-bar="${p.at?.[0]?.[0] || 1}">▶ Play from bar ${Math.floor(p.at?.[0]?.[0] || 1)}</button>
        <h3>Rhythm</h3><p>${esc(p.rhythm)}</p>
        <h3>Where</h3><p>${esc(p.where)}</p></div>
    </div>`);
}

// ---------- play-along slide: the whole song scrolls at tempo ----------
function chapters(s) {
  const out = [];
  (s.patterns || []).forEach(p => (p.at || []).forEach(([a]) =>
    out.push({ bar: a, label: (p.name.includes(':') ? p.name.split(':')[0] : p.name.split(' ')[0]).slice(0, 5), hand: p.hand })));
  (s.events || []).forEach(e => out.push({ bar: e.bar, label: e.label.slice(0, 4), pad: true }));
  out.sort((a, b) => a.bar - b.bar);
  return out.filter((c, i) => c.pad || !out.slice(0, i).some(o => !o.pad && o.label === c.label && c.bar - o.bar < 12 && o.hand === c.hand));
}
function playCard(s, songIdx) {
  const tl = s.tl; if (!tl) return '';
  const total = tl.bars, ch = chapters(s);
  let row = 0, lastPct = -99;
  const marks = ch.map(c => {
    const pct = (c.bar - 1) / total * 100;
    row = pct - lastPct < 4 ? (row + 1) % 2 : 0; lastPct = pct;
    return `<button class="mark ${c.pad ? 'padmark' : ''} r${row}" style="left:${pct}%" data-seek="${c.bar}">${esc(c.label)}</button>`;
  }).join('');
  return `<section class="card play" data-song="${songIdx}">
    <canvas class="pcanvas"></canvas>
    <div class="pctl">
      <button class="pp" aria-label="Play or pause">▶</button>
      <span class="pbar">Bar 1</span>
      <div class="ptrack"><div class="pfill"></div><div class="marks">${marks}</div></div>
      <button class="pspeed">100%</button>
    </div></section>`;
}

const player = { el: null, s: null, beat: 0, playing: false, speed: 1, last: 0, wake: null };
function playerBind(cardEl, s) {
  if (player.el === cardEl) return;
  playerStop();
  player.el = cardEl; player.s = s; player.beat = player.beat || 0;
  drawPlayer();
}
function playerSeek(bar) { player.beat = (bar - 1) * player.s.tl.beatsPerBar; drawPlayer(); }
function playerStart() {
  player.playing = true; player.last = performance.now();
  player.el.querySelector('.pp').textContent = '❚❚';
  navigator.wakeLock?.request('screen').then(w => player.wake = w).catch(() => {});
  requestAnimationFrame(tick);
}
function playerStop() {
  player.playing = false;
  if (player.el) player.el.querySelector('.pp').textContent = '▶';
  player.wake?.release?.(); player.wake = null;
}
function tick(now) {
  if (!player.playing) return;
  const dt = (now - player.last) / 1000; player.last = now;
  player.beat += dt * player.s.bpm / 60 * player.speed;
  const end = player.s.tl.bars * player.s.tl.beatsPerBar;
  if (player.beat >= end) { player.beat = end; playerStop(); }
  drawPlayer();
  if (player.playing) requestAnimationFrame(tick);
}
function drawPlayer() {
  const el = player.el, s = player.s, tl = s.tl; if (!el) return;
  const cv = el.querySelector('canvas'), dpr = window.devicePixelRatio || 1;
  const Wc = cv.clientWidth, Hc = cv.clientHeight;
  if (cv.width !== Math.round(Wc * dpr)) { cv.width = Math.round(Wc * dpr); cv.height = Math.round(Hc * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#0d0d0d'; g.fillRect(0, 0, Wc, Hc);
  const lanes = tl.lanes.filter(l => l.lane !== 'pad');
  if (!el._range) el._range = keyRange(lanes.flatMap(l => l.notes.map(x => x[2])), 0);
  const { lo, hi, whites } = el._range;
  const LBL = 30, KH = Math.min(70, Hc * 0.24), FALL = Hc - KH, kw = (Wc - LBL) / whites.length;
  const xOf = n => LBL + (isBlack(n) ? whites.indexOf(n - 1) * kw + kw * 0.68 : whites.indexOf(n) * kw);
  const wOf = n => isBlack(n) ? kw * 0.64 : kw;
  const bpb = tl.beatsPerBar, LA = bpb * 6, ppb = FALL / LA, t = player.beat;
  const yOf = b => FALL - (b - t) * ppb;
  g.font = '11px system-ui'; g.textAlign = 'right';
  for (let bar = Math.floor(t / bpb); bar * bpb <= t + LA; bar++) {
    const y = yOf(bar * bpb); g.strokeStyle = 'rgba(255,255,255,.15)'; g.beginPath(); g.moveTo(LBL, y); g.lineTo(Wc, y); g.stroke();
    g.fillStyle = '#888'; g.fillText(bar + 1, LBL - 4, y - 2);
  }
  (s.events || []).forEach(e => { const y = yOf((e.bar - 1) * bpb); if (y > 0 && y < FALL) {
    g.fillStyle = '#ffd54f'; g.fillRect(LBL, y - 1, Wc - LBL, 2); g.textAlign = 'left'; g.font = 'bold 13px system-ui';
    g.fillText(e.label, LBL + 4, y - 4); g.textAlign = 'right'; g.font = '11px system-ui'; } });
  const active = new Map();
  for (const l of lanes) {
    const col = l.color || LANE_COLORS[l.lane];
    for (const [b, d, n] of l.notes) {
      if (b > t + LA || b + d < t - 0.01) continue;
      if (b <= t && t < b + d) active.set(n, col);
      const y1 = Math.min(yOf(b), FALL), y0 = yOf(b + d), x = xOf(n) + 1.5, w = wOf(n) - 3, h = Math.max(y1 - y0 - 2, 4);
      g.fillStyle = col; g.fillRect(x, y1 - h, w, h); g.strokeStyle = '#000'; g.strokeRect(x, y1 - h, w, h);
      if (h > 14 && w > 16) { g.fillStyle = '#000'; g.textAlign = 'center'; g.font = 'bold 11px system-ui'; g.fillText(noteName(n), x + w / 2, y1 - 4); g.textAlign = 'right'; g.font = '11px system-ui'; }
    }
  }
  whites.forEach((n, i) => {
    g.fillStyle = '#fff'; g.fillRect(LBL + i * kw, FALL, kw, KH);
    if (active.has(n)) { g.globalAlpha = 0.75; g.fillStyle = active.get(n); g.fillRect(LBL + i * kw, FALL, kw, KH); g.globalAlpha = 1; }
    g.strokeStyle = '#000'; g.strokeRect(LBL + i * kw, FALL, kw, KH);
    if (n % 12 === 0) { g.fillStyle = '#000'; g.textAlign = 'center'; g.font = 'bold 11px system-ui'; g.fillText(noteName(n), LBL + i * kw + kw / 2, Hc - 6); g.textAlign = 'right'; g.font = '11px system-ui'; }
  });
  for (let n = lo; n <= hi; n++) if (isBlack(n)) {
    g.fillStyle = '#111'; g.fillRect(xOf(n), FALL, wOf(n), KH * 0.6);
    if (active.has(n)) { g.globalAlpha = 0.75; g.fillStyle = active.get(n); g.fillRect(xOf(n), FALL, wOf(n), KH * 0.6); g.globalAlpha = 1; }
  }
  const bar = Math.floor(t / bpb) + 1;
  el.querySelector('.pbar').textContent = `Bar ${bar}`;
  el.querySelector('.pfill').style.width = `${Math.min(100, t / (tl.bars * bpb) * 100)}%`;
}
function wirePlayers(data) {
  const main = document.getElementById('songs');
  main.addEventListener('click', e => {
    const pb = e.target.closest('[data-play]');
    if (pb) {
      const row = main.children[+pb.dataset.play + 1], pc = row.querySelector('.card.play'), s = data.songs[+pb.dataset.play];
      row.scrollLeft = pc.offsetLeft; playerBind(pc, s); playerSeek(+pb.dataset.bar); return;
    }
    const card = e.target.closest('.card.play'); if (!card) return;
    const s = data.songs[+card.dataset.song]; playerBind(card, s);
    if (e.target.closest('.pp')) { player.playing ? playerStop() : playerStart(); }
    else if (e.target.closest('[data-seek]')) playerSeek(+e.target.closest('[data-seek]').dataset.seek);
    else if (e.target.closest('.pspeed')) {
      const sp = [1, 0.75, 0.5]; player.speed = sp[(sp.indexOf(player.speed) + 1) % sp.length];
      e.target.textContent = `${Math.round(player.speed * 100)}%`;
    } else if (e.target.closest('.ptrack')) {
      const r = card.querySelector('.ptrack').getBoundingClientRect();
      playerSeek(1 + (e.clientX - r.left) / r.width * s.tl.bars);
    }
  });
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
    s._i = i;
    cards += roadCard(s) + playCard(s, i) + s.patterns.map(p => patternCard(p, s, i)).join('') + instrumentCard(s, data.rig) + samplesCard(s, data.rig) + effectsCard(s) + changeCard(s, next);
    html += `<div class="song" data-i="${i + 1}">${cards}</div>`;
  });
  main.innerHTML = html;
  menu.innerHTML = state.songs.map((s, i) => i === 0
    ? `<button data-go="0"><span>Pads</span></button>`
    : `<button data-go="${i}" class="${s.inProgress ? 'off' : ''}"><span>${s.set}. ${esc(s.name)}</span><span class="meta">${s.bpm} · ${esc(s.timeSig)}</span></button>`).join('');
  menu.onclick = e => { const b = e.target.closest('[data-go]'); if (!b) return;
    main.children[+b.dataset.go].scrollIntoView(); menu.hidden = true; };
  document.getElementById('menuBtn').onclick = () => { menu.hidden = !menu.hidden; };
  wirePlayers(data);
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
  const here = row.children[c - 1];
  if (player.el && player.el !== here) { playerStop(); }
  if (here?.classList.contains('play') && player.el !== here) { player.beat = 0; playerBind(here, state.songs[i]); }
}

fetch('songs.json', { cache: 'no-cache' })
  .then(r => r.json())
  .then(data => Promise.all(data.songs.map(x =>
      fetch(`timelines/${x.id}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(tl => { x.tl = tl; }).catch(() => {})
    )).then(() => data))
  .then(render)
  .catch(err => { document.getElementById('songName').textContent = 'Could not load songs.json'; console.error(err); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

window.addEventListener('resize', () => drawPlayer());
