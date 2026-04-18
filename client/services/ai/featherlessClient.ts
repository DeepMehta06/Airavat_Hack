/**
 * Featherless.ai Client
 * Primary LLM provider for reasoning-heavy tasks
 * Called when internet is available for enhanced accuracy
 */

import {
  MaternalHemorrhageInput,
  MaternalHemorrhageOutput,
  TBAdherenceInput,
  TBAdherenceOutput,
  PesticideExposureInput,
  PesticideExposureOutput,
  Language,
} from "@shared/api";

const API_KEY = import.meta.env.VITE_FEATHERLESS_API_KEY;
const API_URL =
  import.meta.env.VITE_FEATHERLESS_API_URL ||
  "https://api.featherless.ai/v1";
const MODEL = "meta-llama/Llama-2-70b-chat-hf"; // Default model

interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

export class FeatherlessClient {
  private apiKey: string;
  private apiUrl: string;
  private model: string;

  constructor(
    apiKey: string = API_KEY,
    apiUrl: string = API_URL,
    model: string = MODEL
  ) {
    this.apiKey = apiKey;
    this.apiUrl = apiUrl;
    this.model = model;
  }

  /**
   * Make API call to Featherless
   */
  private async callAPI(
    messages: Message[],
    temperature: number = 0.7
  ): Promise<string> {
    try {
      const response = await fetch(`${this.apiUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature,
          max_tokens: 2000,
          top_p: 0.95,
        }),
      });

      if (!response.ok) {
        throw new Error(
          `Featherless API error: ${response.status} ${response.statusText}`
        );
      }

      const data = await response.json();
      return data.choices[0]?.message?.content || "";
    } catch (error) {
      console.error("Featherless API call failed:", error);
      throw error;
    }
  }

  /**
   * Triage Maternal Hemorrhage with enhanced reasoning
   */
  async triageMaternalHemorrhage(
    input: MaternalHemorrhageInput &
      { localRiskScore?: number; language?: Language },
    fallbackScore?: number
  ): Promise<MaternalHemorrhageOutput> {
    const language = input.language || "en";
    const prompt = this.buildMaternalPrompt(input);

    try {
      const response = await this.callAPI([
        {
          role: "system",
          content: `You are an expert maternal health advisor. Analyze the following case using WHO maternal hemorrhage guidelines. 
Respond with a JSON object containing: riskLevel (Low/Medium/High), explanation (plain language in ${language}), recommendations (array of strings), confidence (0-100), missingData (array of strings).`,
        },
        {
          role: "user",
          content: prompt,
        },
      ]);

      const result = this.parseResponse(response);
      return {
        agentName: "Maternal Hemorrhage",
        riskLevel: result.riskLevel || "Medium",
        confidence: result.confidence || 75,
        explanation: result.explanation || "Unable to determine risk level",
        recommendations: result.recommendations || [
          "Monitor patient closely",
          "Ensure IV access",
        ],
        urgency: result.riskLevel === "High" ? "emergency" : "urgent",
        missingData: result.missingData || [],
        llmEnhanced: true,
      };
    } catch (error) {
      console.warn("Featherless maternal triage failed, using local score:", error);
      // Fall back to local ONNX score
      return {
        agentName: "Maternal Hemorrhage",
        riskLevel:
          fallbackScore && fallbackScore > 0.7
            ? "High"
            : fallbackScore && fallbackScore > 0.4
              ? "Medium"
              : "Low",
        confidence: fallbackScore ? Math.round(fallbackScore * 100) : 60,
        explanation: "Local analysis (offline)",
        recommendations: ["Seek immediate medical attention"],
        urgency: "urgent",
        missingData: [],
        llmEnhanced: false,
      };
    }
  }

  /**
   * Analyze TB Adherence with reasoning
   */
  async analyzeTBAdherence(
    input: TBAdherenceInput & { language?: Language },
    fallbackScore?: number
  ): Promise<TBAdherenceOutput> {
    const language = input.language || "en";
    const prompt = this.buildTBPrompt(input);

    try {
      const response = await this.callAPI([
        {
          role: "system",
          content: `You are a TB treatment specialist. Analyze adherence and relapse risk.
Respond with JSON: riskLevel, explanation (${language}), recommendations, adherenceScore (0-100), relapseRiskScore (0-1), confidence (0-100), missingData.`,
        },
        {
          role: "user",
          content: prompt,
        },
      ]);

      const result = this.parseResponse(response);
      return {
        agentName: "TB Adherence",
        riskLevel: result.riskLevel || "Medium",
        confidence: result.confidence || 70,
        explanation: result.explanation || "Unable to assess adherence",
        recommendations: result.recommendations || [
          "Schedule follow-up call",
        ],
        adherenceScore: result.adherenceScore ||
          input.adherencePercent || 0,
        relapseRiskScore: result.relapseRiskScore || fallbackScore || 0.5,
        urgency: result.riskLevel === "High" ? "urgent" : "routine",
        missingData: result.missingData || [],
      };
    } catch (error) {
      console.warn("Featherless TB analysis failed, using local score:", error);
      return {
        agentName: "TB Adherence",
        riskLevel:
          fallbackScore && fallbackScore > 0.6
            ? "High"
            : fallbackScore && fallbackScore > 0.35
              ? "Medium"
              : "Low",
        confidence: 50,
        explanation: "Local analysis (offline)",
        recommendations: ["Contact patient for adherence support"],
        adherenceScore: input.adherencePercent || 0,
        relapseRiskScore: fallbackScore || 0.5,
        urgency: "routine",
        missingData: [],
      };
    }
  }

  /**
   * Analyze Pesticide Exposure
   */
  async analyzePesticideExposure(
    input: PesticideExposureInput & { language?: Language },
    fallbackScore?: number
  ): Promise<PesticideExposureOutput> {
    const language = input.language || "en";
    const prompt = this.buildPesticidePrompt(input);

    try {
      const response = await this.callAPI([
        {
          role: "system",
          content: `You are a poison control specialist familiar with agricultural pesticides.
Analyze symptoms and context for poisoning risk. Respond with JSON: riskLevel, explanation (${language}), recommendations, poisoningProbability (0-1), suspectedPesticideClass, confidence, missingData.`,
        },
        {
          role: "user",
          content: prompt,
        },
      ]);

      const result = this.parseResponse(response);
      return {
        agentName: "Pesticide Exposure",
        riskLevel: result.riskLevel || "Medium",
        confidence: result.confidence || 65,
        explanation: result.explanation || "Unable to assess poisoning risk",
        recommendations: result.recommendations || [
          "Seek medical attention",
        ],
        poisoningProbability: result.poisoningProbability || fallbackScore || 0.5,
        suspectedPesticideClass: result.suspectedPesticideClass,
        urgency: result.riskLevel === "High" ? "emergency" : "urgent",
        missingData: result.missingData || [],
      };
    } catch (error) {
      console.warn("Featherless pesticide analysis failed, using local score:", error);
      return {
        agentName: "Pesticide Exposure",
        riskLevel:
          fallbackScore && fallbackScore > 0.65
            ? "High"
            : fallbackScore && fallbackScore > 0.35
              ? "Medium"
              : "Low",
        confidence: 50,
        explanation: "Local analysis (offline)",
        recommendations: ["Bring to hospital immediately"],
        poisoningProbability: fallbackScore || 0.5,
        urgency: "emergency",
        missingData: [],
      };
    }
  }

  /**
   * Build prompt for maternal hemorrhage
   */
  private buildMaternalPrompt(input: MaternalHemorrhageInput): string {
    return `
Patient Details:
- Age: ${input.age || "Unknown"}
- Parity: ${input.parity || "Unknown"}
- Gravida: ${input.gravida || "Unknown"}
- Symptoms: ${input.symptoms.join(", ")}
- Bleeding Level: ${input.bleedingLevel}
- Blood Pressure: ${input.bloodPressure || "Not recorded"}
- Heart Rate: ${input.heartRate || "Not recorded"} bpm
- Temperature: ${input.temperature || "Not recorded"} °C
- Hemoglobin: ${input.hemoglobin || "Not recorded"} g/dL
- SpO2: ${input.spo2 || "Not recorded"}%
- Pregnancy Week: ${input.pregnancyWeek || "Unknown"}
- Prior PPH: ${input.priorPPH ? "Yes" : "No / Unknown"}
- Prior Caesarean: ${input.priorCaesarean ? "Yes" : "No / Unknown"}
- Multiple Gestation: ${input.multipleGestation ? "Yes" : "No / Unknown"}
- Uterine Tone: ${typeof input.uterineTone === "number" ? input.uterineTone : "Unknown"}
- Comorbidities: ${input.comorbidities?.join(", ") || "None reported"}

Please assess postpartum hemorrhage risk and provide recommendations.`;
  }

  /**
   * Build prompt for TB adherence
   */
  private buildTBPrompt(input: TBAdherenceInput): string {
    return `
TB Patient Details:
- Adherence: ${input.adherencePercent}%
- Days Missed: ${input.daysMissed}
- Symptoms: ${input.symptoms.join(", ")}
- Treatment Duration: ${input.treatmentDurationWeeks} weeks
- Recent Weight: ${input.weight || "Not recorded"} kg
- Weight Measurement Date: ${input.lastWeightDate || "Unknown"}
- Notes: ${input.notes || "None"}

Please assess TB relapse risk and adherence barriers.`;
  }

  /**
   * Build prompt for pesticide exposure
   */
  private buildPesticidePrompt(input: PesticideExposureInput): string {
    return `
Pesticide Exposure Details:
- Symptoms: ${input.symptoms.join(", ")}
- Occupation: ${input.occupationType}
- Crop Type: ${input.cropType || "Unknown"}
- Season: ${input.season}
- Pesticides Used: ${input.pesticidesUsed?.join(", ") || "Unknown"}
- Time of Exposure: ${input.timeOfExposure || "Recent"}
- Exposure Route: ${input.exposureRoute || "Unknown"}
- Additional Notes: ${input.notes || "None"}

Please assess poisoning probability and identify likely pesticide class.`;
  }

  /**
   * Parse JSON response from LLM
   */
  private parseResponse(response: string): Record<string, any> {
    try {
      // Try to extract JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return {};
    } catch {
      console.warn("Failed to parse Featherless response:", response);
      return {};
    }
  }
}

// Singleton instance
export const featherlessClient = new FeatherlessClient();
