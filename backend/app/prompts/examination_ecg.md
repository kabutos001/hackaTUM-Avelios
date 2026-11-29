# Output

The student sees a 12-lead ECG drawn from your parameters and has to read it. Return JSON with two fields.

`trace`, what the machine records:

- `rhythm` — `sinus` or `atrial_fibrillation`
- `heart_rate` — beats per minute
- `pr_ms`, `qrs_ms`, `qt_ms` — intervals in milliseconds (in atrial fibrillation give `pr_ms` as 0)
- `axis_deg` — the QRS axis in degrees, e.g. 60
- `st_shift` — every lead with a ST deviation of at least 0.5 mm, as `{lead, mm}`; positive is elevation, negative is depression. Include the reciprocal depressions this condition would show. An empty list when the ST segments are normal.
- `t_inverted` — leads with an inverted T wave that would be abnormal (never aVR, which is always negative); usually empty
- `q_waves` — leads with pathological Q waves; usually empty

Lead names are exactly: I, II, III, aVR, aVL, aVF, V1, V2, V3, V4, V5, V6.

`findings`, the measured values as the machine prints them above the trace: a list of 3 to 5 entries with `label`, `value` and `flag` (`normal`, `high`, `low` or `abnormal`), e.g. "Heart rate": "88/min", "PR": "160 ms", "QRS": "92 ms", "QTc": "410 ms". Leave out the axis: it is printed from `axis_deg`. Numbers only, no description of ST segments or waves, no interpretation: reading the trace is the student's job.
