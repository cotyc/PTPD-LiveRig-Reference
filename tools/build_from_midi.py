"""Build song data for the reference app from Coty's MIDI exports.

    pip install mido
    python3 tools/build_from_midi.py <live-rig.mid> <recording-rig.mid>

- Live Rig MIDI: what gets played live. One track per Combinator ("#0 Transitions",
  "#1 (3) Salome", ...). Fixed 140 BPM, no time signatures, so it supplies the notes.
- Recording Rig MIDI: one track per part, with true tempos and time signatures. It supplies
  bar lines (where bar 1 of each song falls) and the part names used for timeline lanes.

Writes timelines/<song>.json and refreshes the generated fields in songs.json
(timeline lanes, sample cues, events, and auto-detected patterns + road map for songs
that are not marked "curated": true). Hand-written fields in songs.json are kept.
"""
import collections, json, pathlib, re, sys
import mido

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Song config: live track, recording part-name prefix, recording song window (beats), beats per bar.
# Live Rig note lanes per song. Reason's MIDI export merges every note lane into one track,
# so each lane is rebuilt from the Recording Rig part its notes match.
#   lanes: (lane name, hand, recording parts or None for any, (from bar, to bar) or None)
#   first matching rule wins; notes that match no part go to `fallback`.
#   ak: name of this song's lane on the 00 Transitions track (played on the Akai keys)
SONGS = [
    dict(id='salome', live='#1 (3) Salome', rec='Coty Song 3', win=(1700, 2792), bpb=3, ak='01 - Organ',
         lanes=[('Warbler', 'LH', ['LH'], None), ('Dissonance', 'RH', ['RH'], None)], fallback='Warbler'),
    dict(id='the-road', live='#2 (5) The Road', rec='Coty Song 5 ', win=(3782, 4547), bpb=3,
         lanes=[('Dist Bass', 'LH', ['LH Bass', 'RH Glitch'], None), ('Dissonance', 'RH', ['RH Dissonant'], None)],
         fallback='Dissonance'),
    dict(id='mothers', live='#3 (4) Mothers', rec='Coty Song 4', win=(2792, 3782), bpb=3,
         lanes=[('Rhodes', 'LH', ['LH', 'AK Intro'], None), ('Growler', 'RH', ['RH', 'RH Bass'], None),
                ('Pulser', 'RH', ['RH Ending'], None)], fallback='Pulser'),
    dict(id='your-gift', live='#4 (1) Your Gift', rec='Coty Song 1', win=(0, 768), bpb=4,
         lanes=[('Dist Bass', 'LH', None, None)], fallback='Dist Bass'),
    dict(id='moment', live='#5 (5.2) Moment', rec='5.2', win=(4547, 4751), bpb=4,
         lanes=[('Ghostly Piano', 'RH', None, None)], fallback='Ghostly Piano'),
    dict(id='the-adelaide', live='#6 (2) The Adelaide', rec='Coty Song 2', win=(768, 1700), bpb=4, ak='06 - Dissonance',
         lanes=[('WarblerBass', 'LH', ['Left Hand', 'Left Hand Bass'], None),
                ('Dissonance', 'RH', ['Right Hand Arp', 'Right Hand'], None)], fallback='WarblerBass'),
    dict(id='untitled', live='#7 (6) Untitled', rec='Coty Song 6', win=(4751, 5702), bpb=3, ak='07 - Feedback',
         pads_are_keys=True,   # Feedback sits on notes 48-55 until it is transposed
         lanes=[('Whiner', 'LH', None, (0, 25)),
                ('Piano Strings', 'RH', ['LH Piano', 'RH Piano'], None),
                ('Piano Strings', 'RH', ['Bass Alt'], (196, 230)),   # Whiner layers on via a Combinator switch
                ('Guitar Pad', 'RH', ['Guitar Pad'], None),
                ('Bass', 'LH', ['Bass', 'Bass Alt'], None)], fallback='Bass'),
]
DIALOGUE_NOTES = {48, 54}          # Akai pads 1 and 7
PAD_NOTES = range(48, 56)          # Akai bank A sample pads on the Transitions track
LANE_COLORS = ['#a4c64a', '#1fb8a2', '#ce93d8', '#4fc3f7', '#ff8a65', '#fff176']
AK_COLOR, PAD_COLOR = '#f7941d', '#ffd54f'


def read_tracks(path):
    m = mido.MidiFile(path); tpb = m.ticks_per_beat; out = {}
    for t in m.tracks:
        tick, on, ns = 0, {}, []
        for x in t:
            tick += x.time
            if x.type == 'note_on' and x.velocity > 0:
                if x.note in on:
                    s = on.pop(x.note); ns.append([s / tpb, (tick - s) / tpb, x.note])
                on[x.note] = tick
            elif x.type in ('note_off', 'note_on') and x.note in on:
                s = on.pop(x.note); ns.append([s / tpb, max((tick - s) / tpb, 0.05), x.note])
        for n, s in on.items():
            ns.append([s / tpb, 1.0, n])
        if ns:
            out[t.name.strip()] = sorted(ns)
    return out


def best_shift(live, rec):
    """Offset (recording beat - live beat), allowing parts that moved by whole octaves."""
    h = collections.Counter(); by = collections.defaultdict(list)
    for b, _, n in rec: by[n].append(b)
    for tr in range(-36, 37, 12):
        for b, _, n in live:
            for rb in by[n - tr]: h[round(rb - b, 2)] += 1
    return h.most_common(1)[0][0] if h else 0


def part_label(trackname, prefix):
    s = re.sub(r'Coty|Song\s*[\d.]+|-', ' ', trackname)
    return re.sub(r'\s+', ' ', s).strip() or trackname


def assign_parts(live, rec_parts, shift):
    """Label each live note with the recording part it came from (parts may be transposed)."""
    TOL = 0.08
    def hit(times, b):
        return any(abs(t - b) <= TOL for t in times)
    live_by = collections.defaultdict(list)
    for b, _, n in live: live_by[n].append(b + shift)
    keyed = []   # (part, transpose, notes)
    for name, notes in rec_parts.items():
        best = (0, 0)
        for tr in range(-36, 37, 12):
            c = sum(hit(live_by[n + tr], b) for b, _, n in notes)
            if c > best[1]: best = (tr, c)
        if best[1] >= max(3, 0.3 * len(notes)):
            keyed.append((best[1], name, best[0], notes))
    keyed.sort(reverse=True)     # bigger parts claim shared notes first
    out = []
    for b, _, n in live:
        lab = None
        for _, name, tr, notes in keyed:
            if any(nn + tr == n and abs(bb - (b + shift)) <= TOL for bb, _, nn in notes):
                lab = name; break
        out.append(lab)
    # notes with no exact match: give them to the part that is playing nearby in the same range
    spans = {}
    for (b, _, n), lab in zip(live, out):
        if lab: spans.setdefault(lab, []).append((b, n))
    for i, ((b, _, n), lab) in enumerate(zip(live, out)):
        if lab: continue
        best = None
        for name, pts in spans.items():
            lo, hi = min(p for _, p in pts), max(p for _, p in pts)
            if not lo - 2 <= n <= hi + 2: continue
            gap = min(abs(bb - b) for bb, _ in pts)
            if gap <= 200 and (best is None or gap < best[0]): best = (gap, name)
        if best: out[i] = best[1]
    return out


# ---------- pattern detection ----------
def compress(seq):
    out = []
    for n in seq:
        if out and out[-1][0] == n: out[-1][1] += 1
        else: out.append([n, 1])
    return out


def find_units(tokens):
    """Greedy left-to-right over note runs: take the unit that repeats back-to-back the most.
    tokens are (pitch, run length); units compare by pitch only so run lengths can drift."""
    P = [p for p, _ in tokens]; i, segs, N = 0, [], len(P)
    while i < N:
        best = None
        for k in range(1, 17):
            if i + 2 * k > N: break
            unit = P[i:i + k]; r = 1
            while P[i + r * k:i + (r + 1) * k] == unit: r += 1
            if r >= 2 and (best is None or k * r > best[0] * best[1] * 1.15):
                best = (k, r)
        if best:
            segs.append((i, best[0], best[1])); i += best[0] * best[1]
        elif tokens[i][1] >= 4:                      # pedal: one note hammered
            segs.append((i, 1, 1)); i += 1
        else:
            i += 1
    return segs


def canon(unit):
    rots = [tuple(unit[j:] + unit[:j]) for j in range(len(unit))]
    return min(rots)


def rhythm_word(iois):
    if not iois: return 'held'
    iois = sorted(iois); m = iois[len(iois) // 2]
    for v, w in [(0.25, '16th notes'), (0.5, '8th notes'), (1, 'quarter notes'), (2, 'half notes')]:
        if m <= v * 1.25: return w
    return 'long notes'


def note_name(n):
    return ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][n % 12] + str(n // 12 - 2)


def detect_patterns(lane_notes, bpb, hand, label):
    toks, idx = [], []          # runs of one pitch, and the note index where each run starts
    for j, (_, _, n) in enumerate(lane_notes):
        if toks and toks[-1][0] == n: toks[-1][1] += 1
        else: toks.append([n, 1]); idx.append(j)
    idx.append(len(lane_notes))
    def split_gaps(i, k, r):
        """Break a run of passes wherever a pass starts more than 2 bars after the last one ended."""
        out, start, cnt = [], i, 1
        for p in range(1, r):
            prev_end = lane_notes[idx[i + p * k] - 1]; nxt = lane_notes[idx[i + p * k]][0]
            if nxt - (prev_end[0] + prev_end[1]) > 2 * bpb:
                out.append((start, k, cnt)); start, cnt = i + p * k, 1
            else:
                cnt += 1
        out.append((start, k, cnt))
        return out
    groups = collections.OrderedDict()
    runs = [x for i, k, r in find_units(toks) for x in (split_gaps(i, k, r) if r > 1 else [(i, k, r)])]
    for i, k, r in runs:
        key = canon([p for p, _ in toks[i:i + k]]) if k > 1 else ('pedal', toks[i][0])
        groups.setdefault(key, []).append((i, k, r))
    total = len(lane_notes); pats = []
    for key, occ in groups.items():
        n_cov = sum(idx[i + k * r] - idx[i] for i, k, r in occ)
        if n_cov < max(8, 0.06 * total): continue
        at, where, iois, passes = [], [], [], 0
        for i, k, r in occ:
            j0, j1 = idx[i], idx[i + k * r] - 1
            s0 = lane_notes[j0][0]; e0 = lane_notes[j1][0] + lane_notes[j1][1]
            b0 = max(1, int(s0 // bpb + 1e-6) + 1); b1 = max(b0, int((e0 - 0.01) // bpb) + 1)
            at.append([round(max(s0, 0) / bpb + 1, 2), round(e0 / bpb + 1, 2)])
            where.append(f"{b0}-{b1}" + (f" (x{r})" if r > 1 else ''))
            passes += r
            seg = lane_notes[j0:j1 + 1]
            iois += [y[0] - x[0] for x, y in zip(seg, seg[1:]) if y[0] - x[0] > 0.05]
        i, k, r = occ[0]
        unit = toks[i:i + k]
        unit_beats = lane_notes[idx[i + k]][0] - lane_notes[idx[i]][0] if idx[i + k] < total and r > 1 else 0
        bars = unit_beats / bpb
        notes = [p if x == 1 else {'n': p, 'x': x} for p, x in unit]
        rw = rhythm_word(iois).capitalize()
        if 0.75 <= bars <= 16: rw += f", about {bars:.0f} bar{'s' if round(bars) != 1 else ''} per pass"
        pats.append(dict(hand=hand, lane=label, notes=notes, times=passes, at=at,
                         where='Bars ' + ', '.join(where), rhythm=rw + '.',
                         first=idx[occ[0][0]], covered=n_cov))
    pats.sort(key=lambda p: -p['covered'])
    return sorted(pats[:5], key=lambda p: p['first'])


def main(live_path, rec_path):
    LIVE, REC = read_tracks(live_path), read_tracks(rec_path)
    trans = LIVE.get('#0 Transitions', [])
    data = json.loads((ROOT / 'songs.json').read_text())
    pads = {p['note']: p for p in data['rig']['samplePads']}
    songs = {s['id']: s for s in data['songs']}

    # where bar 1 of each song sits in the live file
    starts = {}
    for cfg in SONGS:
        live = LIVE[cfg['live']]; a, b = cfg['win']
        rec = [n for k, v in REC.items() if cfg['rec'] in k and 'Guide' not in k for n in v if a <= n[0] < b]
        starts[cfg['id']] = a - best_shift(live, rec)
    order = [c['id'] for c in SONGS]

    for idx, cfg in enumerate(SONGS):
        sid, bpb = cfg['id'], cfg['bpb']; s = songs[sid]
        t0 = starts[sid]
        t1 = starts[order[idx + 1]] if idx + 1 < len(order) else 1e9
        live = [[b - t0, d, n] for b, d, n in LIVE[cfg['live']]]
        a, b = cfg['win']
        rec_parts = {k: [[x[0] - a, x[1], x[2]] for x in v if a <= x[0] < b]
                     for k, v in REC.items() if cfg['rec'] in k and 'Guide' not in k}
        rec_parts = {k: v for k, v in rec_parts.items() if v}
        labels = assign_parts(live, rec_parts, 0)
        lanes = collections.OrderedDict()
        win = lambda x: (t0 - 4 if idx else -1) <= x < t1 - 4
        pads_keys = cfg.get('pads_are_keys')
        ak = [[round(x - t0, 2), round(d, 2), n] for x, d, n in trans
              if win(x) and (pads_keys or n not in PAD_NOTES)]
        if ak:
            lanes['ak'] = dict(lane='ak', label=cfg.get('ak', 'Akai keys'), hand='AK', color=AK_COLOR, notes=ak)
        hands = {}
        for name, hand, _, _ in cfg['lanes']:
            if name not in lanes:
                lanes[name] = dict(lane='part', label=name, hand=hand, color=LANE_COLORS[len(lanes) - (1 if ak else 0)], notes=[])
        for (b0, d, n), lab in zip(live, labels):
            part = part_label(lab, cfg['rec']) if lab else None
            bar = b0 / bpb + 1
            dest = cfg['fallback']
            if part:
                for name, hand, parts, bars in cfg['lanes']:
                    if (parts is None or part in parts) and (bars is None or bars[0] <= bar < bars[1]):
                        dest = name; break
            elif cfg['lanes'][0][3]:      # bar-only rules still apply to unmatched notes
                for name, hand, parts, bars in cfg['lanes']:
                    if parts is None and bars and bars[0] <= bar < bars[1]:
                        dest = name; break
            lanes[dest]['notes'].append([round(b0, 2), round(d, 2), n])
        for k in [k for k, l in lanes.items() if not l['notes']]:
            del lanes[k]
        # sample pad hits on the Transitions track, split like the note lanes
        hits = [] if pads_keys else [[round(x - t0, 2), round(d, 2), n] for x, d, n in trans
                                     if t0 - 4 <= x < t1 - 4 and n in PAD_NOTES]
        for lname, sel in (('Samples', lambda n: n not in DIALOGUE_NOTES), ('Dialogue', lambda n: n in DIALOGUE_NOTES)):
            sub = [h for h in hits if sel(h[2])]
            if sub:
                lanes['pad-' + lname] = dict(lane='pad', label=lname, hand='', color=PAD_COLOR if lname == 'Samples' else '#ffab40', notes=sub)
        s['instruments'] = [dict(slot=l['hand'], name=l['label'],
                                 detail=(cfg.get('details', {}).get(l['label']) or
                                         ('Akai keys, from 00 Transitions' if l['lane'] == 'ak' else '')))
                            for l in lanes.values() if l['lane'] != 'pad']

        end_beat = max(x[0] + x[1] for l in lanes.values() for x in l['notes'] if l['lane'] != 'pad')
        tl = dict(song=sid, beatsPerBar=bpb, bars=int(end_beat // bpb) + 2,
                  lanes=[dict(lane=l['lane'], label=l['label'], hand=l['hand'], color=l['color'],
                              notes=sorted(l['notes'])) for l in lanes.values()])
        (ROOT / 'timelines').mkdir(exist_ok=True)
        txt = json.dumps(tl, separators=(',', ':')).replace('{"lane"', '\n{"lane"')
        (ROOT / 'timelines' / f'{sid}.json').write_text(txt + '\n')

        # samples + events
        samples, events = [], []
        runs = collections.OrderedDict()
        for x, d, n in hits:
            runs.setdefault(n, []).append((x, d))
        for n, hs in runs.items():
            p = pads[n]; bars_ = [x / bpb + 1 for x, _ in hs]
            last_end = (hs[-1][0] + hs[-1][1]) / bpb + 1
            carry = last_end > (t1 - t0) / bpb + 1
            when = (f"Bar {bars_[0]:.0f}" if len(hs) == 1 else
                    f"{len(hs)} hits, bars {bars_[0]:.0f}-{bars_[-1]:.0f}")
            if carry: when += f". Rings into {songs[order[idx + 1]]['name']}"
            samples.append(dict(pad=p['pad'], note=n, sample=p['sample'], behavior=p['behavior'],
                                when=when, bars=[round(v, 2) for v in bars_], carry=carry))
            events.append(dict(bar=round(bars_[0], 2), label=p['sample']))
        s['samples'] = samples
        s['events'] = events
        s['timeSig'] = f"{bpb}/4"

        # auto patterns + road map for songs not curated by hand
        if not s.get('curated'):
            pats, letter = [], 0
            for l in tl['lanes']:
                if l['lane'] == 'pad' or len(l['notes']) < 6: continue
                hand = l['hand']
                found = detect_patterns(l['notes'], bpb, hand, l['label'])
                if not found and len(l['notes']) <= 48:      # short, through-composed part: show it whole
                    ns = l['notes']; b0 = int(ns[0][0] // bpb) + 1; b1 = int(ns[-1][0] // bpb) + 1
                    found = [dict(hand=hand, lane=l['label'], notes=[n for _, _, n in ns], times=1,
                                  at=[[round(ns[0][0] / bpb + 1, 2), round((ns[-1][0] + ns[-1][1]) / bpb + 1, 2)]],
                                  where=f"Bars {b0}-{b1}", rhythm='Through-composed: play it as written.', first=0, covered=len(ns))]
                for p in found:
                    p['id'] = f"{sid}-{letter}"; p['name'] = f"{chr(65 + letter)}: {l['label']}"
                    p['instrument'] = l['label']; letter += 1
                    pats.append(p)
            for p in pats:
                p.pop('first', None); p.pop('covered', None)
            s['patterns'] = pats
            rows = []
            for p in pats:
                for (a_, e_), w in zip(p['at'], p['where'][5:].split(', ')):
                    rng, _, mult = w.partition(' ')
                    rows.append((a_, rng, f"{p['name'].split(':')[0]} {mult.strip('()') or 'x1'} ({p['lane']})", p['hand']))
            for smp in samples:
                rows.append((smp['bars'][0], f"{smp['bars'][0]:.0f}", None, f"Akai pad {smp['pad']}: {smp['sample']}"))
            rows.sort(key=lambda r: r[0])
            road = []
            for a_, bars_txt, txt_, hand in rows:
                if txt_ is None: road.append(dict(bars=bars_txt, pad=hand))
                else: road.append({'bars': bars_txt, hand.lower(): txt_})
            s['roadmap'] = road
        print(f"{sid:13} bar1 @ live beat {t0:8.2f}  lanes: " +
              ', '.join(f"{l['label']}={len(l['notes'])}" for l in tl['lanes']) +
              f"  patterns: {len(s.get('patterns', []))}")

    txt = json.dumps(data, indent=2, ensure_ascii=False)
    txt = re.sub(r'\[\s+([-\d.,\s]+?)\s+\]', lambda m: '[' + ' '.join(m.group(1).split()) + ']', txt)
    txt = re.sub(r'\[\s*((?:\[[-\d., ]+\],?\s*)+)\]', lambda m: '[' + ', '.join(re.findall(r'\[[^\]]*\]', m.group(1))) + ']', txt)
    (ROOT / 'songs.json').write_text(txt + '\n')


if __name__ == '__main__':
    main(*sys.argv[1:3])
