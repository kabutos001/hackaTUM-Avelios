"""Real images for the imaging examinations: X-ray, ultrasound, CT.

The library (``app/exam_images.json``) holds openly licensed pictures and says
which patient gets which one for which examination. The student sees the image
itself, not only a written result, and has to read it.

Kept apart from the patient files on purpose: the patient's prompt is built
from the patient file, and a patient who was told "your ultrasound shows an
inflamed appendix" would say so. Only the examination code reads this file,
and the descriptions go to the model that writes the findings, never to the
patient model.

Read on every call, like the patient files, so an edit applies without a
restart. An examination without an image keeps its written result only.
"""

from pathlib import Path

from pydantic import BaseModel

_LIBRARY = Path(__file__).resolve().parent.parent / "exam_images.json"


class ExamImage(BaseModel):
    # Served by the frontend, e.g. "/exams/ct-appendicitis.jpg".
    file: str
    # What the image shows, for the findings model only. Never shown, never
    # given to the patient.
    description: str
    author: str
    license: str
    source: str
    # Whether someone with medical training has checked the image against
    # its description.
    reviewed: bool = False


class _Library(BaseModel):
    images: dict[str, ExamImage]
    # patient id -> exam id -> image id
    patients: dict[str, dict[str, str]]


def _load(path: Path = _LIBRARY) -> _Library:
    return _Library.model_validate_json(path.read_text())


def image_for(patient_id: str, exam_id: str) -> ExamImage | None:
    """The image this patient's examination shows, if the library has one."""
    library = _load()
    image_id = library.patients.get(patient_id, {}).get(exam_id)
    return library.images.get(image_id) if image_id else None
