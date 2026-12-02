import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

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
  return (
    error?.response?.data?.error?.message ||
    error?.response?.data?.message ||
    error?.message ||
    fallback
  );
}

export function getErrorPayload(error) {
  return error?.response?.data?.error || { message: getErrorMessage(error) };
}
