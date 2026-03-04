import uuid

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.inventory import Inventory
from app.models.location import Location
from app.models.part import Part
from app.models.transaction import InventoryTransaction, TransactionType


class ConflictError(Exception):
    pass


class InsufficientStockError(Exception):
    pass


class NotFoundError(Exception):
    pass


async def adjust_inventory(
    session: AsyncSession,
    part_id: uuid.UUID,
    location_id: uuid.UUID,
    quantity_change: int,
    reason: str,
    performed_by: str,
    expected_version: int,
) -> tuple[int, int]:
    """Atomically adjust inventory and log the transaction.

    Uses optimistic locking: the UPDATE only succeeds if the version
    matches what the caller last read.  Returns (new_quantity, new_version).
    """
    row = await session.execute(
        select(Inventory)
        .where(Inventory.part_id == part_id, Inventory.location_id == location_id)
        .with_for_update()
    )
    inv = row.scalar_one_or_none()

    if inv is None:
        if quantity_change < 0:
            raise NotFoundError("No inventory record exists for this part/location.")
        inv = Inventory(
            part_id=part_id,
            location_id=location_id,
            quantity=0,
            version=1,
        )
        session.add(inv)
        await session.flush()

    if inv.version != expected_version:
        raise ConflictError(
            "Inventory was modified by another user. Please refresh and retry."
        )

    inv.quantity = inv.quantity + quantity_change
    inv.version = inv.version + 1

    tx_type = TransactionType.ADD if quantity_change > 0 else TransactionType.REMOVE
    if expected_version > 1:
        tx_type = TransactionType.ADJUST

    transaction = InventoryTransaction(
        part_id=part_id,
        to_location_id=location_id if quantity_change > 0 else None,
        from_location_id=location_id if quantity_change < 0 else None,
        quantity=quantity_change,
        transaction_type=tx_type,
        reason=reason,
        performed_by=performed_by,
    )
    session.add(transaction)
    await session.flush()

    return inv.quantity, inv.version


async def move_inventory(
    session: AsyncSession,
    part_id: uuid.UUID,
    from_location_id: uuid.UUID,
    to_location_id: uuid.UUID,
    quantity: int,
    reason: str,
    performed_by: str,
) -> tuple[int, int]:
    """Atomically move stock between two locations.

    Uses pessimistic locking (SELECT FOR UPDATE) because two rows must
    change together.  Returns (from_quantity, to_quantity) after the move.
    """
    from_row = await session.execute(
        select(Inventory)
        .where(
            Inventory.part_id == part_id,
            Inventory.location_id == from_location_id,
        )
        .with_for_update()
    )
    from_inv = from_row.scalar_one_or_none()
    if from_inv is None or from_inv.quantity < quantity:
        raise InsufficientStockError(
            f"Insufficient stock at source location (have "
            f"{from_inv.quantity if from_inv else 0}, need {quantity})."
        )

    to_row = await session.execute(
        select(Inventory)
        .where(
            Inventory.part_id == part_id,
            Inventory.location_id == to_location_id,
        )
        .with_for_update()
    )
    to_inv = to_row.scalar_one_or_none()
    if to_inv is None:
        to_inv = Inventory(
            part_id=part_id,
            location_id=to_location_id,
            quantity=0,
            version=1,
        )
        session.add(to_inv)
        await session.flush()

    from_inv.quantity -= quantity
    from_inv.version += 1
    to_inv.quantity += quantity
    to_inv.version += 1

    transaction = InventoryTransaction(
        part_id=part_id,
        from_location_id=from_location_id,
        to_location_id=to_location_id,
        quantity=quantity,
        transaction_type=TransactionType.MOVE,
        reason=reason,
        performed_by=performed_by,
    )
    session.add(transaction)
    await session.flush()

    return from_inv.quantity, to_inv.quantity


async def get_inventory_summary(
    session: AsyncSession,
) -> list[dict]:
    """Total quantity per part across all locations."""
    result = await session.execute(
        select(
            Part.id.label("part_id"),
            Part.part_number,
            Part.name.label("part_name"),
            func.coalesce(func.sum(Inventory.quantity), 0).label("total_quantity"),
        )
        .outerjoin(Inventory, Part.id == Inventory.part_id)
        .where(Part.is_active.is_(True))
        .group_by(Part.id, Part.part_number, Part.name)
        .order_by(Part.part_number)
    )
    return [dict(row._mapping) for row in result.all()]
