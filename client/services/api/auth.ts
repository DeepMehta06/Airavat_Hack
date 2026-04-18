import { apiClient, ApiResponse, ApiError } from './client';

export interface SendOtpRequest {
  phone: string;
}

export interface SendOtpResponse {
  success: boolean;
  message: string;
  expiresIn: number; // seconds
  otpId?: string;
  sent?: boolean;
  method?: 'twilio' | 'dev';
}

export interface VerifyOtpRequest {
  phone: string;
  otp: string;
  name?: string;
}

export interface VerifyOtpResponse {
  token: string;
  chw: {
    id: string;
    phone: string;
    name?: string;
    facility?: string;
  };
}

export interface CreateProfileRequest {
  name: string;
  email?: string;
  facility: string;
  region: string;
  state: string;
  experience: number;
  specializations?: string[];
}

export interface ProfileResponse {
  id: string;
  phone: string;
  name: string;
  email?: string;
  facility: string;
  region: string;
  state: string;
  experience: number;
  specializations: string[];
  createdAt: string;
  updatedAt: string;
}

function unwrapApiPayload<T>(payload: any): T {
  return (payload?.data || payload?.user || payload?.profile || payload) as T;
}

export const authApi = {
  // Send OTP to phone number
  sendOtp: async (phone: string): Promise<SendOtpResponse> => {
    const response = await apiClient.post<ApiResponse<SendOtpResponse>>(
      '/auth/request-otp',
      { phoneNumber: phone }  // server expects 'phoneNumber'
    );
    return response.data.data || response.data as any;
  },

  // Verify OTP and get token
  verifyOtp: async (
    phone: string,
    otp: string,
    name?: string
  ): Promise<VerifyOtpResponse> => {
    const response = await apiClient.post<ApiResponse<VerifyOtpResponse>>(
      '/auth/verify-otp',
      { phoneNumber: phone, otp, name }  // server expects 'phoneNumber'
    );
    return response.data.data || response.data as any;
  },

  // Create CHW profile during onboarding
  createProfile: async (
    data: CreateProfileRequest
  ): Promise<ProfileResponse> => {
    const response = await apiClient.post<ApiResponse<ProfileResponse>>(
      '/chw/profile',
      data
    );
    return unwrapApiPayload<ProfileResponse>(response.data);
  },

  // Get current CHW profile
  getProfile: async (): Promise<ProfileResponse> => {
    const response = await apiClient.get<ApiResponse<ProfileResponse>>(
      '/auth/me'
    );
    return unwrapApiPayload<ProfileResponse>(response.data);
  },

  // Update CHW profile
  updateProfile: async (
    data: Partial<CreateProfileRequest>
  ): Promise<ProfileResponse> => {
    const response = await apiClient.patch<ApiResponse<ProfileResponse>>(
      '/chw/profile',
      data
    );
    return unwrapApiPayload<ProfileResponse>(response.data);
  },

  // Logout
  logout: async (): Promise<void> => {
    try {
      await apiClient.post('/auth/logout');
    } catch (error) {
      // Logout locally anyway
      console.error('Logout error:', error);
    }
  },
};
