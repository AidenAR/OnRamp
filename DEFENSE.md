# Interview Defense Script

A point-by-point guide for explaining and defending every decision in this system.

---

## 1. Requirements Coverage — Pain Point by Pain Point

### "We can't keep track of what parts we actually have on hand. Sometimes the same part gets entered twice with slightly different names."

**How we solve it:**
- `part_number` has a `UNIQUE` constraint at the **database level**, not just the application level. Even if the app has a bug, Postgres won't allow duplicates.
- The `part_number` is the canonical identifier. Someone might enter "Widget Bolt" vs "widget bolt M6" as the name, but the part number `WDG-001` is enforced unique. Names can vary; part numbers can't.
- On the API side, `POST /api/parts` checks for existing part numbers and returns a `409 Conflict` with a clear message before hitting the DB constraint.

**Where in the code:**
- `backend/app/models/part.py` — `part_number: String(100), unique=True`
- `backend/app/api/parts.py` — duplicate check before insert

**If they ask "why not also deduplicate names?":**
> Names are human-friendly labels — people will always spell them differently. The part number is the machine-friendly canonical key. This is how real ERP systems work (SAP, Oracle). You enforce uniqueness on the identifier, not the description.

---

### "Different people adjust counts at the same time, and the numbers don't always make sense afterwards."

**How we solve it:**
- **Optimistic locking** via a `version` column on the `inventory` table.
- Every inventory record has a version number. When you adjust, you send the version you last read. The UPDATE only succeeds if the version still matches.
- If two people read version 5, the first write bumps it to 6. The second write fails because version 5 no longer exists → `409 Conflict` → user must refresh.

**For move operations (two rows):**
- We use **pessimistic locking** (`SELECT FOR UPDATE`) because two rows must change atomically. This locks both rows for the duration of the short transaction.

**Where in the code:**
- `backend/app/models/inventory.py` — `version` column
- `backend/app/services/inventory.py` — `adjust_inventory()` checks `inv.version != expected_version`
- `backend/app/services/inventory.py` — `move_inventory()` uses `.with_for_update()`

**If they ask "why optimistic instead of pessimistic for adjustments?":**
> In a small warehouse, concurrent edits to the *same* part at the *same* location are rare. Optimistic locking avoids holding database locks during the entire user interaction (read → think → submit). Reads are never blocked. When conflicts happen, the user gets a clear message. Pessimistic locking would make every read wait for every write, which hurts responsiveness with no benefit for low-contention scenarios.

**If they ask "why pessimistic for moves?":**
> A move touches two rows that must change together. If we used optimistic locking, we'd need to check two versions and handle partial failures. `SELECT FOR UPDATE` within a transaction is simpler, correct, and the lock is held for milliseconds — the entire operation is a single SQL transaction, not a user-facing wait.

---

### "Sometimes we can't figure out how or why our counts changed. It makes it hard to trust the numbers."

**How we solve it:**
- The `inventory_transactions` table is an **append-only audit log**. Rows are never updated or deleted.
- Every inventory change — add, remove, adjust, move — writes a transaction record inside the **same database transaction** as the quantity update.
- Each record captures: **what** changed (part, locations, quantity), **what type** (ADD/REMOVE/ADJUST/MOVE), **why** (reason field, required), **who** (performed_by), and **when** (timestamp).

**The atomic guarantee:**
- The quantity update and the audit log insert are in one `session.commit()`. If either fails, both roll back. There is **no state** where the count changes without a corresponding audit record.

**Where in the code:**
- `backend/app/models/transaction.py` — `InventoryTransaction` model (append-only, no update/delete endpoints)
- `backend/app/services/inventory.py` — both `adjust_inventory()` and `move_inventory()` create `InventoryTransaction` records in the same function/transaction
- `backend/app/api/inventory.py` — single `session.commit()` after both writes
- `backend/app/schemas/inventory.py` — `reason` is required (`min_length=1`)

**If they ask "what if someone enters a bad reason?":**
> That's a process problem, not a technical one. The system enforces that a reason exists. Making it meaningful is a team discipline issue. But the key insight is: before this system, they had *no* record of why counts changed. Now they have one for every single change, with a timestamp and a name attached. That's a massive trust improvement.

---

### "It would be nice to see how many parts we have overall, not just at a single location."

**How we solve it:**
- `GET /api/inventory/summary` returns total quantity per part across all locations.
- The SQL is a simple `SUM(quantity) GROUP BY part`.
- The frontend has two tabs on the Inventory page: "By Location" (detail) and "Overall Summary" (aggregated).

**Where in the code:**
- `backend/app/services/inventory.py` — `get_inventory_summary()` function
- `frontend/src/pages/InventoryPage.tsx` — tab toggle between detail and summary views

**If they ask "what about filtering the summary by category?":**
> That's a straightforward extension — add a `WHERE parts.category = :category` to the summary query and a category dropdown on the frontend. The schema already has the `category` column. I scoped it out of this iteration to keep it minimal.

---

### "We might add more warehouses in the future, but right now we just need something small that works."

**How we solve it:**
- Locations are a first-class entity in their own table, not hardcoded.
- The `locations.type` field ("warehouse", "shelf", "bin") supports a future hierarchy without schema changes.
- Adding a new warehouse is just `POST /api/locations`.
- The `inventory` table links parts to locations via foreign keys, so a new warehouse just means new location IDs — no code changes.

**If they ask "what about hierarchical locations (warehouse > aisle > shelf > bin)?":**
> You could add a `parent_id` self-referential foreign key on the `locations` table. The current flat model works for a small operation and doesn't preclude a hierarchy later. I didn't add it because the customer said "right now we just need something small that works."

---

## 2. Explicit Requirements Checklist

| # | Requirement | Implementation | Status |
|---|------------|---------------|--------|
| 1 | Add parts (part number, description, etc.) | `POST /api/parts` with part_number (unique), name, description, category | ✅ |
| 2 | Add locations (warehouse, shelf, etc.) | `POST /api/locations` with name (unique), description, type | ✅ |
| 3a | Adjust quantities of a part at a location | `POST /api/inventory/adjust` with optimistic locking + audit log | ✅ |
| 3b | Move inventory between locations | `POST /api/inventory/move` with pessimistic locking + audit log | ✅ |
| 3c | View current inventory (by location and overall) | `GET /api/inventory` (filterable) + `GET /api/inventory/summary` | ✅ |
| 4 | Understand and trust inventory numbers | Append-only `inventory_transactions` with reason, performed_by, timestamp | ✅ |

### Deliverables Checklist

| Deliverable | Where |
|------------|-------|
| Database schema | `backend/app/models/*.py` (SQLAlchemy ORM) + Alembic migration infrastructure in `backend/alembic/` |
| Application code | `backend/` (FastAPI) + `frontend/` (React + TypeScript) |
| Design choices documentation | `README.md` + `Plan.md` |
| How to run | `README.md` → `docker-compose up --build` |
| Assumptions | `README.md` → Assumptions section |

---

## 3. Architecture Decisions — Why These Technologies?

### Why FastAPI?
- **Async by default** — non-blocking database access via `asyncpg`, good for concurrent warehouse users.
- **Pydantic integration** — request/response validation is automatic. Invalid data never reaches the service layer.
- **Auto-generated Swagger docs** — the interviewer can open `/docs` and test every endpoint live without Postman.
- **Python** — pragmatic choice for a small team. Readable, maintainable, fast to build.

### Why PostgreSQL?
- The requirement says "relational database (Postgres, SQL Server Express, or MySQL)." Postgres has the best constraint support (CHECK, UNIQUE, FK), the best concurrency story (MVCC), and `SELECT FOR UPDATE` works cleanly.
- `CHECK (quantity >= 0)` is enforced at the DB level — no application bug can violate it.

### Why React + TypeScript + Tailwind?
- TypeScript catches API contract mismatches at compile time (the frontend types match the backend schemas).
- Tailwind keeps the UI consistent without a component library dependency.
- Vite for fast dev iteration.

### Why Docker Compose?
- One command to run everything: `docker-compose up --build`.
- No "works on my machine" — Postgres, backend, and frontend all containerized.
- The interviewer doesn't need Python, Node, or Postgres installed locally.

### Why a service layer?
- Routers handle HTTP concerns (status codes, query params). Services handle business logic (concurrency, atomic operations).
- If we needed to add a CLI, a message queue consumer, or tests, they'd all call the same service functions.
- Makes the concurrency logic testable in isolation.

---

## 4. What I Would Add With More Time

These are good things to mention proactively — it shows you know the gaps:

1. **Authentication** — JWT or session-based login. Replace the `performed_by` text field with an actual user identity. Right now, anyone can type any name.

2. **Pagination metadata** — The API supports `?page=1&size=50`, but doesn't return `total_count` or `has_next` in the response. Easy to add with a count query.

3. **Automated tests** — Unit tests for the service layer (especially concurrency edge cases), integration tests for the API endpoints. The service layer pattern makes this straightforward.

4. **Real-time updates** — WebSockets or polling so that when User A adjusts inventory, User B's view updates automatically instead of needing a manual refresh.

5. **Barcode/QR scanning** — For a real warehouse, you'd want to scan parts and locations rather than selecting from dropdowns.

6. **Reporting** — Export transactions to CSV, low-stock alerts, inventory valuation (if cost data were added).

7. **Category filtering on summary** — The schema has `category` on parts; adding it to the summary query is trivial.

8. **Hierarchical locations** — `parent_id` self-referential FK on locations for warehouse > aisle > shelf > bin.

---

## 5. Assumptions and Why

| Assumption | Reasoning |
|-----------|-----------|
| No authentication | The prompt says "small company." A `performed_by` field gives accountability without the complexity of a full auth system. Mentioned as a "more time" item. |
| Single-tenant | One company, one database. Multi-tenancy (row-level security, tenant IDs) is over-engineering for a widget manufacturer. |
| Integer quantities | Widget parts are counted in whole units. Fractional quantities (weight, volume) would need DECIMAL columns. |
| Soft deletes | If you hard-delete a part that has transaction history, you break the audit trail. `is_active = FALSE` hides it from views while preserving FK integrity. |
| Optimistic > pessimistic for single-row ops | Low user count means low contention. Optimistic locking gives better read performance and simpler code. |
| No cost/pricing data | Not mentioned in requirements. Easy to add a `unit_cost` column to `parts` if needed. |

---

## 6. Potential Interview Questions and Answers

**Q: "What happens if the database goes down mid-transaction?"**
> PostgreSQL uses WAL (Write-Ahead Logging). If the DB crashes mid-transaction, the transaction is rolled back on recovery. The inventory count and audit log are either both committed or both rolled back. ACID guarantees handle this.

**Q: "How does this handle 1000 concurrent users?"**
> Honestly, it's not optimized for that. For a small warehouse team (5-20 users), optimistic locking works well. For 1000 concurrent users hitting the same inventory rows, you'd want: connection pooling (PgBouncer), read replicas for queries, possibly event sourcing instead of direct updates, and horizontal scaling of the API layer. But the prompt says "small company" and "something small that works."

**Q: "Why not use an ORM-generated migration instead of create_all?"**
> The app uses `create_all` on startup for simplicity (tables are created if they don't exist). For production, Alembic is set up in the project and ready for proper version-controlled migrations. Given the time constraint, `create_all` was pragmatic.

**Q: "What if someone enters a negative adjustment that would make quantity negative?"**
> The `CHECK (quantity >= 0)` constraint in Postgres will reject the transaction with an IntegrityError. The application also validates this, but the database is the last line of defense. Belt and suspenders.

**Q: "Why not use a single SQL file for the schema?"**
> The SQLAlchemy models ARE the schema definition, and they're version-controlled. They auto-create the tables, and Alembic can generate migration diffs from them. A separate SQL file would be a second source of truth that could drift. That said, the Plan.md includes the full schema as documentation.

**Q: "How do you prevent someone from moving stock to the same location?"**
> Good catch — the frontend filters the "To Location" dropdown to exclude the selected "From Location." On the backend, you could add a validation check `from_location_id != to_location_id`, which would be a quick improvement.

**Q: "Why did you put the version on the inventory table instead of using database-level locking for everything?"**
> Application-level optimistic locking means reads are never blocked. In a UI-driven system, users read data, look at it for seconds or minutes, then submit. If we used `SELECT FOR UPDATE` on every read, we'd hold locks for the entire user think-time, blocking everyone else. The version column lets reads be instant and only checks for conflicts at write time.
