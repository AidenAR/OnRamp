import api from './client';

export interface Part {
  id: string;
  part_number: string;
  name: string;
  description: string | null;
  category: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PartCreate {
  part_number: string;
  name: string;
  description?: string;
  category?: string;
}

export interface PartUpdate {
  name?: string;
  description?: string;
  category?: string;
}

export const getParts = (search?: string, category?: string) =>
  api.get<Part[]>('/parts', { params: { search, category } }).then((r) => r.data);

export const getPart = (id: string) =>
  api.get<Part>(`/parts/${id}`).then((r) => r.data);

export const createPart = (data: PartCreate) =>
  api.post<Part>('/parts', data).then((r) => r.data);

export const updatePart = (id: string, data: PartUpdate) =>
  api.put<Part>(`/parts/${id}`, data).then((r) => r.data);

export const deletePart = (id: string) => api.delete(`/parts/${id}`);
