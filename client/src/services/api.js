import axios from 'axios';

function normalizeApiBaseUrl() {
  const configuredValue = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  const isProductionHost = typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname);
  const configured = configuredValue || (isProductionHost ? 'https://webintentos-6h0h.onrender.com/api' : '/api');
  if (!configured || configured === '/') return '/api';
  if (/^https?:\/\//i.test(configured) && !configured.endsWith('/api')) return `${configured}/api`;
  return configured;
}

export function getBackendOrigin() {
  const apiBase = normalizeApiBaseUrl();
  if (/^https?:\/\//i.test(apiBase)) return apiBase.replace(/\/api$/, '').replace(/\/+$/, '');
  return window.location.origin;
}

const API_BASE_URL = normalizeApiBaseUrl();

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token =
    localStorage.getItem('webintentos_token') ||
    sessionStorage.getItem('webintentos_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const currentPath = window.location.pathname;
      localStorage.removeItem('webintentos_token');
      localStorage.removeItem('webintentos_user');
      sessionStorage.removeItem('webintentos_token');
      sessionStorage.removeItem('webintentos_user');
      if (currentPath !== '/auth' && currentPath !== '/') {
        window.dispatchEvent(new CustomEvent('webintentos:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const apiMessage =
    error?.response?.data?.error?.message || error?.response?.data?.message;
  if (apiMessage) return apiMessage;

  if (!error?.response || (error.response.status >= 500 && !error.response.data?.error)) {
    return 'Unable to reach WebIntentOS backend API. Verify the backend server is running on port 5000 and connected to MongoDB.';
  }

  return error?.message || fallback;
}

export function getErrorPayload(error) {
  return error?.response?.data?.error || { message: getErrorMessage(error) };
}
