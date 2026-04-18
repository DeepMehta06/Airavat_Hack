import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { getAuthToken, setAuthToken, clearAuthToken, getChwId, setChwId } from './api/client';
import { authApi, ProfileResponse } from './api/auth';

export interface AuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  profile: ProfileResponse | null;
  error: string | null;
  
  // Actions
  login: (phone: string, otp: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  createProfile: (data: any) => Promise<void>;
  updateProfile: (data: any) => Promise<void>;
  clearError: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Check auth on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = getAuthToken();
        if (token) {
          // Try to fetch profile to verify token validity
          const prof = await authApi.getProfile();
          setProfile(prof);
          setIsAuthenticated(true);
        }
      } catch (err) {
        clearAuthToken();
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = async (phone: string, otp: string, name?: string) => {
    try {
      setError(null);
      setIsLoading(true);
      const response = await authApi.verifyOtp(phone, otp, name);
      
      // Server returns { user, tokens: { accessToken, refreshToken } }
      const token = (response as any).tokens?.accessToken || (response as any).token;
      const userId = (response as any).user?.id || (response as any).chw?.id;
      
      setAuthToken(token);
      if (userId) setChwId(userId);
      
      // Try to get full profile; if endpoint not ready, use user from verify response
      try {
        const prof = await authApi.getProfile();
        setProfile(prof);
      } catch {
        // Fall back to user data from verify response
        const userData = (response as any).user;
        if (userData) setProfile(userData as any);
      }
      setIsAuthenticated(true);
    } catch (err: any) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      setError(null);
      await authApi.logout();
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      clearAuthToken();
      setIsAuthenticated(false);
      setProfile(null);
    }
  };

  const createProfile = async (data: any) => {
    try {
      setError(null);
      setIsLoading(true);
      const prof = await authApi.createProfile(data);
      setProfile(prof);
    } catch (err: any) {
      const message = err instanceof Error ? err.message : 'Profile creation failed';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const updateProfile = async (data: any) => {
    try {
      setError(null);
      setIsLoading(true);
      const prof = await authApi.updateProfile(data);
      setProfile(prof);
    } catch (err: any) {
      const message = err instanceof Error ? err.message : 'Profile update failed';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const clearError = () => setError(null);

  const value: AuthContextType = {
    isAuthenticated,
    isLoading,
    profile,
    error,
    login,
    logout,
    createProfile,
    updateProfile,
    clearError,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
