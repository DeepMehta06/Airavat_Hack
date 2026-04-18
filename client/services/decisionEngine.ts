import {
  PatientInput,
  DecisionResult,
  AgentOutput,
  RiskLevel,
} from "@shared/api";
import { MaternalHemorrhageAgent } from "./agents/maternalHemorrhageAgent";
import { TBAdherenceAgent } from "./agents/tbAdherenceAgent";
import { PesticideExposureAgent } from "./agents/pesticidesExposureAgent";
import { DiabeticFootAgent } from "./agents/diabeticFootAgent";
import { SurgicalInfectionAgent } from "./agents/surgicalInfectionAgent";

/**
 * Decision Engine
 * Orchestrates all agents and combines their outputs
 */
export class DecisionEngine {
  private agents = [
    new MaternalHemorrhageAgent(),
    new TBAdherenceAgent(),
    new PesticideExposureAgent(),
    new DiabeticFootAgent(),
    new SurgicalInfectionAgent(),
  ];

  // Agent priority weights (higher = more important)
  private agentWeights: { [key: string]: number } = {
    "Maternal Hemorrhage": 1.3,
    "TB Treatment Adherence": 1.1,
    "Pesticide Exposure": 1.2,
    "Diabetic Foot": 1.0,
    "Surgical Infection": 1.2,
  };

  analyze(
    input: PatientInput,
    chwId: string
  ): DecisionResult {
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Run all agents
    const agentOutputs: AgentOutput[] = this.agents.map((agent) =>
      agent.analyze(input)
    );

    // Combine results
    const { finalRiskLevel, confidenceScore } =
      this.combineRiskLevels(agentOutputs);

    // Identify missing data
    const missingData = this.identifyMissingData(input);

    // Build combined explanation
    const combinedExplanation = this.buildCombinedExplanation(
      agentOutputs,
      finalRiskLevel,
      missingData
    );

    const recommendations = this.getTopRecommendationsFromOutputs(agentOutputs);
    const checklist = this.buildChecklist(agentOutputs);
    const riskSummary = agentOutputs.map((output) => ({
      sourceModel: output.agentName,
      riskLevel: output.riskLevel,
      confidence: Math.round(output.confidence <= 1 ? output.confidence * 100 : output.confidence),
      summary: output.explanation,
    }));
    const prioritizedConditions = [...riskSummary].sort((a, b) => {
      const riskOrder = { High: 0, Medium: 1, Low: 2 };
      const riskDelta = riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
      if (riskDelta !== 0) {
        return riskDelta;
      }
      return b.confidence - a.confidence;
    });
    const alerts = this.buildAlerts(agentOutputs);

    return {
      finalRiskLevel,
      confidenceScore,
      clinicalAgentOutputs: agentOutputs,
      referralOutput: {
        shouldRefer: finalRiskLevel !== "Low",
        referralType: finalRiskLevel === "High" ? "emergency_hospital" : finalRiskLevel === "Medium" ? "refer_clinic" : "monitor_home",
        referTo: finalRiskLevel === "High" ? "hospital" : finalRiskLevel === "Medium" ? "clinic" : "chw_monitor",
        instructions: finalRiskLevel === "High" ? "Escalate immediately." : "Monitor and follow up.",
        urgency: finalRiskLevel === "High" ? "emergency" : finalRiskLevel === "Medium" ? "urgent" : "routine",
      },
      combinedExplanation,
      missingData,
      prioritizedConditions,
      checklist,
      recommendations,
      riskSummary,
      alerts,
      sessionId,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Combine risk levels from multiple agents
   * Logic: If any agent = HIGH → final = HIGH
   * If conflict or multiple MEDIUM → final = HIGH (uncertain)
   */
  private combineRiskLevels(outputs: AgentOutput[]): {
    finalRiskLevel: RiskLevel;
    confidenceScore: number;
  } {
    const riskCounts = {
      High: 0,
      Medium: 0,
      Low: 0,
    };

    let totalConfidence = 0;

    outputs.forEach((output) => {
      riskCounts[output.riskLevel] += 1;
      totalConfidence += output.confidence;
    });

    const avgConfidence = totalConfidence / outputs.length;

    // Decision logic
    let finalRiskLevel: RiskLevel = "Low";

    if (riskCounts.High > 0) {
      finalRiskLevel = "High";
    } else if (riskCounts.Medium >= 2) {
      // Multiple medium risks = escalate to High (uncertain)
      finalRiskLevel = "High";
    } else if (riskCounts.Medium === 1) {
      finalRiskLevel = "Medium";
    }

    return {
      finalRiskLevel,
      confidenceScore: Math.round(avgConfidence * 100),
    };
  }

  /**
   * Identify missing data that would improve diagnosis
   */
  private identifyMissingData(input: PatientInput): string[] {
    const missing: string[] = [];

    // Check vitals
    if (!input.vitals.bloodPressure) {
      missing.push("Blood pressure not recorded");
    }
    if (!input.vitals.temperature) {
      missing.push("Temperature not recorded");
    }
    if (!input.vitals.heartRate) {
      missing.push("Heart rate not recorded");
    }

    // Check symptoms
    if (input.symptoms.length === 0) {
      missing.push("No symptoms documented");
    } else if (input.symptoms.length < 3) {
      missing.push("Limited symptom information");
    }

    // Check notes
    if (!input.notes || input.notes.trim().length < 10) {
      missing.push("Clinical notes are minimal");
    }

    return missing;
  }

  /**
   * Build a comprehensive explanation combining all agents
   */
  private buildCombinedExplanation(
    outputs: AgentOutput[],
    finalRiskLevel: RiskLevel,
    missingData: string[]
  ): string {
    let explanation = `Overall Risk Assessment: ${finalRiskLevel}\n\n`;

    explanation += "Agent Findings:\n";
    outputs.forEach((output) => {
      explanation += `• ${output.agentName}: ${output.riskLevel} risk (${output.confidence}% confidence)\n`;
    });

    if (outputs.some((o) => o.riskLevel === "High")) {
      explanation += "\n⚠️ ALERT: At least one critical risk identified.\n";
    }

    if (missingData.length > 0) {
      explanation += `\nMissing Information:\n`;
      missingData.forEach((data) => {
        explanation += `• ${data}\n`;
      });
      explanation += "\nMore complete information would improve diagnostic accuracy.";
    }

    return explanation;
  }

  /**
   * Get combined recommendations from all high/medium risk agents
   */
  getTopRecommendations(result: DecisionResult): string[] {
    const recommendations: string[] = [];
    const recommendationSet = new Set<string>();

    // Prioritize HIGH and MEDIUM agents
    result.clinicalAgentOutputs
      .filter((o) => o.riskLevel === "High" || o.riskLevel === "Medium")
      .sort((a, b) => {
        const riskOrder = { High: 0, Medium: 1, Low: 2 };
        return riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
      })
      .forEach((output) => {
        output.recommendations.slice(0, 2).forEach((rec) => {
          recommendationSet.add(rec);
        });
      });

    return Array.from(recommendationSet);
  }

  private getTopRecommendationsFromOutputs(outputs: AgentOutput[]): string[] {
    const recommendationSet = new Set<string>();

    outputs
      .filter((o) => o.riskLevel === "High" || o.riskLevel === "Medium")
      .forEach((output) => {
        output.recommendations.slice(0, 2).forEach((rec) => {
          recommendationSet.add(rec);
        });
      });

    if (recommendationSet.size === 0) {
      recommendationSet.add("Continue monitoring and reassess if symptoms change.");
    }

    return Array.from(recommendationSet);
  }

  private buildChecklist(outputs: AgentOutput[]) {
    const checklist = outputs
      .filter((o) => o.riskLevel !== "Low")
      .flatMap((output, outputIndex) =>
        output.recommendations.slice(0, 2).map((recommendation, recIndex) => ({
          id: `chk_${outputIndex + 1}_${recIndex + 1}`,
          title: recommendation,
          sourceModel: output.agentName,
          riskLevel: output.riskLevel,
          status: "pending" as const,
          notes: "",
        }))
      );

    if (checklist.length === 0) {
      return [
        {
          id: "chk_monitor",
          title: "Continue routine monitoring and document follow-up",
          sourceModel: "Safety Controller",
          riskLevel: "Low" as const,
          status: "pending" as const,
          notes: "",
        },
      ];
    }

    return checklist;
  }

  private buildAlerts(outputs: AgentOutput[]): string[] {
    const alerts: string[] = [];
    const highCount = outputs.filter((o) => o.riskLevel === "High").length;
    const mediumCount = outputs.filter((o) => o.riskLevel === "Medium").length;

    if (highCount > 0) {
      alerts.push("Critical risk detected. Escalate immediately.");
    }
    if (highCount === 0 && mediumCount >= 2) {
      alerts.push("Multiple medium risks detected. Consider escalation.");
    }
    return alerts;
  }
}
