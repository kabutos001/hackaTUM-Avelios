from fastapi import APIRouter

from ..roleplay.patients import load_patients
from ..schemas import ApiResponse, PatientCard

router = APIRouter()


@router.get("/", response_model=ApiResponse[list[PatientCard]])
def list_patients():
    # PatientCard drops everything the student must find out for themselves.
    return {"data": [PatientCard(**p.model_dump()) for p in load_patients()]}
