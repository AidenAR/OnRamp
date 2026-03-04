import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.models.part import Part
from app.schemas.part import PartCreate, PartResponse, PartUpdate

router = APIRouter(prefix="/api/parts", tags=["parts"])


@router.get("", response_model=list[PartResponse])
async def list_parts(
    search: str | None = Query(None),
    category: str | None = Query(None),
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    session: AsyncSession = Depends(get_session),
):
    query = select(Part).where(Part.is_active.is_(True))
    if search:
        query = query.where(
            Part.part_number.ilike(f"%{search}%")
            | Part.name.ilike(f"%{search}%")
        )
    if category:
        query = query.where(Part.category == category)
    query = query.order_by(Part.part_number).offset((page - 1) * size).limit(size)
    result = await session.execute(query)
    return result.scalars().all()


@router.post("", response_model=PartResponse, status_code=201)
async def create_part(
    body: PartCreate,
    session: AsyncSession = Depends(get_session),
):
    existing = await session.execute(
        select(Part).where(Part.part_number == body.part_number)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=409,
            detail=f"Part number '{body.part_number}' already exists.",
        )
    part = Part(**body.model_dump())
    session.add(part)
    await session.commit()
    await session.refresh(part)
    return part


@router.get("/{part_id}", response_model=PartResponse)
async def get_part(
    part_id: uuid.UUID,
    session: AsyncSession = Depends(get_session),
):
    result = await session.execute(select(Part).where(Part.id == part_id))
    part = result.scalar_one_or_none()
    if not part:
        raise HTTPException(status_code=404, detail="Part not found.")
    return part


@router.put("/{part_id}", response_model=PartResponse)
async def update_part(
    part_id: uuid.UUID,
    body: PartUpdate,
    session: AsyncSession = Depends(get_session),
):
    result = await session.execute(select(Part).where(Part.id == part_id))
    part = result.scalar_one_or_none()
    if not part or not part.is_active:
        raise HTTPException(status_code=404, detail="Part not found.")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(part, field, value)
    await session.commit()
    await session.refresh(part)
    return part


@router.delete("/{part_id}", status_code=204)
async def delete_part(
    part_id: uuid.UUID,
    session: AsyncSession = Depends(get_session),
):
    result = await session.execute(select(Part).where(Part.id == part_id))
    part = result.scalar_one_or_none()
    if not part or not part.is_active:
        raise HTTPException(status_code=404, detail="Part not found.")
    part.is_active = False
    await session.commit()
