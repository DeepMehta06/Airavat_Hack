/**
 * Pillar 2: TB Adherence Agent
 * Track medication adherence and detect relapse risk
 */

import { aiProviderManager } from "../../ai/aiProviderManager";
import { TBAdherenceInput, TBAdherenceOutput } from "@shared/api";

export class TBAdherenceAgent {
  /**
   * Analyze TB adherence and relapse risk
   */
  async analyze(input: TBAdherenceInput): Promise<TBAdherenceOutput> {
    try {
      const result = await aiProviderManager.analyzeTBAdherence(input);
      return result;
    } catch (error) {
      console.error("TB adherence analysis failed:", error);
      throw new Error("Unable to analyze TB adherence");
    }
  }

  /**
   * Format output for CHW display
   */
  formatForCHW(output: TBAdherenceOutput): {
    adherenceStatus: string;
    riskBadge: string;
    actionItems: string[];
  } {
    const adherenceStatus =
      output.adherenceScore > 80
        ? "Good adherence"
        : output.adherenceScore > 60
          ? "Fair adherence"
          : "Poor adherence";

    return {
      adherenceStatus,
      riskBadge: output.riskLevel,
      actionItems: output.recommendations,
    };
  }
}

export const tbAdherenceAgent = new TBAdherenceAgent();
