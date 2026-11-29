"""The image library is valid, and the patient never hears about the images."""

from pathlib import Path

from app.roleplay.exam_images import _load, image_for
from app.roleplay.examinations import CATALOG
from app.roleplay.patients import build_persona, load_patients

_PUBLIC = Path(__file__).resolve().parents[2] / "frontend" / "public"


def test_every_assignment_points_at_a_known_patient_exam_and_image():
    library = _load()
    patient_ids = {p.id for p in load_patients()}
    for patient_id, exams in library.patients.items():
        assert patient_id in patient_ids
        for exam_id, image_id in exams.items():
            assert exam_id in CATALOG
            assert image_id in library.images


def test_every_image_file_exists():
    for image in _load().images.values():
        assert (_PUBLIC / image.file.lstrip("/")).is_file(), image.file


def test_the_patient_prompt_never_contains_the_images():
    library = _load()
    for patient in load_patients():
        persona = build_persona(patient)
        for image in library.images.values():
            assert image.description not in persona
            assert image.file not in persona


def test_an_exam_without_an_image_has_none():
    assert image_for("maya", "ecg") is None
    assert image_for("nobody", "chest_xray") is None
    assert image_for("maya", "ultrasound") is not None
