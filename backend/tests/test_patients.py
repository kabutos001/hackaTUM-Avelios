"""Every patient file loads, and the prompt and feedback are built from it."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.roleplay.feedback import CaseGen, ConductGen, build_payload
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


def _case(**overrides) -> CaseGen:
    return CaseGen(
        **{
            "found_facts": [],
            "diagnosis_verdict": "partly",
            "diagnosis_comment": "c",
            "missed_hints": [],
            "checklist": [],
            **overrides,
        }
    )


def _conduct(**overrides) -> ConductGen:
    return ConductGen(
        **{
            "went_well": [],
            "to_improve": [],
            "questions": [],
            "open_questions_comment": "",
            "cues": [],
            "cues_comment": "",
            "best_moment": {"turn": 0, "text": ""},
            "phases": [],
            "timeline_comment": "",
            **overrides,
        }
    )


def test_a_fact_counts_as_found_only_with_the_patients_own_words():
    patient = load_patients()[0]
    conversation = [
        {"role": "user", "text": "Have you had a heart attack?", "at": None},
        {"role": "ai", "text": "It’s a heavy PRESSURE, here.", "at": None},
    ]
    case = _case(
        found_facts=[
            {"turn": 2, "quote": "it's a heavy pressure", "fact_number": 1},
            {"turn": 2, "quote": "heavy pressure", "fact_number": 99},  # no such fact
            {"turn": 1, "quote": "heart attack", "fact_number": 2},  # the student's
            {"turn": 2, "quote": "sharp pain", "fact_number": 3},  # never said
            {"turn": 5, "quote": "heavy", "fact_number": 4},  # no such turn
            {"turn": 2, "quote": "", "fact_number": 5},  # no evidence
        ]
    )
    payload = build_payload(patient, "heartburn", case, _conduct(), conversation)
    assert [f["topic"] for f in payload["found"]] == [patient.facts[0].topic]
    assert len(payload["found"]) + len(payload["missed"]) == len(patient.facts)
    assert payload["actualDiagnosis"] == patient.diagnosis
    # With nothing to show, the optional blocks are left out.
    assert not {"openQuestions", "cuesFollowedUp", "bestMoment", "timeline"} & set(
        payload
    )


def test_report_counts_and_times_are_computed_from_the_saved_turns():
    patient = load_patients()[0]
    start = datetime(2026, 11, 28, 14, 0, tzinfo=timezone.utc)
    # Three exchanges, saved 30 s, 70 s and 200 s in. A question and its answer
    # are saved together.
    conversation = [
        {"role": role, "text": "…", "at": start + timedelta(seconds=seconds)}
        for seconds in (30, 70, 200)
        for role in ("user", "ai")
    ]
    conversation[1]["text"] = "My wife sent me."
    case = _case(
        found_facts=[{"turn": 2, "quote": "my wife sent me", "fact_number": 1}],
        missed_hints=[
            # Fact 1 was found: its hint is dropped.
            {
                "fact_number": 1,
                "note": "x",
                "try_question": "x",
                "hinted_at_turns": [],
            },
            {
                "fact_number": 2,
                "note": "Never asked.",
                "try_question": '"Anything else?"',
                "hinted_at_turns": [2, 2, 3, 4, 40],
            },
        ],
        checklist=[{"item_number": 1, "status": "covered", "note": "Chest"}],
    )
    conduct = _conduct(
        questions=[
            {"turn": 1, "kind": "open"},
            {"turn": 3, "kind": "closed"},
            {"turn": 5, "kind": "closed"},
            {"turn": 2, "kind": "open"},  # a patient turn: ignored
            {"turn": 9, "kind": "open"},  # no such turn: ignored
        ],
        cues=[
            {"turn": 2, "label": "wife", "followed_up_turn": 3},
            {"turn": 4, "label": "work", "followed_up_turn": 0},
            {"turn": 4, "label": "sleep", "followed_up_turn": 5},  # same turn, own cue
            {"turn": 3, "label": "x", "followed_up_turn": 5},  # a student turn
        ],
        best_moment={"turn": 3, "text": "Good follow-up."},
        phases=[
            {
                "label": "Rest",
                "first_turn": 3,
                "last_turn": 99,
                "tone": "warn",
                "note": "",
            },
            {
                "label": "Opening",
                "first_turn": 1,
                "last_turn": 2,
                "tone": "good",
                "note": "n",
            },
        ],
    )

    payload = build_payload(patient, "x", case, conduct, conversation, start)

    assert payload["openQuestions"]["count"] == 1
    assert payload["openQuestions"]["total"] == 3
    assert payload["cuesFollowedUp"]["count"] == 2
    assert payload["cuesFollowedUp"]["total"] == 3
    assert payload["bestMoment"] == {"atSeconds": 70.0, "text": "Good follow-up."}

    assert "note" not in payload["found"][0]
    hinted = payload["missed"][0]
    assert hinted["note"] == "Never asked. Hinted at 00:30 and 01:10."
    assert hinted["tryQuestion"] == "Anything else?"
    assert "tryQuestion" not in payload["missed"][1]

    assert payload["checklist"]["items"][0] == {
        "label": "Site",
        "status": "covered",
        "note": "Chest",
    }
    assert payload["checklist"]["items"][1]["status"] == "missed"

    # Phases are put in order and laid end to end from the session start.
    assert [
        (p["label"], p["startSeconds"], p["endSeconds"])
        for p in payload["timeline"]["phases"]
    ] == [("Opening", 0.0, 30.0), ("Rest", 30.0, 200.0)]
    assert "note" not in payload["timeline"]["phases"][1]
    assert [(m["atSeconds"], m["kind"]) for m in payload["timeline"]["markers"]] == [
        (30.0, "good"),
        (70.0, "missed"),
        (70.0, "good"),
        (70.0, "good"),
    ]


def test_history_is_told_to_the_patient_and_gives_nothing_away():
    for patient in load_patients():
        persona = build_persona(patient)
        assert all(line in persona for line in patient.history)
        history = " ".join(patient.history).lower()
        assert patient.diagnosis.lower() not in history
