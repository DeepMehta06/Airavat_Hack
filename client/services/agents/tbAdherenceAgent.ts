import { PatientInput, AgentOutput, RiskLevel } from "@shared/api";

/**
 * TB Treatment Adherence Risk Agent
 * Assesses risk of non-adherence to TB medications
 */
export class TBAdherenceAgent {
  readonly name = "TB Adherence";

  analyze(input: PatientInput): AgentOutput {
    const riskFactors: string[] = [];
    let confidenceScore = 0.6;

    // Check symptoms that might indicate poor adherence or disease progression
    const symptoms = input.symptoms.map((s) => s.toLowerCase());

    const persistentCough = symptoms.includes("persistent cough");
    const bloodySputum = symptoms.includes("bloody sputum") ||
      symptoms.includes("hemoptysis");
    const nightSweats = symptoms.includes("night sweats");
    const weightLoss = symptoms.includes("weight loss");
    const fever = symptoms.includes("fever") || input.vitals.temperature ? input.vitals.temperature > 37.5 : false;

    if (persistentCough) {
      riskFactors.push("Persistent cough despite treatment");
      confidenceScore += 0.15;
    }

    if (bloodySputum) {
      riskFactors.push("Hemoptysis (advanced disease indicator)");
      confidenceScore += 0.2;
    }

    if (fever && nightSweats) {
      riskFactors.push("Systemic symptoms (fever + night sweats)");
      confidenceScore += 0.15;
    }

    if (weightLoss) {
      riskFactors.push("Unintentional weight loss");
      confidenceScore += 0.1;
    }

    // Assess adherence risk based on clinical presentation
    let riskLevel: RiskLevel = "Low";
    if (riskFactors.length >= 3 || bloodySputum) {
      riskLevel = "High";
    } else if (riskFactors.length === 2) {
      riskLevel = "Medium";
    } else if (riskFactors.length === 1 && persistentCough) {
      riskLevel = "Medium";
    }

    const recommendations: string[] = [];
    if (riskLevel === "High") {
      recommendations.push(
        "Conduct medication adherence counseling urgently"
      );
      recommendations.push(
        "Consider directly observed therapy (DOT) if not already in place"
      );
      recommendations.push(
        "Drug susceptibility testing recommended for treatment failure"
      );
      recommendations.push("Referral to TB specialist");
    } else if (riskLevel === "Medium") {
      recommendations.push("Reinforce adherence counseling at next visit");
      recommendations.push(
        "Increase monitoring frequency (weekly check-ins)"
      );
      recommendations.push("Address any barriers to adherence");
      recommendations.push("Verify medication supply availability");
    } else {
      recommendations.push("Continue current TB treatment regimen");
      recommendations.push("Standard monitoring (monthly assessments)");
      recommendations.push("Reinforce importance of treatment completion");
    }

    const adherenceScore = riskLevel === "Low" ? 0.9 : riskLevel === "Medium" ? 0.7 : 0.4;
    const relapseRiskScore = riskLevel === "High" ? 0.8 : riskLevel === "Medium" ? 0.5 : 0.2;

    return {
      agentName: this.name as "TB Adherence",
      riskLevel,
      confidence: Math.min(confidenceScore, 0.95),
      explanation: this.buildExplanation(riskLevel, riskFactors),
      recommendations,
      adherenceScore,
      relapseRiskScore,
      urgency: riskLevel === "High" ? "emergency" : riskLevel === "Medium" ? "urgent" : "routine",
      missingData: [],
      affectedAreas: ["Pulmonology", "Infectious Disease"],
    };
  }

  private buildExplanation(riskLevel: RiskLevel, factors: string[]): string {
    const baseFactor = `TB treatment adherence assessment indicates ${riskLevel.toLowerCase()} risk of non-compliance or treatment failure.`;

    if (factors.length === 0) {
      return (
        baseFactor +
        " Clinical presentation consistent with adequate treatment response."
      );
    }

    return baseFactor + ` Risk indicators: ${factors.join(", ")}`;
  }
}
