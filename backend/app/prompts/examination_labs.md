# Output

The student sees your values on a lab sheet, as the laboratory prints it, nothing else. Return JSON with one field, `labs`: a list of 1 to 25 entries, each with

- `name` — the parameter as a German or English lab sheet names it, e.g. "Haemoglobin", "Leukocytes", "CRP", "Troponin T (hs)"
- `value` — the measured number only
- `unit` — e.g. "g/dL", "/nL", "mg/L", "ng/L", "umol/L" (plain ASCII, "u" for micro)
- `low`, `high` — the laboratory's reference range for this patient's sex and age; `null` where a side has no limit (CRP has only `high`)

Report only the parameters the doctor asked for. "Haemoglobin" gets haemoglobin only; "a blood count" gets the usual parameters of this examination as listed under "in full". Never add a comment, a qualitative result or a value without a number.
