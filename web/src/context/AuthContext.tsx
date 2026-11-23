import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import apiClient from '../services/apiClient';
import type { User, ApiResponse } from '../types';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  isAdmin: boolean;
  login: (login: string, password: string, remember?: boolean) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = 'patrimonio_marcona_token';
const USER_KEY = 'patrimonio_marcona_user';

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedToken = localStorage.getItem(TOKEN_KEY);
    const savedUser = localStorage.getItem(USER_KEY);

    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
        // Opcional: revalidar sesión con /api/v1/auth/me
        apiClient
          .get<ApiResponse<User>>('/auth/me')
          .then((res) => {
            if (res.data.success && res.data.data) {
              setUser(res.data.data);
              localStorage.setItem(USER_KEY, JSON.stringify(res.data.data));
            }
          })
          .catch(() => {
            // Si el token expiró, se limpia
            logout();
          })
          .finally(() => {
            setLoading(false);
          });
        return;
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
      }
    }
    setLoading(false);
  }, []);

  const login = async (loginInput: string, password: string, remember: boolean = true) => {
    try {
      const response = await apiClient.post<ApiResponse<{ token: string; user: User }>>('/auth/login', {
        login: loginInput.trim(),
        password,
        device_name: 'Panel Web Marcona',
      });

      if (response.data.success && response.data.data) {
        const { token: receivedToken, user: receivedUser } = response.data.data;
        setToken(receivedToken);
        setUser(receivedUser);

        if (remember) {
          localStorage.setItem(TOKEN_KEY, receivedToken);
          localStorage.setItem(USER_KEY, JSON.stringify(receivedUser));
        } else {
          sessionStorage.setItem(TOKEN_KEY, receivedToken);
          sessionStorage.setItem(USER_KEY, JSON.stringify(receivedUser));
          localStorage.setItem(TOKEN_KEY, receivedToken);
          localStorage.setItem(USER_KEY, JSON.stringify(receivedUser));
        }

        return { success: true };
      }
      return { success: false, message: response.data.message || 'Error al iniciar sesión' };
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Credenciales inválidas o error de conexión';
      return { success: false, message: msg };
    }
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Ignorar fallo de red
    } finally {
      setUser(null);
      setToken(null);
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
    }
  };

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
    localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
  };

  const isAdmin = user?.rol?.toUpperCase() === 'ADMIN';

  return (
    <AuthContext.Provider value={{ user, token, loading, isAdmin, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
};
