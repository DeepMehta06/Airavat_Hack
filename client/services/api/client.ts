import axios, { AxiosInstance, AxiosError } from 'axios';

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

// Error handling
export class ApiError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public data?: any
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Create axios instance
const createApiClient = (): AxiosInstance => {
  const client = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '/api',
    timeout: 30000,
    headers: {
      'Content-Type': 'application/json',
    },
  });

  // Request interceptor - add auth token
  client.interceptors.request.use(
    (config) => {
      const token = localStorage.getItem('authToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  // Response interceptor - handle errors globally
  client.interceptors.response.use(
    (response) => response,
    (error: AxiosError) => {
      if (error.response?.status === 401) {
        // Token expired - logout
        localStorage.removeItem('authToken');
        localStorage.removeItem('chw_id');
        window.location.href = '/login';
      }

      const data = error.response?.data as any;
      const detail = data?.detail;
      const message =
        data?.error ||
        data?.message ||
        detail?.error ||
        detail?.message ||
        error.message;
      
      throw new ApiError(
        error.response?.status || 500,
        message,
        data
      );
    }
  );

  return client;
};

export const apiClient = createApiClient();

// Helper functions
export const getAuthToken = (): string | null => {
  return localStorage.getItem('authToken');
};

export const setAuthToken = (token: string): void => {
  localStorage.setItem('authToken', token);
};

export const clearAuthToken = (): void => {
  localStorage.removeItem('authToken');
  localStorage.removeItem('chw_id');
};

export const getChwId = (): string | null => {
  return localStorage.getItem('chw_id');
};

export const setChwId = (id: string): void => {
  localStorage.setItem('chw_id', id);
};
