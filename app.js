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
  h += `<h3>Arrive</h3><p>${conf(s.arrive)}</p><h3>Leave</h3><p>${conf(s.leave)}</p>`;
  if (s.confirm?.length) h += `<div class="tbc"><b>To confirm</b><ul>${s.confirm.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>`;
  if (s.set === 1) h += `<h3>Pre-show</h3><ol>${rig.preShow.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
  return card(h + `<p class="hint">Swipe left for cards · up/down for songs</p>`);
}

function roadCard(s) {
  const rows = s.roadmap.map(r => `<tr><td>${esc(r.bars)}</td><td>${r.lh ? `<div class="lh">LH ${esc(r.lh)}</div>` : ''}${r.rh ? `<div class="rh">RH ${esc(r.rh)}</div>` : ''}${r.pad ? `<div class="confirm">PAD ${esc(r.pad)}</div>` : ''}</td></tr>`).join('');
  return card(`<h2>Road map</h2><div class="kicker">${esc(s.barNote)}</div><table class="road"><tr><td>Bars</td><td>Play</td></tr>${rows}</table>`);
}

function patternCard(p) {
  const steps = p.notes.map(x => typeof x === 'number' ? { n: x, x: 1 } : x);
  const chips = steps.map((st, i) => `<span class="chip">${p.chord ? '' : `<b>${i+1}</b>`}${noteName(st.n)} <small>${st.n}</small>${st.x > 1 ? ` ×${st.x}` : ''}</span>`).join('');
  return card(`<div class="kicker"><span class="tag ${p.hand}">${p.hand}</span> ${conf(p.instrument)}</div>
    <h2>${esc(p.name)}</h2>
    <div class="times">× ${p.times}</div>
    ${keyboard(steps, p.chord)}
    <div class="seq">${chips}</div>
    <h3>Rhythm</h3><p>${esc(p.rhythm)}</p>
    <h3>Where</h3><p>${esc(p.where)}</p>`);
}

function instrumentCard(s) {
  const ins = s.instruments.map(i => `<div class="pad"><div class="num" style="border-color:var(--${i.slot.toLowerCase()})">${esc(i.slot)}</div><div><b>${esc(i.name)}</b><div class="sub">${esc(i.detail)}</div></div></div>`).join('');
  const sw = s.padSwitches.map(p => `<div class="pad"><div class="num">${p.pad}</div><div><b>Oxygen pad ${p.pad}</b>: ${esc(p.does)}<div class="sub">Starts: ${conf(p.start)}<br>Flip: ${conf(p.when)}</div></div></div>`).join('');
  return card(`<h2>Instruments</h2>${ins}<h3>Oxygen top pads</h3>${sw}`);
}

function samplesCard(s) {
  const rows = s.samples.map(p => `<div class="pad"><div class="num">${p.pad}</div><div><b>${esc(p.sample)}</b> <small>${noteName(p.note)} · ${p.note}</small><div class="sub">${esc(p.behavior)}</div><div>${conf(p.when)}</div></div></div>`).join('');
  return card(`<h2>Sample pads</h2><div class="kicker">Akai bank A · 00 - Transitions</div>${rows}`);
}

function effectsCard(s) {
  return card(`<h2>Effects check</h2><ul>${s.effects.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`);
}

function changeCard(s) {
  return card(`<div class="kicker">Next: ${esc(s.change.next)}</div><h2>Song change</h2>
    <ol class="steps">${s.change.steps.map(x => `<li>${conf(x)}</li>`).join('')}</ol>`);
}

function rigCard(rig) {
  const nav = rig.navPads.map(p => `<div class="pad"><div class="num">${p.note}</div><div><b>${esc(p.label)}</b><div class="sub">${esc(p.where)} · ${noteName(p.note)}</div></div></div>`).join('');
  const pads = rig.samplePads.map(p => `<div class="pad"><div class="num">${p.pad}</div><div><b>${esc(p.sample)}</b> <small>${noteName(p.note)} · ${p.note}</small><div class="sub">${esc(p.songs)}: ${esc(p.behavior)}</div></div></div>`).join('');
  return [
    card(`<div class="kicker">Rig</div><h2>Pre-show check</h2><ol class="steps">${rig.preShow.map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="hint">${esc(rig.noteNaming)}</p>`),
    card(`<h2>Akai bank B</h2>${nav}<h3>Carry a sample over</h3><ol class="steps">${rig.carryOver.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`),
    card(`<h2>Akai bank A samples</h2>${pads}`)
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
      cards += roadCard(s) + s.patterns.map(patternCard).join('') + instrumentCard(s) + samplesCard(s) + effectsCard(s) + changeCard(s);
    }
    html += `<div class="song" data-i="${i + 1}">${cards}</div>`;
  });
  main.innerHTML = html;
  menu.innerHTML = state.songs.map((s, i) => i === 0
    ? `<button data-go="0"><span>Rig setup</span></button>`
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
  document.getElementById('songName').textContent = i === 0 ? 'Rig setup' : `${s.set}. ${s.name}`;
  document.getElementById('cardPos').textContent = `${c}/${row.children.length}`;
}

fetch('songs.json', { cache: 'no-cache' })
  .then(r => r.json()).then(render)
  .catch(err => { document.getElementById('songName').textContent = 'Could not load songs.json'; console.error(err); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
