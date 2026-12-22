import crypto from "node:crypto";
import pdf from "pdf-parse";
import mammoth from "mammoth";
import { assertAiConfigured, pineconeDocumentsRequest } from "../config/ai.js";
import { chunkText } from "../utils/chunkText.js";

const documents = new Map();

export function listDocuments() {
  return [...documents.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function ingestDocument(file) {
  assertAiConfigured();
  const ext = file.originalname.toLowerCase().split(".").pop();
  let extracted = "";

  if (ext === "pdf") {
    const result = await pdf(file.buffer);
    extracted = result.text;
  } else if (ext === "docx") {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    extracted = result.value;
  } else if (ext === "txt") {
    extracted = file.buffer.toString("utf8");
  } else {
    const error = new Error("Unsupported file type. Upload PDF, DOCX, or TXT.");
    error.status = 400;
    throw error;
  }

  const chunks = chunkText(extracted);
  if (!chunks.length) {
    const error = new Error("No readable text was found in this document.");
    error.status = 400;
    throw error;
  }

  const documentId = crypto.randomUUID();
  const batchSize = 50; // Pinecone's integrated-embedding document writes allow up to 96 per request.

  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize);
    const documentsToUpsert = batch.map((content, j) => ({
      _id: `${documentId}-${i + j}`,
      title: file.originalname,
      chunk_text: content,
      document_id: documentId,
      file_name: file.originalname,
      chunk_index: i + j
    }));

    await pineconeDocumentsRequest("upsert", { documents: documentsToUpsert });
  }

  const record = {
    id: documentId,
    name: file.originalname,
    chunks: chunks.length,
    createdAt: new Date().toISOString()
  };
  documents.set(documentId, record);
  return record;
}
