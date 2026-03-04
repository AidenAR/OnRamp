# Inventory Management System - Design Plan

## Architecture Overview

```mermaid
graph TD
    subgraph frontend [Frontend - React + TypeScript]
        Pages[Pages]
        APIClient[API Client]
    end

    subgraph backend [Backend - FastAPI]
        Router[API Routers]
        Services[Service Layer]
        Models[SQLAlchemy Models]
        Schemas[Pydantic Schemas]
    end

    subgraph db [PostgreSQL]
        Tables[Tables]
        Constraints[Constraints + Indexes]
        Triggers[Version Checks]
    end

    Pages --> APIClient
    APIClient -->|HTTP/JSON| Router
    Router --> Services
    Services --> Models
    Models --> Tables
```

---

## 1. Database Schema Design

The schema addresses every customer pain point directly.

### Tables

**`parts`** - Central part catalog with enforced uniqueness

| Column      | Type                   | Notes                     |
| ----------- | ---------------------- | ------------------------- |
| id          | UUID (PK)              | Immutable identifier      |
| part_number | VARCHAR UNIQUE NOT NULL | Prevents duplicate entries |
| name        | VARCHAR NOT NULL       | Human-readable name       |
| description | TEXT                   | Optional details          |
| category    | VARCHAR                | Grouping / filtering      |
| is_active   | BOOLEAN DEFAULT TRUE   | Soft delete — preserves history |
| created_at  | TIMESTAMPTZ            | Auto-set                  |
| updated_at  | TIMESTAMPTZ            | Auto-updated              |

**`locations`** - Warehouses, shelves, etc.

| Column      | Type                   | Notes                      |
| ----------- | ---------------------- | -------------------------- |
| id          | UUID (PK)              | Immutable identifier       |
| name        | VARCHAR UNIQUE NOT NULL | e.g. "Warehouse A"         |
| description | TEXT                   | Optional                   |
| type        | VARCHAR                | "warehouse", "shelf", "bin" |
| is_active   | BOOLEAN DEFAULT TRUE   | Soft delete — preserves history |
| created_at  | TIMESTAMPTZ            | Auto-set                   |
| updated_at  | TIMESTAMPTZ            | Auto-updated               |

**`inventory`** - Current stock levels (one row per part-location pair)

| Column                      | Type                        | Notes                  |
| --------------------------- | --------------------------- | ---------------------- |
| id                          | UUID (PK)                   |                        |
| part_id                     | UUID FK                     | References parts       |
| location_id                 | UUID FK                     | References locations   |
| quantity                    | INTEGER NOT NULL, CHECK >= 0 | Cannot go negative     |
| version                     | INTEGER NOT NULL DEFAULT 1  | **Optimistic locking** |
| created_at                  | TIMESTAMPTZ                 |                        |
| updated_at                  | TIMESTAMPTZ                 |                        |
| UNIQUE(part_id, location_id) |                             | One row per combination |

**`inventory_transactions`** - Full audit trail (append-only)

| Column           | Type              | Notes                             |
| ---------------- | ----------------- | --------------------------------- |
| id               | UUID (PK)         |                                   |
| part_id          | UUID FK           | Which part                        |
| from_location_id | UUID FK (nullable) | Source (null for ADD)             |
| to_location_id   | UUID FK (nullable) | Dest (null for REMOVE)            |
| quantity         | INTEGER NOT NULL  | Amount changed                    |
| transaction_type | ENUM              | ADD, REMOVE, ADJUST, MOVE         |
| reason           | TEXT              | **Why** it changed - key for trust |
| performed_by     | VARCHAR           | Who did it                        |
| created_at       | TIMESTAMPTZ       | When it happened                  |

### Indexes

```sql
CREATE INDEX idx_inventory_part_location
ON inventory(part_id, location_id);

CREATE INDEX idx_transactions_part_time
ON inventory_transactions(part_id, created_at);

CREATE INDEX idx_parts_part_number
ON parts(part_number);
```

### Key Design Decisions (Schema)

- **`part_number` UNIQUE constraint** solves the "same part entered twice" problem at the database level. No matter what name variations people use, the part number is the canonical identifier.
- **`CHECK (quantity >= 0)`** prevents inventory from going negative, enforced at the DB level so no application bug can violate it.
- **`UNIQUE(part_id, location_id)`** on inventory ensures exactly one stock record per part per location.
- **`inventory_transactions` is append-only** — never updated or deleted. This provides a complete, immutable audit trail that answers "how and why did counts change?" Every adjustment, move, addition, or removal is recorded with a reason and timestamp.
- **Soft deletes via `is_active`** — parts and locations are never hard-deleted if transaction history references them. Setting `is_active = FALSE` hides them from active views while preserving referential integrity and audit trail accuracy. All list queries filter on `WHERE is_active = TRUE` by default.

---

## 2. Concurrency Strategy

This is the most critical design concern — "different people adjust counts at the same time."

### Optimistic Locking with Version Column

```python
async def adjust_quantity(part_id, location_id, delta, reason, version):
    async with db.transaction():
        result = await db.execute(
            UPDATE inventory
            SET quantity = quantity + :delta,
                version = version + 1,
                updated_at = now()
            WHERE part_id = :part_id
              AND location_id = :location_id
              AND version = :version  # Only succeeds if no one else changed it
        )
        if result.rowcount == 0:
            raise ConflictError("Inventory was modified by another user. Please refresh.")

        # Record audit log
        await db.execute(INSERT INTO inventory_transactions ...)
```

### Why optimistic locking?

- **No long-held locks** — reads are never blocked, which keeps the UI responsive.
- **Conflict detection, not prevention** — in a small warehouse, conflicts are rare. When they happen, the user gets a clear message to refresh and retry.
- **The `version` column** increments on every write. If two users read version 5 and both try to update, only the first succeeds. The second gets a 409 Conflict response and must re-read current state.

### Move operation (two-location transaction)

```python
async def move_inventory(part_id, from_loc, to_loc, qty, reason):
    async with db.transaction():
        # SELECT ... FOR UPDATE locks both rows within the transaction
        from_inv = await get_for_update(part_id, from_loc)
        to_inv = await get_or_create_for_update(part_id, to_loc)

        if from_inv.quantity < qty:
            raise InsufficientStock()

        from_inv.quantity -= qty
        to_inv.quantity += qty
        # Bump versions on both
        # Log a single MOVE transaction
```

For moves, we use **pessimistic locking** (`SELECT FOR UPDATE`) because we must atomically modify two rows. This is safe because the lock is held only for the duration of the short transaction.

### Anatomy of an Adjustment (Atomic Operation)

Every inventory change performs **two writes inside a single database transaction** — the quantity update and the audit log insert succeed or fail together. This is what makes the numbers trustworthy.

```python
async def adjust_inventory(
    session, part_id, location_id, delta, reason, performed_by, expected_version
):
    async with session.begin():
        # Step 1: Update inventory with optimistic lock check
        result = await session.execute(text("""
            UPDATE inventory
            SET quantity = quantity + :delta,
                version = version + 1,
                updated_at = NOW()
            WHERE part_id = :part_id
              AND location_id = :location_id
              AND version = :expected_version
        """), {"delta": delta, "part_id": part_id,
               "location_id": location_id, "expected_version": expected_version})

        if result.rowcount == 0:
            raise ConflictError("Record modified by another user. Refresh and retry.")

        # Step 2: Insert audit trail (same transaction — atomic)
        await session.execute(text("""
            INSERT INTO inventory_transactions
                (id, part_id, to_location_id, quantity, transaction_type,
                 reason, performed_by, created_at)
            VALUES
                (gen_random_uuid(), :part_id, :location_id, :delta, 'ADJUST',
                 :reason, :performed_by, NOW())
        """), {"part_id": part_id, "location_id": location_id,
               "delta": delta, "reason": reason, "performed_by": performed_by})

        # If anything fails, the entire transaction rolls back.
        # The inventory count and the audit log are always in sync.
```

If the `UPDATE` succeeds but the `INSERT` fails (e.g., a constraint violation), the entire transaction rolls back — the inventory count is unchanged. If the `UPDATE` finds no matching row (version mismatch), we raise a conflict without touching the audit log. **There is no state where the count changes without a corresponding transaction record.**

---

## 3. Backend Structure (FastAPI)

```
backend/
  app/
    main.py              # FastAPI app, CORS, lifespan
    config.py            # Settings via pydantic-settings
    database.py          # Async SQLAlchemy engine + session
    models/
      __init__.py
      part.py            # Part ORM model
      location.py        # Location ORM model
      inventory.py       # Inventory ORM model
      transaction.py     # InventoryTransaction ORM model
    schemas/
      __init__.py
      part.py            # Pydantic request/response schemas
      location.py
      inventory.py
    api/
      __init__.py
      parts.py           # CRUD endpoints for parts
      locations.py       # CRUD endpoints for locations
      inventory.py       # Adjust, move, view endpoints
      transactions.py    # Audit log query endpoint
    services/
      __init__.py
      inventory.py       # Business logic + concurrency handling
  alembic/               # Database migrations
  alembic.ini
  requirements.txt
```

### API Endpoints

**Parts**

- `GET    /api/parts`         — List all parts (with search/filter)
- `POST   /api/parts`         — Create a part
- `GET    /api/parts/{id}`    — Get part details
- `PUT    /api/parts/{id}`    — Update part
- `DELETE /api/parts/{id}`    — Soft-delete (sets `is_active = FALSE`)

**Locations**

- `GET    /api/locations`         — List all locations
- `POST   /api/locations`         — Create a location
- `GET    /api/locations/{id}`    — Get location details
- `PUT    /api/locations/{id}`    — Update location
- `DELETE /api/locations/{id}`    — Soft-delete (sets `is_active = FALSE`)

**Inventory**

- `GET  /api/inventory`                — View all inventory (filterable by location, part)
- `GET  /api/inventory/summary`        — Aggregate view across all locations
- `POST /api/inventory/adjust`         — Adjust quantity at a location (requires reason)
- `POST /api/inventory/move`           — Move stock between locations (requires reason)

**Audit Trail**

- `GET  /api/transactions`             — Query audit log (filterable by part, location, date range, type)

### API Usage Examples

**Adjust inventory** — `POST /api/inventory/adjust`

```json
{
  "part_id": "a1b2c3d4-...",
  "location_id": "e5f6a7b8-...",
  "quantity_change": 5,
  "reason": "Cycle count correction",
  "performed_by": "jane.doe",
  "version": 3
}
```

Response `200 OK`:

```json
{
  "part_id": "a1b2c3d4-...",
  "location_id": "e5f6a7b8-...",
  "new_quantity": 47,
  "version": 4
}
```

Response `409 Conflict` (if another user modified the record):

```json
{
  "detail": "Inventory was modified by another user. Please refresh and retry."
}
```

**Move inventory** — `POST /api/inventory/move`

```json
{
  "part_id": "a1b2c3d4-...",
  "from_location_id": "e5f6a7b8-...",
  "to_location_id": "c9d0e1f2-...",
  "quantity": 10,
  "reason": "Relocating stock to Warehouse B",
  "performed_by": "john.smith"
}
```

**Inventory summary** — `GET /api/inventory/summary`

Returns total quantity per part across all locations, directly answering "see how many parts we have overall":

```sql
SELECT
    p.part_number,
    p.name,
    SUM(i.quantity) AS total_quantity
FROM inventory i
JOIN parts p ON i.part_id = p.id
WHERE p.is_active = TRUE
GROUP BY p.part_number, p.name;
```

Response:

```json
[
  { "part_number": "WDG-001", "name": "Widget Bolt M6", "total_quantity": 342 },
  { "part_number": "WDG-002", "name": "Widget Bearing 8mm", "total_quantity": 89 }
]
```

### Key Design Decisions (Backend)

- **Service layer separates business logic from API routing.** Routers handle HTTP concerns (validation, status codes). Services handle domain logic (concurrency, transaction boundaries). This makes testing and future changes much easier.
- **Async SQLAlchemy (`asyncpg`)** for non-blocking database access under concurrent load.
- **Alembic migrations** for version-controlled schema changes, making it safe to evolve the database over time.
- **Every inventory mutation requires a `reason` field.** This directly addresses the trust problem — you can't change a number without explaining why.

---

## 4. Frontend Structure (React + TypeScript + Tailwind)

```
frontend/
  src/
    api/
      client.ts          # Axios instance + error handling
      parts.ts           # Part API calls
      locations.ts       # Location API calls
      inventory.ts       # Inventory API calls
    components/
      layout/
        Sidebar.tsx
        Header.tsx
      parts/
        PartsList.tsx
        PartForm.tsx
      locations/
        LocationsList.tsx
        LocationForm.tsx
      inventory/
        InventoryTable.tsx
        AdjustModal.tsx
        MoveModal.tsx
        TransactionLog.tsx
      ui/
        Button.tsx
        Modal.tsx
        Table.tsx
        SearchBar.tsx
    pages/
      PartsPage.tsx
      LocationsPage.tsx
      InventoryPage.tsx
      TransactionsPage.tsx
    App.tsx
    main.tsx
```

### Frontend Pages

1. **Parts** — Table of all parts with add/edit. Search by part number or name.
2. **Locations** — Table of all locations with add/edit.
3. **Inventory** — Main dashboard. Filter by location or view overall totals. "Adjust" and "Move" buttons open modals that require a reason.
4. **Transaction Log** — Filterable audit trail showing who changed what, when, and why.

### Concurrency UX

When a 409 Conflict is returned, the frontend shows a toast notification: "This record was updated by someone else. Refreshing..." and automatically re-fetches the latest data. This keeps the experience smooth.

---

## 5. Scalability Considerations

- **Database indexes** on `inventory(part_id, location_id)`, `inventory_transactions(part_id, created_at)`, and `parts(part_number)` for fast lookups.
- **Pagination** on all list endpoints (`?page=1&size=50`) to handle growing data.
- **The `locations.type` field** supports a future hierarchy (warehouse > aisle > shelf > bin) without schema changes.
- **The service layer pattern** means you could swap FastAPI for another framework, or add message queues, without touching business logic.
- **The audit log (`inventory_transactions`)** can be partitioned by date in the future if it grows very large.

---

## 6. How to Run (Docker Compose)

A `docker-compose.yml` will spin up:

- PostgreSQL 16
- FastAPI backend (uvicorn)
- React frontend (Vite dev server or nginx for prod)

Single command: `docker-compose up --build`

---

## Assumptions

1. **No authentication** — the system trusts its users (small warehouse team). A `performed_by` field on transactions captures who made changes, but there is no login system.
2. **Single-tenant** — one company, one database. Multi-tenancy is not in scope.
3. **Quantities are integers** — parts are counted in whole units (not fractional/weight-based).
4. **Soft deletes preserve history** — parts and locations are never hard-deleted. Setting `is_active = FALSE` hides them from active views while keeping all transaction history intact and referentially valid.
5. **Low-to-moderate concurrent users** — optimistic locking is well-suited; pessimistic locking is only used for multi-row move operations.
6. **The system starts small** — schema and architecture are designed to grow (more warehouses, more parts) without fundamental changes.
