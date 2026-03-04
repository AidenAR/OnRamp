import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.models.location import Location
from app.models.part import Part
from app.models.transaction import InventoryTransaction, TransactionType
from app.schemas.inventory import TransactionResponse

router = APIRouter(prefix="/api/transactions", tags=["transactions"])


@router.get("", response_model=list[TransactionResponse])
async def list_transactions(
    part_id: uuid.UUID | None = Query(None),
    location_id: uuid.UUID | None = Query(None),
    transaction_type: TransactionType | None = Query(None),
    start_date: datetime | None = Query(None),
    end_date: datetime | None = Query(None),
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    session: AsyncSession = Depends(get_session),
):
    query = select(InventoryTransaction)
    if part_id:
        query = query.where(InventoryTransaction.part_id == part_id)
    if location_id:
        query = query.where(
            (InventoryTransaction.from_location_id == location_id)
            | (InventoryTransaction.to_location_id == location_id)
        )
    if transaction_type:
        query = query.where(InventoryTransaction.transaction_type == transaction_type)
    if start_date:
        query = query.where(InventoryTransaction.created_at >= start_date)
    if end_date:
        query = query.where(InventoryTransaction.created_at <= end_date)
    query = (
        query.order_by(InventoryTransaction.created_at.desc())
        .offset((page - 1) * size)
        .limit(size)
    )
    result = await session.execute(query)
    transactions = result.scalars().all()

    part_ids = {t.part_id for t in transactions}
    loc_ids = set()
    for t in transactions:
        if t.from_location_id:
            loc_ids.add(t.from_location_id)
        if t.to_location_id:
            loc_ids.add(t.to_location_id)

    parts_map: dict[uuid.UUID, Part] = {}
    if part_ids:
        parts_result = await session.execute(
            select(Part).where(Part.id.in_(part_ids))
        )
        for p in parts_result.scalars().all():
            parts_map[p.id] = p

    locs_map: dict[uuid.UUID, Location] = {}
    if loc_ids:
        locs_result = await session.execute(
            select(Location).where(Location.id.in_(loc_ids))
        )
        for loc in locs_result.scalars().all():
            locs_map[loc.id] = loc

    return [
        TransactionResponse(
            id=t.id,
            part_id=t.part_id,
            from_location_id=t.from_location_id,
            to_location_id=t.to_location_id,
            quantity=t.quantity,
            transaction_type=t.transaction_type,
            reason=t.reason,
            performed_by=t.performed_by,
            created_at=t.created_at,
            part_number=parts_map[t.part_id].part_number if t.part_id in parts_map else None,
            part_name=parts_map[t.part_id].name if t.part_id in parts_map else None,
            from_location_name=locs_map[t.from_location_id].name if t.from_location_id and t.from_location_id in locs_map else None,
            to_location_name=locs_map[t.to_location_id].name if t.to_location_id and t.to_location_id in locs_map else None,
        )
        for t in transactions
    ]
