/**
 * Pillar 8: Referral/Escalation Agent
 * Route triage results to appropriate actions
 */

import { ReferralInput, ReferralOutput, DecisionResult } from "@shared/api";

export class ReferralAgent {
  /**
   * Decide referral action based on clinical output
   */
  decideReferral(decisionResult: DecisionResult): ReferralOutput {
    const riskLevel = decisionResult.finalRiskLevel;

    // Basic rule-based routing
    if (riskLevel === "High") {
      return {
        shouldRefer: true,
        referralType: "emergency_hospital",
        referTo: "hospital",
        instructions:
          "Contact nearest hospital/health center immediately. Patient requires urgent evaluation.",
        urgency: "emergency",
        clinicInfo: {
          name: "District Hospital",
          distance: "~15-20km",
          type: "Secondary Care",
        },
      };
    } else if (riskLevel === "Medium") {
      return {
        shouldRefer: true,
        referralType: "refer_clinic",
        referTo: "clinic",
        instructions:
          "Schedule visit to primary health center within 24-48 hours for further evaluation.",
        urgency: "urgent",
        clinicInfo: {
          name: "Primary Health Center",
          distance: "~5-10km",
          type: "Primary Care",
        },
      };
    } else {
      return {
        shouldRefer: false,
        referralType: "monitor_home",
        referTo: "chw_monitor",
        instructions:
          "Continue home monitoring. Advise patient on danger signs. Plan follow-up visit.",
        urgency: "routine",
      };
    }
  }

  /**
   * Generate patient-friendly referral message
   */
  formatForPatient(referral: ReferralOutput, language: string = "en"): string {
    if (referral.urgency === "emergency") {
      return "Your condition needs immediate hospital care. Go to the hospital now.";
    } else if (referral.urgency === "urgent") {
      return "You need to see a doctor at the health center soon (within 24-48 hours).";
    } else {
      return "Your condition can be monitored at home. Watch for danger signs and return if symptoms worsen.";
    }
  }
}

export const referralAgent = new ReferralAgent();
