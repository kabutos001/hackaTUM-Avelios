import logging
from copy import copy

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from uvicorn.logging import AccessFormatter as _UvicornAccessFormatter

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

from .config import settings  # noqa: E402
from .errors import register_exception_handlers  # noqa: E402
from .routers.health import router as health_router  # noqa: E402
from .routers.patients import router as patients_router  # noqa: E402
from .routers.roleplay import router as roleplay_router  # noqa: E402
from .routers.training_sessions import router as training_sessions_router  # noqa: E402


class _AccessFormatter(_UvicornAccessFormatter):
    def formatMessage(self, record: logging.LogRecord) -> str:
        recordcopy = copy(record)
        client_addr, method, full_path, http_version, status_code = recordcopy.args  # type: ignore[misc]
        if ":" in client_addr:
            _, port = client_addr.rsplit(":", 1)
            client_addr = f":{port}"
        status_code_str = self.get_status_code(int(status_code))
        request_line = f"{method} {full_path} HTTP/{http_version}"
        recordcopy.__dict__.update(
            {
                "client_addr": client_addr,
                "request_line": request_line,
                "status_code": status_code_str,
            }
        )
        recordcopy.args = None
        return self._style.format(recordcopy)


_access_logger = logging.getLogger("uvicorn.access")
_access_handler = logging.StreamHandler()
_access_handler.setFormatter(
    _AccessFormatter(
        '%(levelname)s: %(client_addr)s - "%(request_line)s" %(status_code)s',
        use_colors=True,
    )
)
_access_logger.handlers = [_access_handler]
_access_logger.propagate = False

app = FastAPI(title="VIP — Virtual Interview Patient API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.cors_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

app.include_router(health_router, prefix="/api", tags=["health"])
app.include_router(patients_router, prefix="/api/patients", tags=["patients"])
app.include_router(roleplay_router, prefix="/api/roleplay", tags=["roleplay"])
app.include_router(
    training_sessions_router,
    prefix="/api/training-sessions",
    tags=["training-sessions"],
)
