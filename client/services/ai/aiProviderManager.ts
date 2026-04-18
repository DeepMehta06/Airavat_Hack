/**
 * AI Provider Manager
 * Routes queries to appropriate provider (ONNX local vs Featherless remote)
 * Implements fallback logic: use local if offline, enhance with Featherless if online
 */

import { onnxManager } from "./onnxManager";
import { featherlessClient } from "./featherlessClient";
import {
  MaternalHemorrhageInput,
  MaternalHemorrhageOutput,
  TBAdherenceInput,
  TBAdherenceOutput,
  PesticideExposureInput,
  PesticideExposureOutput,
} from "@shared/api";

export class AIProviderManager {
  private isOnline: boolean = navigator.onLine;

  constructor() {
    // Listen for online/offline events
    window.addEventListener("online", () => {
      this.isOnline = true;
      console.log("AI Provider: Online mode");
    });
    window.addEventListener("offline", () => {
      this.isOnline = false;
      console.log("AI Provider: Offline mode");
    });
  }

  /**
   * Analyze Maternal Hemorrhage with hybrid logic
   * 1. Always run ONNX locally (for baseline score)
   * 2. If online, call Featherless for reasoning (better accuracy)
   * 3. Return merged result
   */
  async analyzeMaternalHemorrhage(
    input: MaternalHemorrhageInput
  ): Promise<MaternalHemorrhageOutput> {
    // Step 1: Get local ONNX score (always available)
    const localResult = await onnxManager.inferMaternalHemorrhage({
      symptoms: input.symptoms,
      bleedingLevel: input.bleedingLevel,
      bloodPressure: input.bloodPressure,
      heartRate: input.heartRate,
      temperature: input.temperature,
      age: input.age,
      parity: input.parity,
      gravida: input.gravida,
      hemoglobin: input.hemoglobin,
      spo2: input.spo2,
      multipleGestation: input.multipleGestation,
      priorPPH: input.priorPPH,
      priorCaesarean: input.priorCaesarean,
      uterineTone: input.uterineTone,
      comorbidities: input.comorbidities,
    });

    // Step 2: If online, enhance with Featherless reasoning
    if (this.isOnline) {
      try {
        const llmResult =
          await featherlessClient.triageMaternalHemorrhage(input, localResult.riskScore);
        
        // Merge results: prefer LLM if confidence is high
        if (llmResult.llmEnhanced && llmResult.confidence > 75) {
          return {
            ...llmResult,
            localScore: localResult.riskScore,
          };
        }
      } catch (error) {
        console.warn("Featherless call failed, using local results:", error);
      }
    }

    // Fallback: return local result
    return {
      agentName: "Maternal Hemorrhage",
      riskLevel: localResult.riskLevel,
      confidence: localResult.confidence,
      explanation: this.isOnline
        ? "Local analysis (Featherless unavailable)"
        : "Local analysis (offline)",
      recommendations: this.getMaternalRecommendations(localResult.riskLevel),
      urgency:
        localResult.riskLevel === "High" ? "emergency" : "urgent",
      missingData: ["clinical examination"],
      localScore: localResult.riskScore,
      llmEnhanced: false,
    };
  }

  /**
   * Analyze TB Adherence with hybrid logic
   */
  async analyzeTBAdherence(
    input: TBAdherenceInput
  ): Promise<TBAdherenceOutput> {
    // Step 1: Get local ONNX score
    const localResult = await onnxManager.inferTBAdherence({
      adherencePercent: input.adherencePercent,
      daysMissed: input.daysMissed,
      symptoms: input.symptoms,
      treatmentWeeks: input.treatmentDurationWeeks,
    });

    // Step 2: If online, enhance with Featherless
    if (this.isOnline) {
      try {
        const llmResult = await featherlessClient.analyzeTBAdherence(
          input,
          localResult.relapseRiskScore
        );

        if (llmResult.confidence > 70) {
          return {
            ...llmResult,
            adherenceScore: input.adherencePercent,
          };
        }
      } catch (error) {
        console.warn("Featherless TB analysis failed:", error);
      }
    }

    // Fallback: return local result
    return {
      agentName: "TB Adherence",
      riskLevel: localResult.riskLevel,
      confidence: localResult.confidence,
      explanation: this.isOnline
        ? "Local analysis (Featherless unavailable)"
        : "Local analysis (offline)",
      recommendations: this.getTBRecommendations(
        localResult.riskLevel,
        input.adherencePercent
      ),
      adherenceScore: input.adherencePercent,
      relapseRiskScore: localResult.relapseRiskScore,
      urgency: localResult.riskLevel === "High" ? "urgent" : "routine",
      missingData: ["recent weight", "sputum smear"],
    };
  }

  /**
   * Analyze Pesticide Exposure with hybrid logic
   */
  async analyzePesticideExposure(
    input: PesticideExposureInput
  ): Promise<PesticideExposureOutput> {
    // Step 1: Get local ONNX score
    const localResult = await onnxManager.inferPesticideExposure({
      symptoms: input.symptoms,
      occupationType: input.occupationType,
      season: input.season,
      pesticidesUsed: input.pesticidesUsed,
    });

    // Step 2: If online, enhance with Featherless
    if (this.isOnline) {
      try {
        const llmResult = await featherlessClient.analyzePesticideExposure(
          input,
          localResult.poisoningProbability
        );

        if (llmResult.confidence > 65) {
          return llmResult;
        }
      } catch (error) {
        console.warn("Featherless pesticide analysis failed:", error);
      }
    }

    // Fallback: return local result
    return {
      agentName: "Pesticide Exposure",
      riskLevel: localResult.riskLevel,
      confidence: localResult.confidence,
      explanation: this.isOnline
        ? "Local analysis (Featherless unavailable)"
        : "Local analysis (offline)",
      recommendations: this.getPesticideRecommendations(
        localResult.riskLevel,
        localResult.pesticideClass
      ),
      poisoningProbability: localResult.poisoningProbability,
      suspectedPesticideClass: localResult.pesticideClass,
      urgency:
        localResult.riskLevel === "High" ? "emergency" : "urgent",
      missingData: ["blood cholinesterase", "exposure duration"],
    };
  }

  /**
   * Get maternal recommendations based on risk level
   */
  private getMaternalRecommendations(riskLevel: string): string[] {
    if (riskLevel === "High") {
      return [
        "EMERGENCY: Call ambulance/hospital immediately",
        "Establish IV access (two large bore if possible)",
        "Keep patient lying flat, elevate legs",
        "Monitor vital signs every 5 minutes",
        "Count sanitary pads/cloth usage",
        "Give ORS if conscious",
      ];
    } else if (riskLevel === "Medium") {
      return [
        "Close monitoring required",
        "Check for signs of shock every 15 minutes",
        "Ensure IV access available",
        "Contact clinic for guidance",
        "Be ready for emergency referral",
      ];
    } else {
      return [
        "Continue routine observation",
        "Advise patient on danger signs",
        "Plan follow-up visit",
        "Educate on postpartum care",
      ];
    }
  }

  /**
   * Get TB recommendations based on risk level
   */
  private getTBRecommendations(riskLevel: string, adherence: number): string[] {
    if (riskLevel === "High") {
      return [
        "Contact patient within 24 hours",
        "Address adherence barriers",
        "Consider directly observed therapy (DOT)",
        "Refer to TB clinic for assessment",
        "Screen for comorbidities",
      ];
    } else if (riskLevel === "Medium") {
      return [
        "Schedule reminder call",
        "Review medication instructions",
        "Identify side effects",
        "Provide psychosocial support",
      ];
    } else {
      return [
        "Continue regular adherence tracking",
        "Maintain monthly follow-up",
        "Plan outcome assessment",
      ];
    }
  }

  /**
   * Get pesticide recommendations
   */
  private getPesticideRecommendations(
    riskLevel: string,
    pesticideClass?: string
  ): string[] {
    if (riskLevel === "High") {
      const baseRecs = [
        "EMERGENCY: Transport to hospital immediately",
        "Bring pesticide container to hospital",
        "Decontaminate patient (remove clothes, wash skin)",
        "If organophosphate: may need atropine/pralidoxime",
        "Monitor airway and breathing",
      ];
      return baseRecs;
    } else if (riskLevel === "Medium") {
      return [
        "Seek medical attention today",
        "Bring pesticide container",
        "Supportive care at clinic",
        "Monitor for symptom progression",
        "Decontamination procedures",
      ];
    } else {
      return [
        "Monitor symptoms closely",
        "Seek care if symptoms worsen",
        "Remove from exposure source",
        "Supportive care (fluids, rest)",
      ];
    }
  }
}

// Singleton instance
export const aiProviderManager = new AIProviderManager();
