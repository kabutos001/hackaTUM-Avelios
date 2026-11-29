"""Written findings derived from raw numbers: only what was measured."""

from app.roleplay.raw_results import LabValue, Vitals, labs_findings, vitals_findings


def test_only_the_vitals_that_were_asked_for_appear():
    found = vitals_findings(Vitals(systolic=152, diastolic=94))
    assert found == [
        {"label": "Blood pressure", "value": "152/94 mmHg", "flag": "high"}
    ]


def test_all_vitals_with_flags():
    found = vitals_findings(
        Vitals(
            systolic=120,
            diastolic=80,
            heart_rate=112,
            respiratory_rate=16,
            spo2=91,
            temperature=38.4,
        )
    )
    assert {f["label"]: (f["value"], f["flag"]) for f in found} == {
        "Blood pressure": ("120/80 mmHg", "normal"),
        "Heart rate": ("112/min", "high"),
        "Respiratory rate": ("16/min", "normal"),
        "Oxygen saturation": ("91%", "low"),
        "Temperature": ("38.4 °C", "high"),
    }


def test_lab_flags_follow_the_reference_range():
    found = labs_findings(
        [
            LabValue(name="Haemoglobin", value=14.2, unit="g/dL", low=13.5, high=17.5),
            LabValue(name="CRP", value=48, unit="mg/L", high=5),
            LabValue(name="Leukocytes", value=3.1, unit="/nL", low=4, high=10),
        ]
    )
    assert found == [
        {"label": "Haemoglobin", "value": "14.2 g/dL (13.5–17.5)", "flag": "normal"},
        {"label": "CRP", "value": "48 mg/L (< 5)", "flag": "high"},
        {"label": "Leukocytes", "value": "3.1 /nL (4–10)", "flag": "low"},
    ]


def test_garbled_characters_are_cleaned():
    from app.roleplay.raw_results import Finding

    lab = LabValue(name="Creatinine", value=75, unit="\bumol/L", low=44, high=84)
    assert lab.unit == "µmol/L"
    assert LabValue(name="CK-MB", value=15, unit="ug/L").unit == "µg/L"
    assert LabValue(name="ALT", value=25, unit="U/L").unit == "U/L"
    finding = Finding(label="Heart\x08 rate", value="88/min", flag="normal")
    assert finding.label == "Heart rate"


def test_the_ecg_axis_comes_from_the_trace():
    from app.roleplay.raw_results import EcgGen, ecg_findings

    gen = EcgGen.model_validate(
        {
            "trace": {
                "rhythm": "sinus",
                "heart_rate": 85,
                "pr_ms": 160,
                "qrs_ms": 90,
                "qt_ms": 410,
                "axis_deg": 60,
                "st_shift": [],
                "t_inverted": [],
                "q_waves": [],
            },
            "findings": [
                {"label": "Heart rate", "value": "85/min", "flag": "normal"},
                {"label": "QRS axis", "value": "+60\b0", "flag": "normal"},
            ],
        }
    )
    assert ecg_findings(gen) == [
        {"label": "Heart rate", "value": "85/min", "flag": "normal"},
        {"label": "Axis", "value": "+60°", "flag": "normal"},
    ]
