import { RequestHandler } from "express";
import {
  ImageAnalyzeMode,
  ImageAnalyzeRequest,
  ImageAnalyzeResponse,
} from "@shared/api";

const SUPPORTED_MODES: Set<ImageAnalyzeMode> = new Set(["skin", "wound", "multi"]);

function parseDataUrl(input: string): { mimeType: string; base64: string } | null {
  const trimmed = input.trim();
  const match = /^data:([^;]+);base64,(.+)$/i.exec(trimmed);
  if (!match) {
    return null;
  }
  return {
    mimeType: match[1],
    base64: match[2],
  };
}

function toImageBuffer(
  imageBase64: string,
  fallbackMimeType: string,
): { buffer: Buffer; mimeType: string } {
  const parsed = parseDataUrl(imageBase64);
  const rawBase64 = parsed ? parsed.base64 : imageBase64.trim();
  const mimeType = parsed?.mimeType || fallbackMimeType;

  const normalized = rawBase64.replace(/\s+/g, "");
  const buffer = Buffer.from(normalized, "base64");
  if (!buffer.length) {
    throw new Error("Invalid base64 image payload.");
  }

  return { buffer, mimeType };
}

export const handleImageAnalyze: RequestHandler = async (req, res) => {
  try {
    const request = req.body as ImageAnalyzeRequest;

    if (!request?.imageBase64 || !request?.mode) {
      return res.status(400).json({
        success: false,
        error: "Missing required fields: imageBase64 and mode",
      } as ImageAnalyzeResponse);
    }

    if (!SUPPORTED_MODES.has(request.mode)) {
      return res.status(400).json({
        success: false,
        error: "Invalid mode. Use skin, wound, or multi.",
      } as ImageAnalyzeResponse);
    }

    const imageServiceUrl = process.env.IMAGE_ANALYSIS_URL || "http://localhost:8000/analyze";
    const timeoutMs = Number(process.env.IMAGE_ANALYSIS_TIMEOUT_MS || 20000);

    const fallbackMimeType = request.mimeType || "image/jpeg";
    const { buffer, mimeType } = toImageBuffer(request.imageBase64, fallbackMimeType);
    const fileName = request.fileName || "capture.jpg";

    const form = new FormData();
    const bytes = new Uint8Array(buffer.byteLength);
    bytes.set(buffer);
    const blob = new Blob([bytes], { type: mimeType });

    form.append("image", blob, fileName);
    form.append("mode", request.mode);
    if (request.symptoms && request.symptoms.trim()) {
      form.append("symptoms", request.symptoms.trim());
    }

    const abortController = new AbortController();
    const timeoutHandle = setTimeout(() => abortController.abort(), timeoutMs);

    let upstreamResponse: Response;
    try {
      upstreamResponse = await fetch(imageServiceUrl, {
        method: "POST",
        body: form,
        signal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutHandle);
    }

    const text = await upstreamResponse.text();
    let payload: Record<string, unknown> = {};
    if (text.trim()) {
      try {
        payload = JSON.parse(text) as Record<string, unknown>;
      } catch {
        payload = { raw: text };
      }
    }

    if (!upstreamResponse.ok) {
      return res.status(502).json({
        success: false,
        error: `Image service error ${upstreamResponse.status}`,
        result: payload,
      } as ImageAnalyzeResponse);
    }

    return res.json({
      success: true,
      result: payload,
    } as ImageAnalyzeResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Image analysis failed";
    return res.status(500).json({
      success: false,
      error: message,
    } as ImageAnalyzeResponse);
  }
};
