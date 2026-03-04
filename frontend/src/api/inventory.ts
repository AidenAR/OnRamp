import api from './client';

export interface InventoryRecord {
  id: string;
  part_id: string;
  location_id: string;
  quantity: number;
  version: number;
  created_at: string;
  updated_at: string;
  part_number: string | null;
  part_name: string | null;
  location_name: string | null;
}

export interface InventorySummaryItem {
  part_id: string;
  part_number: string;
  part_name: string;
  total_quantity: number;
}

export interface AdjustRequest {
  part_id: string;
  location_id: string;
  quantity_change: number;
  reason: string;
  performed_by: string;
  version: number;
}

export interface AdjustResponse {
  part_id: string;
  location_id: string;
  new_quantity: number;
  version: number;
}

export interface MoveRequest {
  part_id: string;
  from_location_id: string;
  to_location_id: string;
  quantity: number;
  reason: string;
  performed_by: string;
}

export interface Transaction {
  id: string;
  part_id: string;
  from_location_id: string | null;
  to_location_id: string | null;
  quantity: number;
  transaction_type: 'ADD' | 'REMOVE' | 'ADJUST' | 'MOVE';
  reason: string | null;
  performed_by: string | null;
  created_at: string;
  part_number: string | null;
  part_name: string | null;
  from_location_name: string | null;
  to_location_name: string | null;
}

export const getInventory = (partId?: string, locationId?: string) =>
  api
    .get<InventoryRecord[]>('/inventory', {
      params: { part_id: partId, location_id: locationId },
    })
    .then((r) => r.data);

export const getInventorySummary = () =>
  api.get<InventorySummaryItem[]>('/inventory/summary').then((r) => r.data);

export const adjustInventory = (data: AdjustRequest) =>
  api.post<AdjustResponse>('/inventory/adjust', data).then((r) => r.data);

export const moveInventory = (data: MoveRequest) =>
  api.post('/inventory/move', data).then((r) => r.data);

export const getTransactions = (params?: {
  part_id?: string;
  location_id?: string;
  transaction_type?: string;
}) => api.get<Transaction[]>('/transactions', { params }).then((r) => r.data);
