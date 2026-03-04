import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 409) {
      window.dispatchEvent(
        new CustomEvent('inventory-conflict', {
          detail: error.response.data?.detail ?? 'Record modified by another user.',
        }),
      );
    }
    return Promise.reject(error);
  },
);

export default api;
