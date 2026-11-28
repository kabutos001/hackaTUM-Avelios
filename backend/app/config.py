import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()


_DEFAULT_PROMPTS_DIR = Path(__file__).parent / "prompts"
_DEFAULT_PATIENTS_DIR = Path(__file__).parent / "patients"


def _normalize_db_url(url: str) -> str:
    """Hosts like Render hand out ``postgres://`` / ``postgresql://`` URLs, which
    SQLAlchemy maps to psycopg2. We ship psycopg 3, so pin the driver."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return url


class Settings:
    def __init__(self) -> None:
        self.database_url = _normalize_db_url(
            os.getenv(
                "DATABASE_URL",
                "postgresql+psycopg://postgres:postgres@localhost:5432/template_db",
            )
        )
        # Comma-separated, e.g. the web app plus the iOS app's capacitor://localhost
        self.cors_origins = [
            origin.strip()
            for origin in os.getenv("CORS_ORIGIN", "http://localhost:5173").split(",")
            if origin.strip()
        ]
        self.app_env = os.getenv("APP_ENV")
        self.gemini_api_key = os.getenv("GEMINI_API_KEY", "")
        self.openai_api_key = os.getenv("OPENAI_API_KEY", "")
        self.elevenlabs_api_key = os.getenv("ELEVENLABS_API_KEY", "")
        self.prompts_dir = Path(os.getenv("PROMPTS_DIR", str(_DEFAULT_PROMPTS_DIR)))
        self.patients_dir = Path(os.getenv("PATIENTS_DIR", str(_DEFAULT_PATIENTS_DIR)))

    def api_key(self, provider: str) -> str:
        return self.openai_api_key if provider == "openai" else self.gemini_api_key


settings = Settings()
