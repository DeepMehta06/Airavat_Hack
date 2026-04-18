import { apiClient, ApiError } from "./client";

export type VoiceTerminalChannel = "stdout" | "stderr" | "status";

export type VoiceTerminalEventKind =
  | "line"
  | "process-start"
  | "process-exit"
  | "stdin"
  | "stop-request";

export interface VoiceTerminalEvent {
  id: number;
  channel: VoiceTerminalChannel;
  kind: VoiceTerminalEventKind;
  text: string;
  timestamp: string;
}

export interface VoiceTerminalStatus {
  running: boolean;
  script: string;
  args: string[];
}

export interface VoiceTerminalStartResponse {
  running: boolean;
  alreadyRunning?: boolean;
  command?: string[];
  cwd?: string;
}

export interface VoiceTerminalPatientProfileResponse {
  running: boolean;
  available: boolean;
  profile: Record<string, unknown> | null;
  path: string;
  updatedAt: string | null;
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

function resolveApiBase(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || "/api").trim();
  return raw.replace(/\/+$/, "") || "/api";
}

function buildStreamUrl(): string {
  return `${resolveApiBase()}/voice-terminal/stream`;
}

export const voiceTerminalApi = {
  async status(): Promise<VoiceTerminalStatus> {
    try {
      const response = await apiClient.get<VoiceTerminalStatus>("/voice-terminal/status");
      return response.data;
    } catch (error) {
      throw asApiError(error, "Unable to fetch voice terminal status");
    }
  },

  async start(): Promise<VoiceTerminalStartResponse> {
    try {
      const response = await apiClient.post<VoiceTerminalStartResponse>("/voice-terminal/start", {
        autoEnter: true,
        warmModels: true,
        recordIfRunning: true,
      });
      return response.data;
    } catch (error) {
      throw asApiError(error, "Unable to start speech terminal");
    }
  },

  async record(): Promise<{ success: boolean; message: string }> {
    try {
      const response = await apiClient.post<{ success: boolean; message: string }>("/voice-terminal/record");
      return response.data;
    } catch (error) {
      throw asApiError(error, "Unable to trigger recording");
    }
  },

  async stop(): Promise<{ running: boolean; message?: string }> {
    try {
      const response = await apiClient.post<{ running: boolean; message?: string }>("/voice-terminal/stop");
      return response.data;
    } catch (error) {
      throw asApiError(error, "Unable to stop speech terminal");
    }
  },

  async patientProfile(): Promise<VoiceTerminalPatientProfileResponse> {
    try {
      const response = await apiClient.get<VoiceTerminalPatientProfileResponse>("/voice-terminal/patient-profile");
      return response.data;
    } catch (error) {
      throw asApiError(error, "Unable to fetch patient profile JSON");
    }
  },

  connect(onEvent: (event: VoiceTerminalEvent) => void, onError?: () => void): EventSource {
    const source = new EventSource(buildStreamUrl());

    source.addEventListener("terminal", (rawEvent) => {
      if (!(rawEvent instanceof MessageEvent)) {
        return;
      }

      try {
        const parsed = JSON.parse(rawEvent.data) as VoiceTerminalEvent;
        onEvent(parsed);
      } catch {
        // Ignore malformed stream payloads.
      }
    });

    source.onerror = () => {
      if (onError) {
        onError();
      }
    };

    return source;
  },
};
