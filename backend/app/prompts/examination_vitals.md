# Output

The student sees your numbers on a patient monitor, nothing else. Return JSON with one field, `vitals`, an object with these fields:

- `systolic`, `diastolic` — blood pressure in mmHg
- `heart_rate` — beats per minute
- `respiratory_rate` — breaths per minute
- `spo2` — oxygen saturation in %
- `temperature` — in °C, one decimal

Fill only what the doctor asked for and set everything else to `null`. "Blood pressure" fills `systolic` and `diastolic` only; "the vital signs" or "the vitals" fills all of them. Whole numbers except the temperature.
