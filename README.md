# PTPD Live Rig Reference

Phone practice reference for Coty's Reason live rig. Installable, works offline.

- **Edit song content:** `songs.json` only. No build step. Push the change and the site updates in about a minute.
- **Note names:** Reason naming, middle C (MIDI 60) = C3. Store notes as MIDI numbers; the app names them.
- **Mark unknowns:** put "to confirm" in any text field and it shows in yellow.
- **Repeated notes in a pattern:** use `{ "n": 36, "x": 24 }` for "C1 x24".
- **Chords:** add `"chord": true` to a pattern.
