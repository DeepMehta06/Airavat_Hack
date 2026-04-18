import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleImageAnalyze } from "./routes/image-analyze";

export function createServer() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", (_req, res) => {
    res.json({ message: "Hello from Express fallback server" });
  });

  // Preserve image-analysis bridge for environments still using Express.
  app.post("/api/image-analyze", handleImageAnalyze);

  return app;
}
