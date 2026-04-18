/**
 * Pillar 3: Pesticide Exposure Agent
 * Detect pesticide poisoning from symptoms and context
 */

import { aiProviderManager } from "../../ai/aiProviderManager";
import {
  PesticideExposureInput,
  PesticideExposureOutput,
} from "@shared/api";

export class PesticideExposureAgent {
  /**
   * Analyze pesticide exposure risk
   */
  async analyze(
    input: PesticideExposureInput
  ): Promise<PesticideExposureOutput> {
    try {
      const result = await aiProviderManager.analyzePesticideExposure(input);
      return result;
    } catch (error) {
      console.error("Pesticide exposure analysis failed:", error);
      throw new Error("Unable to analyze pesticide exposure");
    }
  }

  /**
   * Format output for CHW display
   */
  formatForCHW(output: PesticideExposureOutput): {
    poisoningType: string;
    riskBadge: string;
    actionItems: string[];
  } {
    const poisoningTypes = {
      Organophosphate: "Organophosphate (nerve agent)",
      Carbamate: "Carbamate (nerve agent)",
      Pyrethroid: "Pyrethroid (garden insecticide)",
    };

    return {
      poisoningType:
        poisoningTypes[output.suspectedPesticideClass as keyof typeof poisoningTypes] ||
        "Unknown pesticide class",
      riskBadge: output.riskLevel,
      actionItems: output.recommendations,
    };
  }
}

export const pesticideExposureAgent = new PesticideExposureAgent();
