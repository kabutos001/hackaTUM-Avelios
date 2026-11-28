from fastapi import APIRouter
from fastapi.responses import PlainTextResponse

router = APIRouter()


# HEAD too: uptime monitors (e.g. UptimeRobot) ping with HEAD by default.
@router.api_route("/health", methods=["GET", "HEAD"], response_class=PlainTextResponse)
def health():
    return "OK"
