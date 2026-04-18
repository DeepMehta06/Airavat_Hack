export type WhisperLanguage = 'en' | 'hi' | 'mr';

export interface TranscriptResult {
  text: string;
  detectedLanguage: string;
  segments: Array<{ text: string; start: number; end: number }>;
  confidence?: number;
  noiseLevel?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export async function transcribeAudio(
  audioBlob: Blob,
  language: WhisperLanguage = 'hi'
): Promise<TranscriptResult> {
  const formData = new FormData();
  formData.append('file', audioBlob, 'recording.webm');
  formData.append('model', 'whisper-large-v3');
  formData.append('language', language);
  formData.append('response_format', 'verbose_json');
  formData.append('prompt', 'ASHA worker recording patient health information in rural India.');

  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${import.meta.env.VITE_GROQ_API_KEY}` },
    body: formData
  });

  if (!res.ok) throw new Error(`Whisper API error: ${res.status}`);
  const data = await res.json();

  const segments = Array.isArray(data.segments) ? data.segments : [];
  const noSpeechScores = segments
    .map((segment: any) => segment?.no_speech_prob)
    .filter((value: any) => typeof value === 'number');

  let noiseLevel: number | undefined;
  let confidence: number | undefined;

  if (noSpeechScores.length > 0) {
    const avgNoSpeech = noSpeechScores.reduce((sum: number, value: number) => sum + value, 0) / noSpeechScores.length;
    noiseLevel = clamp(Number(avgNoSpeech.toFixed(3)), 0, 1);
    confidence = Math.round((1 - noiseLevel) * 100);
  }

  return {
    text: data.text,
    detectedLanguage: data.language ?? language,
    segments,
    confidence,
    noiseLevel,
  };
}
