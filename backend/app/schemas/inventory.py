import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.transaction import TransactionType


class InventoryResponse(BaseModel):
    id: uuid.UUID
    part_id: uuid.UUID
    location_id: uuid.UUID
    quantity: int
    version: int
    created_at: datetime
    updated_at: datetime
    part_number: str | None = None
    part_name: str | None = None
    location_name: str | None = None

    model_config = {"from_attributes": True}


class InventorySummaryItem(BaseModel):
    part_id: uuid.UUID
    part_number: str
    part_name: str
    total_quantity: int


class AdjustRequest(BaseModel):
    part_id: uuid.UUID
    location_id: uuid.UUID
    quantity_change: int
    reason: str = Field(..., min_length=1)
    performed_by: str = Field(..., min_length=1)
    version: int


class AdjustResponse(BaseModel):
    part_id: uuid.UUID
    location_id: uuid.UUID
    new_quantity: int
    version: int


class MoveRequest(BaseModel):
    part_id: uuid.UUID
    from_location_id: uuid.UUID
    to_location_id: uuid.UUID
    quantity: int = Field(..., gt=0)
    reason: str = Field(..., min_length=1)
    performed_by: str = Field(..., min_length=1)


class MoveResponse(BaseModel):
    part_id: uuid.UUID
    from_location_id: uuid.UUID
    to_location_id: uuid.UUID
    from_quantity: int
    to_quantity: int


class TransactionResponse(BaseModel):
    id: uuid.UUID
    part_id: uuid.UUID
    from_location_id: uuid.UUID | None
    to_location_id: uuid.UUID | None
    quantity: int
    transaction_type: TransactionType
    reason: str | None
    performed_by: str | None
    created_at: datetime
    part_number: str | None = None
    part_name: str | None = None
    from_location_name: str | None = None
    to_location_name: str | None = None

    model_config = {"from_attributes": True}
