import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import type { ApiResponse, Bien, RegistradorResumen } from '../types';

const rawBaseUrl = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/v1').trim();
const BASE_URL = rawBaseUrl.endsWith('/') ? rawBaseUrl.slice(0, -1) : rawBaseUrl;

export const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
  },
});

// Inyectar Bearer token si existe en localStorage
apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem('patrimonio_marcona_token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Manejo centralizado de 401
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('patrimonio_marcona_token');
      localStorage.removeItem('patrimonio_marcona_user');
    }
    return Promise.reject(error);
  }
);

export const marcarBienImpreso = async (bienId: number): Promise<Bien | null> => {
  const res = await apiClient.post<ApiResponse<Bien>>(`/bienes/${bienId}/marcar-impreso`);
  return res.data.success ? res.data.data : null;
};

export const getBienesRegistradores = async (): Promise<RegistradorResumen[]> => {
  const res = await apiClient.get<ApiResponse<RegistradorResumen[]>>('/bienes/registradores', {
    params: { _t: Date.now() },
  });
  return res.data.success && Array.isArray(res.data.data) ? res.data.data : [];
};

export default apiClient;
