import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { router } from 'expo-router';
import { authStore } from '../store/authStore';
import { clearAllCache } from '../store/dataCache';
import type { ApiResponse, Bien } from '../types';

const rawBaseUrl = (process.env.EXPO_PUBLIC_API_URL || 'https://api-patrimonio.munimarcona.gob.pe/api/v1').trim();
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

// Interceptor para inyectar token Sanctum Bearer y cabeceras anti-caché
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await authStore.getToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.headers) {
      config.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
      config.headers['Pragma'] = 'no-cache';
    }
    // Parámetro anti-caché para prevenir respuestas viejas en iOS NSURLCache
    if (config.method?.toLowerCase() === 'get') {
      config.params = {
        ...config.params,
        _t: Date.now(),
      };
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Interceptor para capturar respuestas y manejar deslogueo en 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response && error.response.status === 401) {
      await authStore.clearAuth();
      await clearAllCache();
      try {
        router.replace('/(auth)/login');
      } catch {
        // Ignorar si el router aún no está montado en este ciclo
      }
    }
    return Promise.reject(error);
  }
);

export const marcarBienImpreso = async (bienId: number): Promise<Bien | null> => {
  const res = await apiClient.post<ApiResponse<Bien>>(`/bienes/${bienId}/marcar-impreso`);
  return res.data.success ? res.data.data : null;
};

export default apiClient;
