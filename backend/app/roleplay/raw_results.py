"""Raw results: what the instrument shows, for the student to read themselves.

For an ECG the model gives the parameters of the trace, and the browser draws
it; for vital signs and labs it gives the numbers. Only what the doctor asked
for is filled in; the rest stays ``None``.

Vital signs and labs need no written report: the line-by-line findings the
feedback and later examinations use are derived here from the same numbers,
so the two never disagree.
"""

import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel

# Gemini garbles non-ASCII characters in JSON strings: "+60°" came back as
# "+60\b0" (a backspace, shown as "+600") and "µmol/L" with a stray control
# character (2026-11-29). The prompts ask for plain ASCII; this removes what
# still slips through and puts the micro sign back.
_CONTROL = re.compile(r"[\x00-\x09\x0b-\x1f\x7f]")
_ASCII_MICRO = re.compile(r"(?<![A-Za-z])u(?=(?:mol|g|L|l)(?:/|\b))")


def plain(text: str) -> str:
    return _ASCII_MICRO.sub("µ", _CONTROL.sub("", text)).strip()


Text = Annotated[str, AfterValidator(plain)]


class Finding(BaseModel):
    """One line of a written result, as the screen and the feedback use it."""

    label: Text
    value: Text
    flag: Literal["normal", "high", "low", "abnormal"]


Lead = Literal[
    "I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"
]  # fmt: skip


class LeadShift(BaseModel):
    lead: Lead
    # ST deviation in mm (0.1 mV); positive is elevation.
    mm: float


class EcgTrace(BaseModel):
    rhythm: Literal["sinus", "atrial_fibrillation"]
    heart_rate: int
    pr_ms: int
    qrs_ms: int
    qt_ms: int
    axis_deg: int
    st_shift: list[LeadShift]
    t_inverted: list[Lead]
    q_waves: list[Lead]


class EcgGen(BaseModel):
    trace: EcgTrace
    findings: list[Finding]


class Vitals(BaseModel):
    systolic: int | None = None
    diastolic: int | None = None
    heart_rate: int | None = None
    respiratory_rate: int | None = None
    spo2: int | None = None
    temperature: float | None = None


class VitalsGen(BaseModel):
    vitals: Vitals


class LabValue(BaseModel):
    name: Text
    value: float
    unit: Text
    low: float | None = None
    high: float | None = None


class LabsGen(BaseModel):
    labs: list[LabValue]


# Which exams are shown raw, and in what form.
RAW_KIND: dict[str, Literal["ecg", "vitals", "labs"]] = {
    "ecg": "ecg",
    "vitals": "vitals",
    "small_blood_count": "labs",
    "large_blood_count": "labs",
}

GEN_SCHEMA: dict[str, type[BaseModel]] = {
    "ecg": EcgGen,
    "vitals": VitalsGen,
    "labs": LabsGen,
}


def _num(value: float) -> str:
    return f"{value:g}"


def _range_flag(value: float, low: float | None, high: float | None) -> str:
    if low is not None and value < low:
        return "low"
    if high is not None and value > high:
        return "high"
    return "normal"


# Adult limits for the written line only; the monitor shows plain numbers.
_VITAL_LIMITS = {
    "heart_rate": (50, 100),
    "respiratory_rate": (10, 20),
    "spo2": (94, None),
    "temperature": (35.5, 37.9),
}


def vitals_findings(vitals: Vitals) -> list[dict]:
    found: list[dict] = []
    if vitals.systolic is not None and vitals.diastolic is not None:
        flag = (
            "high"
            if vitals.systolic >= 140 or vitals.diastolic >= 90
            else "low"
            if vitals.systolic < 90
            else "normal"
        )
        found.append(
            {
                "label": "Blood pressure",
                "value": f"{vitals.systolic}/{vitals.diastolic} mmHg",
                "flag": flag,
            }
        )
    for field, label, unit in (
        ("heart_rate", "Heart rate", "/min"),
        ("respiratory_rate", "Respiratory rate", "/min"),
        ("spo2", "Oxygen saturation", "%"),
        ("temperature", "Temperature", "°C"),
    ):
        value = getattr(vitals, field)
        if value is None:
            continue
        low, high = _VITAL_LIMITS[field]
        found.append(
            {
                "label": label,
                "value": f"{_num(value)} {unit}".replace(" /", "/").replace(" %", "%"),
                "flag": _range_flag(value, low, high),
            }
        )
    return found


_AXIS = re.compile(r"axis", re.IGNORECASE)
# Normal QRS axis in adults, in degrees.
_AXIS_NORMAL = (-30, 90)


def ecg_findings(gen: EcgGen) -> list[dict]:
    """The printed ECG values, with the axis taken from the trace: the model
    writes it with a degree sign, which is what Gemini garbles."""
    axis = gen.trace.axis_deg
    low, high = _AXIS_NORMAL
    return [f.model_dump() for f in gen.findings if not _AXIS.search(f.label)] + [
        {
            "label": "Axis",
            "value": f"{axis:+d}°",
            "flag": "normal" if low <= axis <= high else "abnormal",
        }
    ]


def labs_findings(labs: list[LabValue]) -> list[dict]:
    def reference(lab: LabValue) -> str:
        if lab.low is not None and lab.high is not None:
            return f" ({_num(lab.low)}–{_num(lab.high)})"
        if lab.high is not None:
            return f" (< {_num(lab.high)})"
        if lab.low is not None:
            return f" (> {_num(lab.low)})"
        return ""

    return [
        {
            "label": lab.name,
            "value": f"{_num(lab.value)} {lab.unit}{reference(lab)}",
            "flag": _range_flag(lab.value, lab.low, lab.high),
        }
        for lab in labs
        if lab.name.strip()
    ]
