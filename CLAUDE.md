# AI Agent Instructions - VIP (Virtual Interview Patient)

This file provides context for AI coding agents (Claude Code, GitHub Copilot, OpenAI Codex/ChatGPT, Cursor, etc.).

## Project Overview

A voice roleplay app for medical students: they interview an AI patient. See
`docs/ARCHITECTURE.md` for how it fits together and `docs/vip-plan.md` for where it
is going.

Two-package structure:

- `frontend/` - React 19 + Vite 7 + Tailwind CSS 4
- `backend/` - FastAPI + SQLAlchemy + Alembic + PostgreSQL

## Key Patterns

### Backend Routers

Location: `backend/app/routers/`

```python
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import EntityName
from ..schemas import EntityNameResponse, CreateEntityNameRequest, ApiResponse

router = APIRouter()

@router.get("/", response_model=ApiResponse[list[EntityNameResponse]])
def get_items(db: Session = Depends(get_db)):
    items = db.query(EntityName).order_by(EntityName.created_at.desc()).all()
    return {"data": items}

@router.post("/", response_model=ApiResponse[EntityNameResponse], status_code=201)
def create_item(body: CreateEntityNameRequest, db: Session = Depends(get_db)):
    item = EntityName(**body.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return {"data": item}
```

Key points:

- Routers are registered in `backend/app/main.py` via `app.include_router(...)`
- Use `Depends(get_db)` for database session injection
- Wrap responses in `ApiResponse[T]` format: `{ "data": T, "message"?: str }`
- Use Pydantic schemas for request validation and response serialization
- Raise `HTTPException` for error cases

### Backend Schemas (Pydantic)

Location: `backend/app/schemas.py`

```python
from pydantic import BaseModel, ConfigDict
from typing import Generic, TypeVar, Optional

T = TypeVar("T")

class ApiResponse(BaseModel, Generic[T]):
    data: T
    message: Optional[str] = None

class ApiErrorResponse(BaseModel):
    error: str
    message: str

class CreateEntityNameRequest(BaseModel):
    name: str
    # required fields...

class UpdateEntityNameRequest(BaseModel):
    name: Optional[str] = None
    # optional fields...

class EntityNameResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    created_at: str  # or datetime
    updated_at: str
```

Key points:

- Use `ConfigDict(from_attributes=True)` on response schemas to serialize from ORM models
- Use camelCase aliases via `Field(alias="camelCase")` if the frontend expects camelCase

### Backend Database Models (SQLAlchemy)

Location: `backend/app/models.py`

```python
import uuid
from datetime import datetime, timezone
from sqlalchemy import String, DateTime
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

class Base(DeclarativeBase):
    pass

class EntityName(Base):
    __tablename__ = "entity_names"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
```

Key points:

- Use UUID strings for primary keys
- Always include `created_at` and `updated_at`
- Use `unique=True` on columns that must be unique
- After adding a model, generate a migration: `uv run alembic revision --autogenerate -m "description"`

### Frontend API Functions

Location: `frontend/src/api/`

```typescript
import type { ApiResponse, X } from "../types/api";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

export async function getItems(): Promise<X[]> {
  const response = await fetch(`${API_URL}/items`);
  const result = await handleResponse<ApiResponse<X[]>>(response);
  return result.data;
}
```

Key points:

- Use native `fetch` API
- Import types from `../types/api` (local types, no shared package)
- Use `handleResponse` helper for error handling
- Return unwrapped data (not the full ApiResponse)

### Frontend Types

Location: `frontend/src/types/api.ts`

```typescript
// Entity types
export interface EntityName {
  id: string;
  // fields...
  createdAt: string;
  updatedAt: string;
}

// Request types
export interface CreateEntityNameRequest {
  /* required fields */
}
export interface UpdateEntityNameRequest {
  /* optional fields */
}

// Response wrappers (already defined)
export interface ApiResponse<T> {
  data: T;
  message?: string;
}
export interface ApiErrorResponse {
  error: string;
  message: string;
}
```

## Coding Standards

### Frontend (TypeScript)

- **Quotes**: Single quotes
- **Semicolons**: Yes
- **Line width**: 100 characters
- **Indentation**: 2 spaces
- **Trailing commas**: ES5 style
- **Import order**: External deps first, then relative

### Backend (Python)

- **Indentation**: 4 spaces
- **Quotes**: Double quotes (Ruff default)
- **Line width**: 88 characters

## Naming Conventions

| Item                                 | Convention            | Example                     |
| ------------------------------------ | --------------------- | --------------------------- |
| React components                     | PascalCase            | `TeamMemberCard.tsx`        |
| Component folders (with `index.tsx`) | PascalCase            | `TopicSelection/`           |
| Grouping folders                     | lowercase             | `components/`, `dashboard/` |
| Utility files (TS)                   | camelCase             | `formatDate.ts`             |
| API files (TS)                       | kebab-case            | `team-members.ts`           |
| Python modules                       | snake_case            | `team_members.py`           |
| TypeScript interfaces                | PascalCase            | `TeamMember`                |
| Type request/response (TS)           | PascalCase + suffix   | `CreateTeamMemberRequest`   |
| Pydantic models (Python)             | PascalCase            | `CreateTeamMemberRequest`   |
| Database columns                     | snake_case            | `git_handle`                |
| Frontend camelCase fields            | camelCase             | `gitHandle`                 |
| CSS classes                          | kebab-case (Tailwind) | `bg-vip-mint`               |

A folder is named for what it exports: PascalCase when it exports one component via `index.tsx` (imported as `<TopicSelection />`), lowercase when it only groups siblings.

## Commands

### Docker (from project root)

| Command                         | Description                      |
| ------------------------------- | -------------------------------- |
| `docker compose up`             | Start full stack with hot reload |
| `docker compose up postgres -d` | Start PostgreSQL only            |
| `docker compose down`           | Stop all services                |

### Backend (from `backend/`)

| Command                                                           | Description            |
| ----------------------------------------------------------------- | ---------------------- |
| `uv sync`                                                         | Install dependencies   |
| `uv run uvicorn app.main:app --host 0.0.0.0 --port 3000 --reload` | Start dev server       |
| `uv run alembic upgrade head`                                     | Run pending migrations |
| `uv run alembic revision --autogenerate -m "description"`         | Create a new migration |
| `uv run pytest`                                                   | Run tests              |
| `make format`                                                     | Format with Ruff       |
| `make lint`                                                       | Run Ruff linter        |
| `make lint-fix`                                                   | Run Ruff with auto-fix |

### Frontend (from `frontend/`)

| Command                      | Description                                                       |
| ---------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                | Start Vite dev server                                             |
| `npm run build`              | Build for production                                              |
| `npm run lint`               | Run ESLint                                                        |
| `npm run lint:fix`           | Run ESLint with auto-fix                                          |
| `npm run format`             | Format with Prettier                                              |
| `VITE_API_URL=… npm run ios` | Build, copy into the Xcode project and open Xcode (`docs/ios.md`) |

## Adding Features

1. **Model**: Add SQLAlchemy model in `backend/app/models.py`
2. **Migrate**: Run `alembic revision --autogenerate -m "add entity_name"` then `alembic upgrade head`
3. **Schemas**: Add Pydantic request/response schemas in `backend/app/schemas.py`
4. **Router**: Create router file in `backend/app/routers/`
5. **Register**: Include router in `backend/app/main.py` via `app.include_router(...)`
6. **Frontend types**: Add TypeScript interfaces in `frontend/src/types/api.ts`
7. **API client**: Create fetch functions in `frontend/src/api/`
8. **UI**: Build React components using the API functions

## Frontend Development Guidelines

- Use Tailwind CSS utility classes
- Font: Plus Jakarta Sans (via `font-sans` class)
- Custom theme values are defined in `index.css` using the `@theme` directive. The app is
  dark only: navy surfaces (`vip-bg`, `vip-panel`, `vip-inset`, `vip-line`), `vip-mint` for
  primary actions and "covered", `vip-coral` for "missed" and ending, `vip-amber` for "partly"
- Phone first: unprefixed classes are the phone layout (target iPhone 17 Pro, 402 pt wide),
  `md:` and up is the desktop one. The shell in `App.tsx` handles the safe areas; inputs
  are at least 16 px on a phone, or iOS zooms on focus
- Every page renders `<TopBar left center right />` (`src/components/TopBar.tsx`) and then a
  `<main>`; there is no shared layout with a portal
- For geometry that depends on data (meters, gauges, waveforms, timelines) draw an SVG and
  set attributes, instead of reaching for inline styles
- Keep components small; extract new functionality to new components
- When you are declaring types needed in the component, extract them to a separate `types.ts` file in the directory next to the component itself
- When you are declaring constants needed in the component, extract them to a separate `constants.ts` file in the directory next to the component itself
- If your component uses utility functions independent from component state logic, extract them to a separate `utils.ts` file in the directory next to the component itself
- If your component has several state variables, use `useReducer` with actions to extract functionality
- If your component maps JSX over a list of items, extract that to a separate sub-component

## Do Not

- Modify files in `backend/alembic/versions/` by hand (auto-generated migrations)
- Commit `.env` files (use `.env.example` as reference)
- Use inline styles (use Tailwind classes)
- Use `require()` in frontend (use ES imports)
- Use `any` type in TypeScript without justification

## Documentation Checklist

When making changes, update documentation if:

- [ ] New environment variables → Update README.md, docs/ARCHITECTURE.md and `backend/.env.example`
- [ ] New patterns or conventions → Update CLAUDE.md
- [ ] Architectural changes → Update docs/ARCHITECTURE.md
- [ ] Whenever a plan is made or a step-by-step TO-DO list is created → add a new markdown file containing this plan to the docs directory
