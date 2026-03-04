# Inventory Management System

A full-stack application for managing parts, locations, and inventory with full audit trail and concurrency safety. Built for a small widget manufacturer who needs to track what they have, where it is, and why counts change.

## Quick Start

```bash
docker-compose up --build
```

Then open:

- **Frontend** — [http://localhost:3000](http://localhost:3000)
- **Backend API** — [http://localhost:8001/docs](http://localhost:8001/docs) (Swagger UI)

## Architecture

| Layer    | Technology                            |
| -------- | ------------------------------------- |
| Frontend | React, TypeScript, Tailwind CSS, Vite |
| Backend  | Python, FastAPI, SQLAlchemy (async)   |
| Database | PostgreSQL 16                         |
| Infra    | Docker Compose                        |

## How It Works

1. **Create parts** — Each part has a unique `part_number` enforced at the database level. No duplicates possible.
2. **Create locations** — Warehouses, shelves, bins. Extensible via the `type` field.
3. **Add stock** — Place parts at locations with an initial quantity. Requires a reason and who performed it.
4. **Adjust quantities** — Increase or decrease stock at a location. Optimistic locking prevents concurrent update conflicts.
5. **Move inventory** — Transfer stock between locations atomically. Uses pessimistic locking to ensure both sides update together.
6. **View inventory** — Filter by location, or switch to "Overall Summary" to see total quantities across all locations.
7. **Audit log** — Every change is recorded with what changed, how much, why, and who did it. Immutable and append-only.

## Design Choices

**Concurrency** — Optimistic locking via a `version` column on inventory records. Two users can read the same record, but only the first write succeeds; the second gets a 409 Conflict response and must refresh. Move operations use pessimistic locking (`SELECT FOR UPDATE`) since two rows must change atomically.

**Audit Trail** — Every inventory change (add, remove, adjust, move) inserts a row into `inventory_transactions` within the same database transaction as the quantity update. The count and the log are always in sync — there is no state where one exists without the other.

**Soft Deletes** — Parts and locations use an `is_active` flag instead of hard deletes. This preserves referential integrity in the transaction history.

**Duplicate Prevention** — `part_number` has a UNIQUE constraint at the database level. The same part cannot be entered twice regardless of naming variations.

**Non-Negative Quantities** — A `CHECK (quantity >= 0)` constraint at the database level prevents inventory from going negative, regardless of application bugs.

**Service Layer Pattern** — Business logic (concurrency handling, atomic operations) is separated from API routing. Routers handle HTTP; services handle domain logic. This makes the code testable and the architecture swappable.

## API Overview

| Method   | Endpoint                 | Description                              |
| -------- | ------------------------ | ---------------------------------------- |
| `GET`    | `/api/parts`             | List parts (search, filter, paginated)   |
| `POST`   | `/api/parts`             | Create a part                            |
| `PUT`    | `/api/parts/{id}`        | Update a part                            |
| `DELETE` | `/api/parts/{id}`        | Soft-delete a part                       |
| `GET`    | `/api/locations`         | List locations (filter by type)          |
| `POST`   | `/api/locations`         | Create a location                        |
| `PUT`    | `/api/locations/{id}`    | Update a location                        |
| `DELETE` | `/api/locations/{id}`    | Soft-delete a location                   |
| `GET`    | `/api/inventory`         | View inventory (filter by location/part) |
| `GET`    | `/api/inventory/summary` | Total quantity per part (all locations)   |
| `POST`   | `/api/inventory/adjust`  | Adjust quantity (requires reason)        |
| `POST`   | `/api/inventory/move`    | Move stock between locations             |
| `GET`    | `/api/transactions`      | Query audit log (filterable)             |
| `GET`    | `/api/health`            | Health check                             |

## Database Schema

Four tables: `parts`, `locations`, `inventory`, `inventory_transactions`.

Key constraints:
- `parts.part_number` — UNIQUE (prevents duplicates)
- `inventory(part_id, location_id)` — UNIQUE (one record per pair)
- `inventory.quantity` — CHECK >= 0 (no negative stock)
- `inventory.version` — Optimistic locking counter
- `inventory_transactions` — Append-only audit trail

See [Plan.md](Plan.md) for full schema details and design rationale.

## Local Development (without Docker)

**Backend:**

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
export APP_DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/inventory
uvicorn app.main:app --reload
```

**Frontend:**

```bash
cd frontend
npm install
npm run dev
```

## Assumptions

1. **No authentication** — the system trusts its users (small warehouse team). A `performed_by` field captures who made changes, but there is no login system.
2. **Single-tenant** — one company, one database. Multi-tenancy is not in scope.
3. **Quantities are integers** — parts are counted in whole units (not fractional or weight-based).
4. **Soft deletes preserve history** — parts and locations are never hard-deleted, keeping transaction history referentially valid.
5. **Low-to-moderate concurrent users** — optimistic locking is well-suited; pessimistic locking is only used for multi-row move operations.
6. **The system starts small** — schema and architecture are designed to grow (more warehouses, more parts) without fundamental changes.
