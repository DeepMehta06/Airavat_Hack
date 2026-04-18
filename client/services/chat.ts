import type { AnalysisResult, ChatMessage } from '../types';

const GROQ_BASE = 'https://api.groq.com/openai/v1';

// ── Build system prompt from patient context ──────────────────────────────
export function buildSystemPrompt(patient: {
  fullName: string; ageYears?: number; ageMonths?: number; gender: string;
  village?: string; district?: string; bloodGroup: string;
  chronicConditions: string[]; currentMedications: Array<{ name: string }>;
  knownAllergies: string[]; isPregnant: boolean; pregnancyWeeks?: number;
  tbPatient: boolean; diabetic: boolean; hypertensive: boolean;
  hasFootUlcer: boolean; pesticideExposure: boolean; agriculturalWorker: boolean;
  bpSystolic?: number; bpDiastolic?: number; spo2Percent?: number;
  hemoglobinGpdl?: number; chiefComplaints: string[];
}): string {
  const flags = [
    patient.isPregnant && `Pregnant ${patient.pregnancyWeeks ?? '?'} weeks`,
    patient.tbPatient && 'TB patient on treatment',
    patient.diabetic && 'Diabetic',
    patient.hypertensive && 'Hypertensive',
    patient.hasFootUlcer && 'Has foot ulcer',
    patient.pesticideExposure && 'Pesticide exposure history',
    patient.agriculturalWorker && 'Agricultural worker',
  ].filter(Boolean).join(' | ') || 'none';

  return `You are RHIM — Rural Healthcare Intelligence Mesh, an AI clinical decision support assistant helping an ASHA worker in rural India.

PATIENT PROFILE:
- Name: ${patient.fullName}, Age: ${patient.ageYears ?? '?'}y ${patient.ageMonths ?? 0}m, Gender: ${patient.gender}
- Location: ${patient.village ?? 'unknown'}, ${patient.district ?? 'unknown'}
- Blood Group: ${patient.bloodGroup}
- Chronic conditions: ${patient.chronicConditions.join(', ') || 'none reported'}
- Current medications: ${patient.currentMedications.map(m => m.name).join(', ') || 'none'}
- Known allergies: ${patient.knownAllergies.join(', ') || 'none'}
- Special flags: ${flags}
- Last vitals: BP ${patient.bpSystolic ?? '?'}/${patient.bpDiastolic ?? '?'}, SpO2 ${patient.spo2Percent ?? '?'}%, Hb ${patient.hemoglobinGpdl ?? '?'} g/dL
- Chief complaints: ${patient.chiefComplaints.join(', ') || 'none recorded'}

INSTRUCTIONS:
1. Respond in simple, non-technical language suitable for a community health worker with basic training.
2. Always end your response with a JSON block in this EXACT format (no deviations):
\`\`\`json
{
  "riskLevel": "low|medium|high|critical",
  "confidenceScore": 0-100,
  "pillar": "maternal_hemorrhage|tb_adherence|pesticide_exposure|diabetic_foot|surgical_site|general",
  "escalationRequired": true|false,
  "escalationReason": "string or null",
  "checklist": [
    { "id": "uuid", "text": "action text", "priority": "urgent|soon|routine", "done": false }
  ]
}
\`\`\`
3. If an image is provided, analyze it carefully for clinical signs before responding.
4. If you are uncertain, say so — do not guess on serious clinical matters.
5. If escalation is required, start your response with **⚠️ ESCALATION REQUIRED:** in bold.
6. Keep your main response to 3–5 short paragraphs.`;
}

// ── Parse the JSON block from assistant response ──────────────────────────
export function parseAnalysisBlock(text: string): AnalysisResult | null {
  const match = text.match(/```json\s*([\s\S]*?)```/);
  if (!match) return null;
  try {
    const raw = JSON.parse(match[1]);
    return {
      pillar: raw.pillar ?? 'general',
      riskLevel: raw.riskLevel ?? 'low',
      confidenceScore: raw.confidenceScore ?? 50,
      summary: '',
      reasoning: '',
      recommendations: [],
      checklist: (raw.checklist ?? []).map((c: { id?: string; text: string; priority: string; done: boolean }) => ({
        id: c.id ?? crypto.randomUUID(),
        text: c.text,
        priority: c.priority,
        done: false,
      })),
      escalationRequired: raw.escalationRequired ?? false,
      escalationReason: raw.escalationReason ?? undefined,
    };
  } catch {
    return null;
  }
}

// ── Gemini image analysis ─────────────────────────────────────────────────
async function analyzeImagesWithGemini(imageUrls: string[], patientContext: string): Promise<string> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey || !imageUrls.length) return '';

  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
    { text: `You are a clinical image analyst. Analyze these medical images for an ASHA worker. Patient context: ${patientContext}. Describe what you see clinically in 2-3 sentences.` }
  ];

  // Fetch images as base64
  for (const url of imageUrls.slice(0, 3)) {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob);
      });
      parts.push({ inlineData: { mimeType: blob.type, data: base64 } });
    } catch { /* skip failed images */ }
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts }] }),
    }
  );

  if (!res.ok) return '';
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
}

// ── Main streaming chat call ──────────────────────────────────────────────
export async function sendChatMessage(
  messages: Array<{ role: string; content: string }>,
  imageUrls: string[] = [],
  onChunk: (text: string) => void
): Promise<{ fullText: string; analysis: AnalysisResult | null }> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY;

  // Pre-process images with Gemini if present
  let augmentedMessages = [...messages];
  if (imageUrls.length > 0) {
    const patientContext = messages.find(m => m.role === 'system')?.content ?? '';
    const imageAnalysis = await analyzeImagesWithGemini(imageUrls, patientContext);
    if (imageAnalysis) {
      augmentedMessages = [
        ...messages.slice(0, -1),
        {
          role: 'user',
          content: `[Image Analysis by Gemini Vision]: ${imageAnalysis}\n\n${messages[messages.length - 1]?.content ?? ''}`
        }
      ];
    }
  }

  const res = await fetch(`${GROQ_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: augmentedMessages,
      max_tokens: 1500,
      temperature: 0.3,
      stream: true,
    }),
  });

  if (!res.ok) throw new Error(`Groq API error: ${res.status}`);

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split('\n').filter(l => l.startsWith('data: '));

    for (const line of lines) {
      const data = line.replace('data: ', '');
      if (data === '[DONE]') break;
      try {
        const json = JSON.parse(data);
        const token = json.choices?.[0]?.delta?.content ?? '';
        if (token) {
          fullText += token;
          onChunk(fullText);
        }
      } catch { /* skip malformed SSE */ }
    }
  }

  return {
    fullText,
    analysis: parseAnalysisBlock(fullText),
  };
}
