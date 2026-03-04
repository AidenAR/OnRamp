import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.database import get_session
from app.models.inventory import Inventory
from app.schemas.inventory import (
    AdjustRequest,
    AdjustResponse,
    InventoryResponse,
    InventorySummaryItem,
    MoveRequest,
    MoveResponse,
)
from app.services.inventory import (
    ConflictError,
    InsufficientStockError,
    NotFoundError,
    adjust_inventory,
    get_inventory_summary,
    move_inventory,
)

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


@router.get("", response_model=list[InventoryResponse])
async def list_inventory(
    part_id: uuid.UUID | None = Query(None),
    location_id: uuid.UUID | None = Query(None),
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    session: AsyncSession = Depends(get_session),
):
    query = (
        select(Inventory)
        .options(joinedload(Inventory.part), joinedload(Inventory.location))
    )
    if part_id:
        query = query.where(Inventory.part_id == part_id)
    if location_id:
        query = query.where(Inventory.location_id == location_id)
    query = query.order_by(Inventory.updated_at.desc()).offset((page - 1) * size).limit(size)
    result = await session.execute(query)
    rows = result.unique().scalars().all()

    return [
        InventoryResponse(
            id=r.id,
            part_id=r.part_id,
            location_id=r.location_id,
            quantity=r.quantity,
            version=r.version,
            created_at=r.created_at,
            updated_at=r.updated_at,
            part_number=r.part.part_number if r.part else None,
            part_name=r.part.name if r.part else None,
            location_name=r.location.name if r.location else None,
        )
        for r in rows
    ]


@router.get("/summary", response_model=list[InventorySummaryItem])
async def inventory_summary(
    session: AsyncSession = Depends(get_session),
):
    return await get_inventory_summary(session)


@router.post("/adjust", response_model=AdjustResponse)
async def adjust(
    body: AdjustRequest,
    session: AsyncSession = Depends(get_session),
):
    try:
        new_qty, new_ver = await adjust_inventory(
            session,
            part_id=body.part_id,
            location_id=body.location_id,
            quantity_change=body.quantity_change,
            reason=body.reason,
            performed_by=body.performed_by,
            expected_version=body.version,
        )
        await session.commit()
    except ConflictError as e:
        raise HTTPException(status_code=409, detail=str(e))
    except NotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    return AdjustResponse(
        part_id=body.part_id,
        location_id=body.location_id,
        new_quantity=new_qty,
        version=new_ver,
    )


@router.post("/move", response_model=MoveResponse)
async def move(
    body: MoveRequest,
    session: AsyncSession = Depends(get_session),
):
    if body.from_location_id == body.to_location_id:
        raise HTTPException(
            status_code=400, detail="Source and destination locations must differ."
        )
    try:
        from_qty, to_qty = await move_inventory(
            session,
            part_id=body.part_id,
            from_location_id=body.from_location_id,
            to_location_id=body.to_location_id,
            quantity=body.quantity,
            reason=body.reason,
            performed_by=body.performed_by,
        )
        await session.commit()
    except InsufficientStockError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return MoveResponse(
        part_id=body.part_id,
        from_location_id=body.from_location_id,
        to_location_id=body.to_location_id,
        from_quantity=from_qty,
        to_quantity=to_qty,
    )
