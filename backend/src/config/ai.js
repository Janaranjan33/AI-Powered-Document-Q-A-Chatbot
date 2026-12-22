import "dotenv/config";
import OpenAI from "openai";

const required = ["GEMINI_API_KEY", "PINECONE_API_KEY", "PINECONE_INDEX"];
const missing = required.filter((name) => {
  const value = process.env[name]?.trim();
  return !value || value.startsWith("your_") || value.includes("your-pinecone");
});

export function assertAiConfigured() {
  const invalidIndex = /^\d+$/.test(process.env.PINECONE_INDEX || "");
  if (missing.length || invalidIndex) {
    const problems = [...missing, ...(invalidIndex ? ["PINECONE_INDEX must be the index name, not its dimension"] : [])];
    const error = new Error(`Invalid backend configuration: ${problems.join(", ")}. Check backend/.env.`);
    error.status = 503;
    throw error;
  }
}

export const gemini = missing.includes("GEMINI_API_KEY")
  ? null
  : new OpenAI({
      apiKey: process.env.GEMINI_API_KEY,
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/"
    });

let cachedIndexHost;

async function getIndexHost() {
  if (cachedIndexHost) return cachedIndexHost;

  const indexName = process.env.PINECONE_INDEX;
  const version = process.env.PINECONE_API_VERSION || "2026-07";
  const response = await fetch(`https://api.pinecone.io/indexes/${encodeURIComponent(indexName)}`, {
    headers: {
      "Api-Key": process.env.PINECONE_API_KEY,
      "X-Pinecone-API-Version": version
    }
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.message || body.error || `Pinecone index lookup failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  if (!body.host) {
    const error = new Error("Pinecone did not return an index host. Check PINECONE_INDEX in backend/.env.");
    error.status = 502;
    throw error;
  }

  cachedIndexHost = body.host.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return cachedIndexHost;
}

export async function pineconeDocumentsRequest(operation, payload) {
  assertAiConfigured();
  const host = await getIndexHost();
  const namespace = encodeURIComponent(process.env.PINECONE_NAMESPACE || "documind");
  const version = process.env.PINECONE_API_VERSION || "2026-07";

  const response = await fetch(`https://${host}/namespaces/${namespace}/documents/${operation}`, {
    method: "POST",
    headers: {
      "Api-Key": process.env.PINECONE_API_KEY,
      "Content-Type": "application/json",
      "X-Pinecone-API-Version": version
    },
    body: JSON.stringify(payload)
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body.message || body.error || `Pinecone Documents API ${operation} failed (${response.status}).`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return body;
}
