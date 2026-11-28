"""Every patient file loads, and the prompt and feedback are built from it."""

from __future__ import annotations

from app.roleplay.feedback import FeedbackGen, build_payload
from app.roleplay.patients import build_persona, load_patients


def test_patient_files_are_valid_and_never_leak_the_diagnosis():
    patients = load_patients()
    assert len(patients) >= 2
    for patient in patients:
        persona = build_persona(patient)
        assert patient.name in persona
        assert all(fact.fact in persona for fact in patient.facts)
        assert patient.diagnosis not in persona
        assert patient.diagnosis.lower() not in patient.summary.lower()
        assert any(fact.key for fact in patient.facts)


def test_missed_facts_are_whatever_the_model_did_not_mark_found():
    patient = load_patients()[0]
    gen = FeedbackGen(
        found_fact_numbers=[1, 3, 99],
        diagnosis_verdict="partly",
        diagnosis_comment="c",
        went_well=[],
        to_improve=[],
    )
    payload = build_payload(patient, "heartburn", gen)
    assert [f["topic"] for f in payload["found"]] == [
        patient.facts[0].topic,
        patient.facts[2].topic,
    ]
    assert len(payload["found"]) + len(payload["missed"]) == len(patient.facts)
    assert payload["actualDiagnosis"] == patient.diagnosis
