"""Live progress and examinations: built from the catalogue, never the case."""

from __future__ import annotations

from app.roleplay.examinations import CATALOG, _contents, catalog
from app.roleplay.patients import load_patients
from app.roleplay.progress import ProgressGen, _progress_contents, build_progress


def test_nothing_is_unlocked_at_the_start_and_made_up_ids_are_dropped():
    assert build_progress(ProgressGen(requested_exams=[]))["unlockedExams"] == []
    progress = build_progress(
        ProgressGen(
            requested_exams=[
                {"exam": "vitals", "request": "blood pressure"},
                {"exam": "mri_of_the_soul", "request": "everything"},
                {"exam": "vitals", "request": "temperature"},
                {"exam": "ecg", "request": "  "},
            ]
        )
    )
    assert progress["unlockedExams"] == [
        {"exam": "vitals", "request": "blood pressure; temperature"}
    ]


def test_progress_prompt_never_sees_the_case():
    conversation = [{"role": "user", "text": "Hello"}, {"role": "ai", "text": "Hi"}]
    text = _progress_contents(conversation)
    for patient in load_patients():
        assert patient.diagnosis not in text
        assert not any(f.fact in text for f in patient.facts)
    assert all(exam_id in text for exam_id in CATALOG)


def test_examination_prompt_holds_the_case_and_the_request():
    patient = load_patients()[0]
    trace = {
        "rhythm": "sinus",
        "st_shift": [{"lead": "III", "mm": 2.0}],
        "t_inverted": [],
        "q_waves": [],
    }
    earlier = [
        ("vitals", [{"label": "BP", "value": "150/90", "flag": "high"}], None),
        ("ecg", [], {"kind": "ecg", "trace": trace}),
    ]
    text = _contents(patient, [], "small_blood_count", "haemoglobin", earlier)
    assert patient.diagnosis in text
    assert "150/90" in text
    assert "III +2 mm" in text
    assert CATALOG["small_blood_count"].label in text
    assert "haemoglobin" in text
    assert [item["id"] for item in catalog()] == list(CATALOG)
