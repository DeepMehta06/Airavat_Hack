import { PatientInput, AgentOutput, RiskLevel } from "@shared/api";

/**
 * Pesticide Exposure Risk Agent
 * Assesses acute and chronic pesticide poisoning risk
 */
export class PesticideExposureAgent {
  readonly name = "Pesticide Exposure";

  analyze(input: PatientInput): AgentOutput {
    const riskFactors: string[] = [];
    let confidenceScore = 0.65;

    const symptoms = input.symptoms.map((s) => s.toLowerCase());

    // Acute exposure symptoms
    const muscleWeakness = symptoms.includes("muscle weakness") ||
      symptoms.includes("paralysis");
    const tremors = symptoms.includes("tremors") ||
      symptoms.includes("shaking");
    const excessiveSalivation = symptoms.includes("excessive salivation") ||
      symptoms.includes("drooling");
    const respiratoryDistress = symptoms.includes("difficulty breathing") ||
      symptoms.includes("shortness of breath");
    const seizures = symptoms.includes("seizures") ||
      symptoms.includes("convulsions");

    // Chronic/sub-acute exposure symptoms
    const neuropathy = symptoms.includes("peripheral neuropathy") ||
      symptoms.includes("tingling in limbs");
    const headaches = symptoms.includes("headaches") ||
      symptoms.includes("migraines");
    const nausea = symptoms.includes("nausea") ||
      symptoms.includes("vomiting");
    const diarrhea = symptoms.includes("diarrhea") ||
      symptoms.includes("abdominal pain");

    // Vital signs
    const { heartRate } = input.vitals;
    const isHypoxic = symptoms.includes("cyanosis") ||
      (symptoms.includes("difficulty breathing") && heartRate && heartRate > 110);

    // Acute toxicity assessment
    if (muscleWeakness || tremors || excessiveSalivation) {
      riskFactors.push("Signs of acute cholinergic toxicity");
      confidenceScore += 0.25;
    }

    if (respiratoryDistress) {
      riskFactors.push("Respiratory compromise");
      confidenceScore += 0.2;
    }

    if (seizures) {
      riskFactors.push("Neurological manifestation (seizures)");
      confidenceScore += 0.25;
    }

    // Chronic exposure assessment
    if (neuropathy) {
      riskFactors.push("Peripheral neuropathy (chronic exposure)");
      confidenceScore += 0.15;
    }

    if ((nausea || diarrhea) && headaches) {
      riskFactors.push("Systemic symptoms suggestive of chronic exposure");
      confidenceScore += 0.1;
    }

    // Determine risk level
    let riskLevel: RiskLevel = "Low";
    if (seizures || (respiratoryDistress && isHypoxic) || (muscleWeakness && tremors)) {
      riskLevel = "High";
    } else if (riskFactors.length >= 2) {
      riskLevel = "Medium";
    } else if (riskFactors.length === 1 && (muscleWeakness || respiratoryDistress)) {
      riskLevel = "Medium";
    }

    const recommendations: string[] = [];
    if (riskLevel === "High") {
      recommendations.push("EMERGENCY: Immediate hospital referral required");
      recommendations.push(
        "Consider atropine/pralidoxime administration if organophosphate poisoning suspected"
      );
      recommendations.push("Oxygen support if respiratory compromise present");
      recommendations.push("Activated charcoal if ingestion within 2 hours");
      recommendations.push("Continuous cardiac and neurological monitoring");
    } else if (riskLevel === "Medium") {
      recommendations.push("Urgent medical evaluation required");
      recommendations.push("Supportive care and symptom management");
      recommendations.push("Laboratory testing: cholinesterase levels");
      recommendations.push("Decontamination if external exposure");
      recommendations.push("Occupational health counseling");
    } else {
      recommendations.push("Monitor for symptom progression");
      recommendations.push("Educate on pesticide safety and handling");
      recommendations.push(
        "Consider prophylactic measures for future exposure"
      );
      recommendations.push("Routine follow-up in 1 week");
    }

    const poisoningProbability = riskLevel === "High" ? 0.85 : riskLevel === "Medium" ? 0.5 : 0.15;

    return {
      agentName: this.name as "Pesticide Exposure",
      riskLevel,
      confidence: Math.min(confidenceScore, 0.95),
      explanation: this.buildExplanation(riskLevel, riskFactors),
      recommendations,
      poisoningProbability,
      urgency: riskLevel === "High" ? "emergency" : riskLevel === "Medium" ? "urgent" : "routine",
      missingData: [],
      affectedAreas: ["Toxicology", "Emergency Medicine", "Occupational Health"],
    };
  }

  private buildExplanation(riskLevel: RiskLevel, factors: string[]): string {
    const baseFactor = `Pesticide exposure assessment indicates ${riskLevel.toLowerCase()} risk of poisoning.`;

    if (factors.length === 0) {
      return (
        baseFactor +
        " No significant pesticide exposure symptoms detected."
      );
    }

    return baseFactor + ` Risk factors identified: ${factors.join(", ")}`;
  }
}
