import { PatientInput, AgentOutput, RiskLevel } from "@shared/api";

/**
 * Maternal Hemorrhage Risk Assessment Agent
 * Analyzes postpartum hemorrhage risk based on symptoms and vitals
 */
export class MaternalHemorrhageAgent {
  readonly name = "Maternal Hemorrhage";

  analyze(input: PatientInput): AgentOutput {
    const riskFactors: string[] = [];
    let confidenceScore = 0.7;

    // Check symptoms
    const heavyBleeding =
      input.symptoms.includes("heavy bleeding") ||
      input.symptoms.includes("excessive vaginal discharge");
    const weakness = input.symptoms.includes("weakness") ||
      input.symptoms.includes("dizziness");
    const paleness = input.symptoms.includes("pale skin") ||
      input.symptoms.includes("pallor");

    if (heavyBleeding) {
      riskFactors.push("Heavy or excessive bleeding reported");
      confidenceScore += 0.2;
    }

    // Check vitals
    const { bloodPressure, heartRate } = input.vitals;
    if (heartRate && heartRate > 100) {
      riskFactors.push(`Elevated heart rate (${heartRate} bpm)`);
      confidenceScore += 0.1;
    }

    if (
      weakness &&
      (heartRate && heartRate > 90) &&
      (bloodPressure && systolicBP(bloodPressure) < 100)
    ) {
      riskFactors.push("Signs of hypovolemic shock (weakness + tachycardia)");
      confidenceScore += 0.15;
    }

    // Determine risk level
    let riskLevel: RiskLevel = "Low";
    if (heavyBleeding && riskFactors.length >= 2) {
      riskLevel = "High";
    } else if (heavyBleeding && riskFactors.length === 1) {
      riskLevel = "Medium";
    } else if (weakness && heartRate && heartRate > 100) {
      riskLevel = "Medium";
    }

    const recommendations: string[] = [];
    if (riskLevel === "High") {
      recommendations.push(
        "Immediate referral to hospital for possible transfusion"
      );
      recommendations.push("Monitor vitals every 15 minutes");
      recommendations.push("Prepare for emergency transport");
    } else if (riskLevel === "Medium") {
      recommendations.push("Close monitoring required");
      recommendations.push(
        "Administer oxytocin if available and indicated"
      );
      recommendations.push("Prepare for possible referral");
    } else {
      recommendations.push("Continue standard postpartum monitoring");
      recommendations.push("Educate on warning signs");
    }

    return {
      agentName: this.name as "Maternal Hemorrhage",
      riskLevel,
      confidence: Math.min(confidenceScore, 0.95),
      explanation: this.buildExplanation(riskLevel, riskFactors),
      recommendations,
      urgency: riskLevel === "High" ? "emergency" : riskLevel === "Medium" ? "urgent" : "routine",
      missingData: [],
      affectedAreas: ["Obstetrics", "Emergency Medicine"],
    };
  }

  private buildExplanation(riskLevel: RiskLevel, factors: string[]): string {
    const baseFactor = `Maternal hemorrhage assessment indicates ${riskLevel.toLowerCase()} risk.`;

    if (factors.length === 0) {
      return (
        baseFactor +
        " No major hemorrhage warning signs detected in current presentation."
      );
    }

    return baseFactor + ` Contributing factors: ${factors.join(", ")}`;
  }
}

function systolicBP(bp: string): number {
  const parts = bp.split("/");
  return parseInt(parts[0], 10);
}
