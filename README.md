# PTPD Live Rig Reference

Reason live rig visual reference

- **Edit song content:** `songs.json` only. No build step. Push the change and the site updates in about a minute.
- **Note names:** Reason naming, middle C (MIDI 60) = C3. Store notes as MIDI numbers; the app names them.
- **Mark unknowns:** put "to confirm" in any text field and it shows in yellow.
- **Repeated notes in a pattern:** use `{ "n": 36, "x": 24 }` for "C1 x24".
- **Chords:** add `"chord": true` to a pattern.

## Rebuild from MIDI

`python3 tools/build_from_midi.py <Live Rig.mid> <Recording Rig.mid>` (needs `pip install mido`).
The Live Rig file supplies the notes you play; the Recording Rig file supplies bar lines, time signatures and part names.
It regenerates `timelines/*.json` and the sample cues, plus auto-detected patterns for songs not marked `"curated": true`.
