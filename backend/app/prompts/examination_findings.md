# Output

Return JSON with one field, `findings`: a list of 1 to 8 entries, as few as the request needs, each with

- `label` — what was measured or examined, e.g. "Blood pressure", "Heart sounds", "Haemoglobin".
- `value` — the result, e.g. "152/94 mmHg", "S1 and S2 normal, no murmur", "14.2 g/dL (13.5-17.5)". For lab values give the reference range in brackets.
- `flag` — `normal`, `high`, `low` or `abnormal` (for a non-numeric finding that is not normal).
