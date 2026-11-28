import sys

MINIMUM_PYTHON = (3, 11)


def _ensure_supported_python_version() -> None:
    if sys.version_info >= MINIMUM_PYTHON:
        return

    required = ".".join(str(part) for part in MINIMUM_PYTHON)
    current = ".".join(str(part) for part in sys.version_info[:3])
    raise RuntimeError(
        f"Python {required}+ is required for the backend. "
        f"Current interpreter is {current}. "
        "Recreate the virtual environment with Python 3.11 or newer.",
    )


_ensure_supported_python_version()
