import api from './client';

export interface Location {
  id: string;
  name: string;
  description: string | null;
  type: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LocationCreate {
  name: string;
  description?: string;
  type?: string;
}

export interface LocationUpdate {
  name?: string;
  description?: string;
  type?: string;
}

export const getLocations = (type?: string) =>
  api.get<Location[]>('/locations', { params: { type } }).then((r) => r.data);

export const getLocation = (id: string) =>
  api.get<Location>(`/locations/${id}`).then((r) => r.data);

export const createLocation = (data: LocationCreate) =>
  api.post<Location>('/locations', data).then((r) => r.data);

export const updateLocation = (id: string, data: LocationUpdate) =>
  api.put<Location>(`/locations/${id}`, data).then((r) => r.data);

export const deleteLocation = (id: string) => api.delete(`/locations/${id}`);
