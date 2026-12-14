import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const SOCKET_ORIGIN = import.meta.env.VITE_SOCKET_URL || '';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('soldout_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.message ||
      'Something went wrong. Please try again.';
    const normalized = new Error(message);
    normalized.status = error.response?.status;
    normalized.details = error.response?.data?.details;
    return Promise.reject(normalized);
  }
);

export function resolveMediaUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  if (url.startsWith('/uploads')) {
    return SOCKET_ORIGIN ? `${SOCKET_ORIGIN.replace(/\/$/, '')}${url}` : url;
  }
  return url;
}
