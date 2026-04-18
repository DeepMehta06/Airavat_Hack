import { PatientInput, AgentOutput, RiskLevel } from "@shared/api";

/**
 * Surgical Site Infection Risk Agent
 * Assesses post-operative infection risk and complications
 */
export class SurgicalInfectionAgent {
  readonly name = "Surgical Infection";

  analyze(input: PatientInput): AgentOutput {
    const riskFactors: string[] = [];
    let confidenceScore = 0.6;

    const symptoms = input.symptoms.map((s) => s.toLowerCase());

    // Infection indicators
    const woundDischarge = symptoms.includes("wound discharge") ||
      symptoms.includes("purulent drainage") ||
      symptoms.includes("pus");
    const woundRedness = symptoms.includes("redness around wound") ||
      symptoms.includes("erythema");
    const woundSwelling = symptoms.includes("wound swelling") ||
      symptoms.includes("incision swelling");
    const woundWarmth = symptoms.includes("warmth around wound") ||
      symptoms.includes("hot wound site");
    const woundPain = symptoms.includes("wound pain") ||
      symptoms.includes("incision pain");

    // Systemic signs
    const fever = symptoms.includes("fever") || input.vitals.temperature
      ? input.vitals.temperature > 38
      : false;
    const chills = symptoms.includes("chills") ||
      symptoms.includes("rigors");
    const malaise = symptoms.includes("malaise") ||
      symptoms.includes("general weakness");

    // Delayed healing
    const delayedHealing = symptoms.includes("delayed healing") ||
      symptoms.includes("poor wound healing");

    // Assessment
    if (woundDischarge) {
      riskFactors.push("Purulent wound drainage present");
      confidenceScore += 0.2;
    }

    if (fever) {
      riskFactors.push(`Fever (${input.vitals.temperature}°C)`);
      confidenceScore += 0.15;
    }

    if ((woundRedness || woundWarmth) && woundSwelling) {
      riskFactors.push("Classical signs of infection (erythema, warmth, edema)");
      confidenceScore += 0.2;
    }

    if (fever && chills) {
      riskFactors.push("Systemic infection signs (fever + chills)");
      confidenceScore += 0.2;
    }

    if (woundPain && woundSwelling && !delayedHealing) {
      riskFactors.push("Acute post-operative inflammation");
      confidenceScore += 0.1;
    }

    if (delayedHealing) {
      riskFactors.push("Impaired wound healing");
      confidenceScore += 0.12;
    }

    // Determine risk level
    let riskLevel: RiskLevel = "Low";
    if (woundDischarge && (fever || chills)) {
      riskLevel = "High";
    } else if (
      (woundRedness && woundWarmth && fever) ||
      (woundDischarge && (woundSwelling || woundRedness))
    ) {
      riskLevel = "High";
    } else if (
      riskFactors.length >= 2 ||
      (fever && (woundRedness || woundSwelling))
    ) {
      riskLevel = "Medium";
    } else if (riskFactors.length === 1 && fever) {
      riskLevel = "Medium";
    }

    const recommendations: string[] = [];
    if (riskLevel === "High") {
      recommendations.push(
        "URGENT: Hospital admission for IV antibiotics and wound care"
      );
      recommendations.push(
        "Wound culture and sensit ivity testing immediately"
      );
      recommendations.push("Broad-spectrum IV antibiotics");
      recommendations.push(
        "Surgical consultation for possible debridement/reopening"
      );
      recommendations.push(
        "Close monitoring for sepsis (every 2-4 hours)"
      );
      recommendations.push(
        "Consider imaging (ultrasound/CT) if abscess suspected"
      );
    } else if (riskLevel === "Medium") {
      recommendations.push("Medical evaluation within 24 hours");
      recommendations.push(
        "Wound culture if discharge present"
      );
      recommendations.push("Oral or IV antibiotics based on culture");
      recommendations.push(
        "Daily wound assessment and sterile dressing changes"
      );
      recommendations.push(
        "Advise on keeping wound clean and dry"
      );
      recommendations.push("Pain management");
      recommendations.push(
        "Return precautions: increased discharge, worsening redness, fever"
      );
    } else {
      recommendations.push("Continue normal post-operative wound care");
      recommendations.push(
        "Keep wound clean and follow dressing protocol"
      );
      recommendations.push(
        "Standard pain management as needed"
      );
      recommendations.push(
        "Follow-up with surgeon at scheduled intervals"
      );
      recommendations.push(
        "Contact clinic if fever, discharge, or increased pain develops"
      );
    }

    return {
      agentName: this.name as "Surgical Infection",
      riskLevel,
      confidence: Math.min(confidenceScore, 0.95),
      explanation: this.buildExplanation(riskLevel, riskFactors),
      recommendations,
      urgency: riskLevel === "High" ? "emergency" : riskLevel === "Medium" ? "urgent" : "routine",
      missingData: [],
      affectedAreas: ["General Surgery", "Infectious Disease"],
    };
  }

  private buildExplanation(riskLevel: RiskLevel, factors: string[]): string {
    const baseFactor = `Surgical site infection assessment indicates ${riskLevel.toLowerCase()} risk.`;

    if (factors.length === 0) {
      return (
        baseFactor +
        " Wound appears to be healing normally. Continue standard post-operative care."
      );
    }

    return baseFactor + ` Infection indicators: ${factors.join(", ")}`;
  }
}
