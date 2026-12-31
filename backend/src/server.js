import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import documentRoutes from "./routes/documentRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";

dotenv.config();
const app = express();
const port = process.env.PORT || 5000;
const normalizeOrigin = origin => origin.trim().replace(/\\/g, "").replace(/\/+$/, "");
const configuredOrigins = (process.env.FRONTEND_ORIGIN || "http://localhost:5173,http://localhost:5176")
  .split(",")
  .map(normalizeOrigin)
  .filter(Boolean);
const allowedOrigins = new Set([
  ...configuredOrigins,
  "https://q-a-chatbot-theta.vercel.app"
]);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(normalizeOrigin(origin))) return callback(null, true);
    return callback(new Error(`CORS origin not allowed: ${origin}`));
  }
}));
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => res.json({ status: "ok", app: "DocuMind API", health: "/api/health" }));
app.get("/api/health", (_req, res) => res.json({ status: "ok", app: "DocuMind AI" }));
app.get("/.well-known/appspecific/com.chrome.devtools.json", (_req, res) => res.status(204).end());
app.use("/api/documents", documentRoutes);
app.use("/api/chat", chatRoutes);

app.use((err, _req, res, _next) => {
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "File is too large. Reduce it and try again." });
  }
  if (err.message?.startsWith("Only PDF")) {
    return res.status(400).json({ error: err.message });
  }
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || "Internal server error" });
});

app.listen(port, () => console.log(`DocuMind API running at http://localhost:${port}`));
