/**
 * ONNX Runtime Manager
 * Local ML model inference for offline-first capability
 * Uses lightweight pre-trained models converted to ONNX format
 */

import * as ort from "onnxruntime-web";
import { Tensor } from "onnxruntime-web";
import ortWasmSimdThreaded from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import ortWasmSimdThreadedJsep from "onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm?url";
import ortWasmSimdThreadedAsyncify from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import ortWasmSimdThreadedJspi from "onnxruntime-web/ort-wasm-simd-threaded.jspi.wasm?url";

export class OnnxManager {
  private models: Map<string, ort.InferenceSession> = new Map();
  private wasmConfigured = false;

  private configureWasmRuntime(): void {
    if (this.wasmConfigured) return;

    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.simd = true;
    ort.env.wasm.wasmPaths = {
      "ort-wasm-simd-threaded.wasm": ortWasmSimdThreaded,
      "ort-wasm-simd-threaded.jsep.wasm": ortWasmSimdThreadedJsep,
      "ort-wasm-simd-threaded.asyncify.wasm": ortWasmSimdThreadedAsyncify,
      "ort-wasm-simd-threaded.jspi.wasm": ortWasmSimdThreadedJspi,
    } as any;

    this.wasmConfigured = true;
  }

  /**
   * Load ONNX model
   */
  async loadModel(modelName: "maternal" | "tb" | "pesticide"): Promise<void> {
    if (this.models.has(modelName)) {
      return; // Already loaded
    }

    try {
      this.configureWasmRuntime();
      const modelPath = `/models/${modelName}.onnx`;
      const session = await ort.InferenceSession.create(modelPath, {
        executionProviders: ["wasm"],
      });
      this.models.set(modelName, session);
      console.log(`ONNX model loaded: ${modelName}`);
    } catch (error) {
      console.error(`Failed to load ONNX model ${modelName}:`, error);
      throw new Error(`Cannot load model: ${modelName}`);
    }
  }

  /**
   * Infer Maternal Hemorrhage Risk locally
   * Input: symptoms, bleeding level, vitals
   * Output: risk score (0-1), risk level
   */
  async inferMaternalHemorrhage(input: {
    symptoms: string[];
    bleedingLevel: string;
    bloodPressure?: string;
    heartRate?: number;
    temperature?: number;
    age?: number;
    parity?: number;
    gravida?: number;
    hemoglobin?: number;
    spo2?: number;
    multipleGestation?: boolean;
    priorPPH?: boolean;
    priorCaesarean?: boolean;
    uterineTone?: number;
    comorbidities?: string[];
  }): Promise<{
    riskScore: number;
    riskLevel: "Low" | "Medium" | "High";
    confidence: number;
  }> {
    try {
      await this.loadModel("maternal");
      const session = this.models.get("maternal");
      if (!session) {
        throw new Error("Maternal ONNX session not available");
      }

      const features = this.buildMaternalFeatureVector(input);
      const inputName = session.inputNames[0];
      const feeds: Record<string, ort.Tensor> = {
        [inputName]: new Tensor("float32", Float32Array.from(features), [1, features.length]),
      };

      const outputs = await session.run(feeds);
      const parsed = this.parseMaternalModelOutput(outputs);
      if (parsed) {
        return parsed;
      }
    } catch (error) {
      console.warn("Maternal ONNX unavailable, using fallback scoring:", error);
    }

    return this.fallbackMaternalInference(input);
  }

  private buildMaternalFeatureVector(input: {
    symptoms: string[];
    bleedingLevel: string;
    bloodPressure?: string;
    heartRate?: number;
    temperature?: number;
    age?: number;
    parity?: number;
    gravida?: number;
    hemoglobin?: number;
    spo2?: number;
    multipleGestation?: boolean;
    priorPPH?: boolean;
    priorCaesarean?: boolean;
    uterineTone?: number;
    comorbidities?: string[];
  }): number[] {
    const symptoms = (input.symptoms || []).map((item) => item.toLowerCase());
    const comorbidities = (input.comorbidities || []).map((item) => item.toLowerCase());

    const [bpSystolic, bpDiastolic] = this.parseBloodPressure(input.bloodPressure);
    const parity = this.clamp(input.parity ?? 1, 0, 10);
    const gravida = this.clamp(input.gravida ?? Math.max(parity + 1, 1), 1, 15);
    const bleedingSeverity = this.mapBleedingSeverity(input.bleedingLevel);

    const priorPPH =
      Boolean(input.priorPPH) ||
      symptoms.some((item) => item.includes("postpartum hemorrhage") || item.includes("pph")) ||
      comorbidities.some((item) => item.includes("pph") || item.includes("hemorrhage"));

    const priorCaesarean =
      Boolean(input.priorCaesarean) ||
      symptoms.some((item) => item.includes("caesarean") || item.includes("c-section")) ||
      comorbidities.some((item) => item.includes("caesarean") || item.includes("c-section"));

    const multipleGestation =
      Boolean(input.multipleGestation) ||
      symptoms.some((item) => item.includes("twins") || item.includes("multiple gestation"));

    const uterineTone = this.clamp(
      input.uterineTone ??
        (symptoms.some((item) => item.includes("uterine atony") || item.includes("boggy uterus")) ? 0 : 1),
      0,
      2
    );

    return [
      this.clamp(input.age ?? 28, 12, 55),
      parity,
      gravida,
      multipleGestation ? 1 : 0,
      priorPPH ? 1 : 0,
      priorCaesarean ? 1 : 0,
      this.clamp(input.hemoglobin ?? 11.5, 4, 18),
      bpSystolic,
      bpDiastolic,
      this.clamp(input.heartRate ?? 88, 40, 200),
      this.clamp(input.temperature ?? 37, 34, 42),
      this.clamp(input.spo2 ?? 98, 70, 100),
      uterineTone,
      bleedingSeverity,
    ];
  }

  private parseMaternalModelOutput(outputs: Record<string, ort.Tensor>): {
    riskScore: number;
    riskLevel: "Low" | "Medium" | "High";
    confidence: number;
  } | null {
    const tensors = Object.values(outputs);
    if (tensors.length === 0) {
      return null;
    }

    let probabilities: number[] | null = null;

    for (const tensor of tensors) {
      const data = Array.from(tensor.data as ArrayLike<number>).map(Number).filter(Number.isFinite);
      if (data.length >= 3) {
        probabilities = data.slice(0, 3);
        break;
      }
    }

    if (!probabilities) {
      const classTensor = tensors[0];
      const classData = Array.from(classTensor.data as ArrayLike<number>);
      const classIndex = Number(classData[0]);
      if (!Number.isFinite(classIndex)) {
        return null;
      }

      const boundedIndex = this.clamp(Math.round(classIndex), 0, 2);
      const labelMap: Array<"Low" | "Medium" | "High"> = ["Low", "Medium", "High"];
      const scoreByClass = [0.2, 0.55, 0.85];
      return {
        riskScore: scoreByClass[boundedIndex],
        riskLevel: labelMap[boundedIndex],
        confidence: 70,
      };
    }

    const sum = probabilities.reduce((acc, value) => acc + value, 0);
    const normalized = sum > 0
      ? probabilities.map((value) => value / sum)
      : [1 / 3, 1 / 3, 1 / 3];

    const maxProb = Math.max(...normalized);
    const classIndex = normalized.indexOf(maxProb);
    const labelMap: Array<"Low" | "Medium" | "High"> = ["Low", "Medium", "High"];

    return {
      riskScore: this.clamp(normalized[2] + normalized[1] * 0.5, 0, 1),
      riskLevel: labelMap[this.clamp(classIndex, 0, 2)],
      confidence: Math.round(maxProb * 100),
    };
  }

  private fallbackMaternalInference(input: {
    symptoms: string[];
    bleedingLevel: string;
    bloodPressure?: string;
    heartRate?: number;
    temperature?: number;
    age?: number;
    parity?: number;
    gravida?: number;
    hemoglobin?: number;
    spo2?: number;
    multipleGestation?: boolean;
    priorPPH?: boolean;
    priorCaesarean?: boolean;
    uterineTone?: number;
    comorbidities?: string[];
  }): {
    riskScore: number;
    riskLevel: "Low" | "Medium" | "High";
    confidence: number;
  } {
    const [systolic, diastolic] = this.parseBloodPressure(input.bloodPressure);
    const symptoms = (input.symptoms || []).map((item) => item.toLowerCase());

    let riskScore = 0;
    let signalCount = 0;

    const bleedingSeverity = this.mapBleedingSeverity(input.bleedingLevel);
    riskScore += [0, 0.18, 0.36, 0.55][bleedingSeverity] || 0;
    if (bleedingSeverity > 0) signalCount += 1;

    if (systolic < 90) {
      riskScore += 0.3;
      signalCount += 1;
    } else if (systolic < 100) {
      riskScore += 0.18;
      signalCount += 1;
    } else if (systolic >= 160 || diastolic >= 110) {
      riskScore += 0.2;
      signalCount += 1;
    } else if (systolic >= 140 || diastolic >= 90) {
      riskScore += 0.1;
      signalCount += 1;
    }

    if ((input.heartRate ?? 0) > 120) {
      riskScore += 0.2;
      signalCount += 1;
    } else if ((input.heartRate ?? 0) > 100) {
      riskScore += 0.1;
      signalCount += 1;
    }

    if ((input.temperature ?? 0) >= 38) {
      riskScore += 0.05;
      signalCount += 1;
    }

    const hemoglobin = input.hemoglobin;
    if (typeof hemoglobin === "number") {
      if (hemoglobin < 7) {
        riskScore += 0.24;
        signalCount += 1;
      } else if (hemoglobin < 9) {
        riskScore += 0.16;
        signalCount += 1;
      } else if (hemoglobin < 11) {
        riskScore += 0.08;
        signalCount += 1;
      }
    }

    const age = input.age;
    if (typeof age === "number" && (age < 20 || age > 35)) {
      riskScore += 0.06;
      signalCount += 1;
    }

    const parity = input.parity;
    if (typeof parity === "number") {
      if (parity >= 4) {
        riskScore += 0.08;
        signalCount += 1;
      } else if (parity >= 2) {
        riskScore += 0.04;
        signalCount += 1;
      }
    }

    const historyFlags =
      Boolean(input.priorPPH) ||
      Boolean(input.priorCaesarean) ||
      (input.comorbidities || []).some((item) =>
        ["pph", "hemorrhage", "caesarean", "c-section"].some((term) => item.toLowerCase().includes(term))
      );
    if (historyFlags) {
      riskScore += 0.12;
      signalCount += 1;
    }

    if ((input.multipleGestation ?? false) || symptoms.some((item) => item.includes("twins"))) {
      riskScore += 0.1;
      signalCount += 1;
    }

    if (symptoms.some((item) => item.includes("dizziness") || item.includes("weakness") || item.includes("pallor"))) {
      riskScore += 0.06;
      signalCount += 1;
    }

    const finalRiskScore = this.clamp(riskScore, 0, 1);
    const riskLevel = finalRiskScore > 0.7 ? "High" : finalRiskScore > 0.4 ? "Medium" : "Low";
    const confidence = this.clamp(Math.round((0.72 + signalCount * 0.03) * 100), 60, 95);

    return { riskScore: finalRiskScore, riskLevel, confidence };
  }

  private parseBloodPressure(value?: string): [number, number] {
    if (!value) {
      return [120, 80];
    }

    const [sysRaw, diaRaw] = value.split("/").map((part) => Number(part.trim()));
    const systolic = Number.isFinite(sysRaw) ? this.clamp(sysRaw, 60, 240) : 120;
    const diastolic = Number.isFinite(diaRaw) ? this.clamp(diaRaw, 40, 160) : 80;
    return [systolic, diastolic];
  }

  private mapBleedingSeverity(level: string): number {
    const normalized = level.toLowerCase();
    if (normalized === "severe") return 3;
    if (normalized === "heavy") return 2;
    if (normalized === "moderate") return 1;
    return 0;
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  /**
   * Infer TB Adherence Risk locally
   * Input: adherence %, days missed, symptoms, treatment duration
   * Output: relapse risk score
   */
  async inferTBAdherence(input: {
    adherencePercent: number;
    daysMissed: number;
    symptoms: string[];
    treatmentWeeks: number;
  }): Promise<{
    relapseRiskScore: number;
    riskLevel: "Low" | "Medium" | "High";
    confidence: number;
  }> {
    await this.loadModel("tb");

    // Rule-based scoring
    let riskScore = 0;
    let confidence = 0.8;

    // Adherence scoring (main factor)
    if (input.adherencePercent < 60) riskScore += 0.5;
    else if (input.adherencePercent < 80) riskScore += 0.3;
    else riskScore += 0.1;

    // Days missed
    if (input.daysMissed > 7) riskScore += 0.3;
    else if (input.daysMissed > 3) riskScore += 0.15;

    // Symptom re-emergence
    const relapsSymptoms = ["cough", "fever", "night sweats", "weight loss"];
    const matchedSymptoms = input.symptoms.filter((s) =>
      relapsSymptoms.some((rs) => s.toLowerCase().includes(rs))
    );
    riskScore += matchedSymptoms.length * 0.15;

    // Treatment stage (relapse risk higher mid-course)
    if (input.treatmentWeeks >= 12 && input.treatmentWeeks < 24) {
      riskScore += 0.2;
    }

    riskScore = Math.min(riskScore, 1);

    const riskLevel =
      riskScore > 0.6 ? "High" : riskScore > 0.35 ? "Medium" : "Low";

    return { relapseRiskScore: riskScore, riskLevel, confidence };
  }

  /**
   * Infer Pesticide Exposure Risk locally
   * Input: symptoms, occupation, crop, season
   * Output: poisoning probability
   */
  async inferPesticideExposure(input: {
    symptoms: string[];
    occupationType: string;
    season: string;
    pesticidesUsed?: string[];
  }): Promise<{
    poisoningProbability: number;
    pesticideClass?: string;
    riskLevel: "Low" | "Medium" | "High";
    confidence: number;
  }> {
    await this.loadModel("pesticide");

    // Rule-based scoring
    let riskScore = 0;
    let confidence = 0.75;
    let pesticideClass: string | undefined;

    // Symptom-based scoring
    const organophosphateSymptoms = [
      "tingling",
      "sweating",
      "blurred vision",
      "salivation",
      "muscle twitching",
      "miosis",
    ];
    const carbamatSymptoms = [
      "tremor",
      "muscle pain",
      "headache",
      "dizziness",
    ];
    const pyrethroidSymptoms = [
      "burning sensation",
      "numbness",
      "itching",
      "tingling",
    ];

    let organoScore = 0,
      carbaScore = 0,
      pyreScore = 0;

    input.symptoms.forEach((symptom) => {
      const lower = symptom.toLowerCase();
      if (
        organophosphateSymptoms.some((s) =>
          lower.includes(s.toLowerCase())
        )
      )
        organoScore++;
      if (carbamatSymptoms.some((s) => lower.includes(s.toLowerCase())))
        carbaScore++;
      if (pyrethroidSymptoms.some((s) => lower.includes(s.toLowerCase())))
        pyreScore++;
    });

    // Determine primary class
    if (organoScore > carbaScore && organoScore > pyreScore) {
      pesticideClass = "Organophosphate";
      riskScore += 0.5;
    } else if (carbaScore > pyreScore) {
      pesticideClass = "Carbamate";
      riskScore += 0.35;
    } else if (pyreScore > 0) {
      pesticideClass = "Pyrethroid";
      riskScore += 0.25;
    }

    // Occupation risk
    if (
      input.occupationType === "sprayer" ||
      input.occupationType === "farm_worker"
    ) {
      riskScore += 0.3;
    }

    // Season risk (higher during crop season)
    if (input.season === "planting" || input.season === "harvest") {
      riskScore += 0.2;
    }

    riskScore = Math.min(riskScore, 1);

    const riskLevel =
      riskScore > 0.65 ? "High" : riskScore > 0.35 ? "Medium" : "Low";

    return { poisoningProbability: riskScore, pesticideClass, riskLevel, confidence };
  }

  /**
   * Unload model to free memory
   */
  async unloadModel(modelName: string): Promise<void> {
    const session = this.models.get(modelName);
    if (session) {
      await session.release();
      this.models.delete(modelName);
      console.log(`ONNX model unloaded: ${modelName}`);
    }
  }

  /**
   * Unload all models
   */
  async unloadAll(): Promise<void> {
    for (const [name, session] of this.models) {
      await session.release();
    }
    this.models.clear();
    console.log("All ONNX models unloaded");
  }
}

// Singleton instance
export const onnxManager = new OnnxManager();
