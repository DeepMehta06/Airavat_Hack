import { PatientInput, AgentOutput, RiskLevel } from "@shared/api";

/**
 * Diabetic Foot Ulcer Risk Agent
 * Assesses risk of diabetic foot complications and infection
 */
export class DiabeticFootAgent {
  readonly name = "Diabetic Foot";

  analyze(input: PatientInput): AgentOutput {
    const riskFactors: string[] = [];
    let confidenceScore = 0.65;

    const symptoms = input.symptoms.map((s) => s.toLowerCase());

    // Check for foot-related symptoms
    const footUlcer = symptoms.includes("foot ulcer") ||
      symptoms.includes("ulcer on foot");
    const footPain = symptoms.includes("foot pain") ||
      symptoms.includes("foot soreness");
    const footSwelling = symptoms.includes("foot swelling") ||
      symptoms.includes("swollen foot");
    const footInfection = symptoms.includes("foot infection") ||
      symptoms.includes("infected wound");
    const neuropathy = symptoms.includes("numbness in feet") ||
      symptoms.includes("peripheral neuropathy");
    const poorHealing = symptoms.includes("poor wound healing") ||
      symptoms.includes("non-healing wound");

    // Vital assessment
    const { temperature } = input.vitals;
    const hasFever = temperature && temperature > 37.5;

    // Risk factor assessment
    if (footUlcer) {
      riskFactors.push("Active foot ulcer present");
      confidenceScore += 0.25;
    }

    if (footInfection || (hasFever && footSwelling)) {
      riskFactors.push(
        "Signs of foot infection or cellulitis"
      );
      confidenceScore += 0.2;
    }

    if (neuropathy && footPain) {
      riskFactors.push("Neuropathic pain with sensory loss");
      confidenceScore += 0.15;
    }

    if (poorHealing || (footUlcer && footSwelling)) {
      riskFactors.push("Impaired healing capacity");
      confidenceScore += 0.15;
    }

    if (neuropathy && !footPain) {
      riskFactors.push("Loss of protective sensation (high amputation risk)");
      confidenceScore += 0.15;
    }

    // Determine risk level
    let riskLevel: RiskLevel = "Low";
    if (
      footInfection &&
      (footUlcer || hasFever) ||
      (footUlcer && hasFever && footSwelling)
    ) {
      riskLevel = "High";
    } else if (
      footUlcer ||
      (neuropathy && footPain) ||
      (footSwelling && footPain)
    ) {
      riskLevel = "Medium";
    } else if (neuropathy || footPain) {
      riskLevel = "Medium";
    }

    const recommendations: string[] = [];
    if (riskLevel === "High") {
      recommendations.push("URGENT: Hospital referral for possible admission");
      recommendations.push(
        "Wound culture and sensitivity testing"
      );
      recommendations.push(
        "Broad-spectrum antibiotics if infection confirmed"
      );
      recommendations.push(
        "Urgent vascular assessment if ischemia suspected"
      );
      recommendations.push("Consider urgent surgical debridement");
      recommendations.push(
        "Strict bed rest and elevation of affected limb"
      );
    } else if (riskLevel === "Medium") {
      recommendations.push(
        "Regular foot care and wound management protocol"
      );
      recommendations.push(
        "Weekly wound assessment and dressing changes"
      );
      recommendations.push(
        "Referral to podiatry or foot clinic"
      );
      recommendations.push("Footwear evaluation and orthotics if needed");
      recommendations.push("Glucose control optimization");
      recommendations.push(
        "Pain management and neuropathy treatment"
      );
    } else {
      recommendations.push("Routine diabetes foot screening");
      recommendations.push(
        "Education on daily foot care and inspection"
      );
      recommendations.push(
        "Appropriate footwear counseling"
      );
      recommendations.push(
        "Annual comprehensive foot examination"
      );
    }

    return {
      agentName: this.name as "Diabetic Foot",
      riskLevel,
      confidence: Math.min(confidenceScore, 0.95),
      explanation: this.buildExplanation(riskLevel, riskFactors),
      recommendations,
      urgency: riskLevel === "High" ? "emergency" : riskLevel === "Medium" ? "urgent" : "routine",
      missingData: [],
      affectedAreas: ["Endocrinology", "Vascular Surgery", "Podiatry"],
    };
  }

  private buildExplanation(riskLevel: RiskLevel, factors: string[]): string {
    const baseFactor = `Diabetic foot complication assessment indicates ${riskLevel.toLowerCase()} risk.`;

    if (factors.length === 0) {
      return (
        baseFactor +
        " No major foot complications detected. Continue preventive care."
      );
    }

    return (
      baseFactor +
      ` Key concerns: ${factors.join(", ")}. Systematic foot care essential.`
    );
  }
}
