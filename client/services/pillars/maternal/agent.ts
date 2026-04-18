/**
 * Pillar 1: Maternal Hemorrhage Agent
 * Real-time postpartum hemorrhage risk detection
 */

import { aiProviderManager } from "../../ai/aiProviderManager";
import {
  MaternalHemorrhageInput,
  MaternalHemorrhageOutput,
} from "@shared/api";

export class MaternalHemorrhageAgent {
  /**
   * Analyze patient for maternal hemorrhage risk
   */
  async analyze(input: MaternalHemorrhageInput): Promise<MaternalHemorrhageOutput> {
    try {
      // Use hybrid ONNX + Featherless
      const result = await aiProviderManager.analyzeMaternalHemorrhage(input);
      return result;
    } catch (error) {
      console.error("Maternal hemorrhage analysis failed:", error);
      throw new Error("Unable to analyze maternal hemorrhage risk");
    }
  }

  /**
   * Format output for CHW display
   */
  formatForCHW(output: MaternalHemorrhageOutput, language: string = "en"): {
    riskBadge: string;
    mainMessage: string;
    actionItems: string[];
  } {
    const riskColors = {
      Low: "green",
      Medium: "yellow",
      High: "red",
    };

    const mainMessages = {
      Low: "Patient is stable. Continue monitoring.",
      Medium: "Patient needs close observation.",
      High: "EMERGENCY! Get help immediately!",
    };

    return {
      riskBadge: output.riskLevel,
      mainMessage: mainMessages[output.riskLevel],
      actionItems: output.recommendations,
    };
  }
}

export const maternalHemorrhageAgent = new MaternalHemorrhageAgent();
