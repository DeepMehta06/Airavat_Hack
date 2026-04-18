import type {
  AnalyzeCompleteRequest,
  AnalyzeCompleteResponse,
  ConversationTurnRequest,
  ConversationTurnResponse,
  GossipExportResponse,
  ImageAnalyzeRequest,
  ImageAnalyzeResponse,
  GossipPacket,
} from "@shared/api";
import { apiClient, ApiError } from "./client";

export interface HealthResponse {
  status: string;
  time?: string;
}

export interface PingResponse {
  message: string;
}

export interface GossipApplyResponse {
  success: boolean;
  applied: number;
  message: string;
  packetId?: string;
}

function asApiError(error: unknown, fallback: string): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (error instanceof Error) {
    return new ApiError(500, error.message);
  }

  return new ApiError(500, fallback);
}

export const healthcareApi = {
  ping: async (): Promise<PingResponse> => {
    const response = await apiClient.get<PingResponse>("/ping");
    return response.data;
  },

  health: async (): Promise<HealthResponse> => {
    const response = await apiClient.get<HealthResponse>("/health");
    return response.data;
  },

  analyzeComplete: async (
    payload: AnalyzeCompleteRequest,
  ): Promise<AnalyzeCompleteResponse> => {
    try {
      const response = await apiClient.post<AnalyzeCompleteResponse>("/analyze-complete", payload);
      return response.data;
    } catch (error) {
      throw asApiError(error, "Failed to complete analysis");
    }
  },

  imageAnalyze: async (
    payload: ImageAnalyzeRequest,
  ): Promise<ImageAnalyzeResponse> => {
    try {
      const response = await apiClient.post<ImageAnalyzeResponse>("/image-analyze", payload);
      return response.data;
    } catch (error) {
      throw asApiError(error, "Failed to analyze image");
    }
  },

  gossipApply: async (packet: GossipPacket): Promise<GossipApplyResponse> => {
    try {
      const response = await apiClient.post<GossipApplyResponse>("/gossip/apply", { packet });
      return response.data;
    } catch (error) {
      throw asApiError(error, "Failed to apply gossip packet");
    }
  },

  gossipExport: async (excludeChwId: string, limit = 30): Promise<GossipExportResponse> => {
    try {
      const response = await apiClient.get<GossipExportResponse>("/gossip/export", {
        params: { excludeChwId, limit },
      });
      return response.data;
    } catch (error) {
      throw asApiError(error, "Failed to export gossip packets");
    }
  },

  conversationNextTurn: async (
    payload: ConversationTurnRequest,
  ): Promise<ConversationTurnResponse> => {
    try {
      const response = await apiClient.post<ConversationTurnResponse>("/conversation/next-turn", payload);
      return response.data;
    } catch (error) {
      throw asApiError(error, "Failed to generate doctor question");
    }
  },
};
