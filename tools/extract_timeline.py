"""Pull a song's tracks out of the combined MIDI for the timeline graphic.

Usage: python3 tools/extract_timeline.py <file.mid> <song-id> <first-beat> <beats-per-bar> \
          "<MIDI track name>=<lane label>=<lane key>" [...]

Writes notes as [startBeat, lengthBeats, midi] relative to the song's first beat
into timelines/<song-id>.json (generated, don't hand-edit). Needs: pip install mido
"""
import json, sys, pathlib, mido

mid, song_id, first, bpb, *lanes = sys.argv[1:]
first, bpb = float(first), int(bpb)
m = mido.MidiFile(mid); tpb = m.ticks_per_beat
tracks = {t.name.strip(): t for t in m.tracks}
out = []
for spec in lanes:
    name, label, key = spec.split('=')
    tick, on, notes = 0, {}, []
    for msg in tracks[name]:
        tick += msg.time
        if msg.type == 'note_on' and msg.velocity > 0:
            on[msg.note] = tick
        elif msg.type in ('note_off', 'note_on') and msg.note in on:
            s = on.pop(msg.note)
            notes.append([round(s / tpb - first, 2), round(max((tick - s) / tpb, 0.1), 2), msg.note])
    notes.sort()
    out.append({"lane": key, "label": label, "notes": notes})

tl = {"song": song_id, "beatsPerBar": bpb, "lanes": out,
      "bars": int(max(n[0] + n[1] for l in out for n in l['notes']) // bpb) + 2}
d = pathlib.Path(__file__).resolve().parent.parent / 'timelines'
d.mkdir(exist_ok=True)
txt = json.dumps(tl, separators=(',', ':'))
txt = txt.replace('{"lane"', '\n{"lane"')
(d / f'{song_id}.json').write_text(txt + '\n')
print(song_id, {l['label']: len(l['notes']) for l in out}, 'bars:', tl['bars'])
