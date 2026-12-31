import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pdf from "pdf-parse";
import mammoth from "mammoth";
import { assertAiConfigured, pineconeDocumentsRequest } from "../config/ai.js";
import { chunkText } from "../utils/chunkText.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const storageDir = path.resolve(process.env.DOCUMENT_STORAGE_DIR || path.join(here, "../../storage/documents"));
const metadataPath = path.join(storageDir, "documents.json");
const documents = new Map();
let initialized;

async function initialize() {
  if (!initialized) initialized = (async () => {
    await fs.mkdir(storageDir, { recursive: true });
    try {
      const saved = JSON.parse(await fs.readFile(metadataPath, "utf8"));
      for (const record of saved) documents.set(record.id, record);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  })();
  await initialized;
}

async function saveMetadata() {
  const temporary = `${metadataPath}.tmp`;
  await fs.writeFile(temporary, JSON.stringify([...documents.values()], null, 2), "utf8");
  await fs.rename(temporary, metadataPath);
}

export async function listDocuments() {
  await initialize();
  return [...documents.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function extractText(file, ext) {
  if (ext === "pdf") return (await pdf(file.buffer)).text;
  if (ext === "docx") return (await mammoth.extractRawText({ buffer: file.buffer })).value;
  if (ext === "txt") return file.buffer.toString("utf8");
  if (ext === "pptx") {
    // PPTX is an Open XML ZIP; extract text from slide XML without relying on filenames as paths.
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(file.buffer);
    const slides = Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/i.test(name)).sort((a, b) => Number(a.match(/slide(\d+)/i)[1]) - Number(b.match(/slide(\d+)/i)[1]));
    const values = [];
    for (const name of slides) {
      const xml = await zip.files[name].async("string");
      const parts = [...xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map(match => match[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
      values.push(parts.join(" "));
    }
    return values.join("\n");
  }
  if (ext === "ppt") {
    const error = new Error("Legacy .ppt files are not supported yet. Save the presentation as .pptx and upload it again.");
    error.status = 415;
    throw error;
  }
  const error = new Error("Unsupported file type. Upload PDF, PPTX, DOCX, or TXT.");
  error.status = 400;
  throw error;
}

export async function ingestDocument(file) {
  await initialize();
  const hash = crypto.createHash("sha256").update(file.buffer).digest("hex");
  const existing = [...documents.values()].find(item => item.hash === hash);
  if (existing) {
    const error = new Error(`Duplicate document: “${existing.name}” is already saved.`);
    error.status = 409;
    throw error;
  }
  assertAiConfigured();
  const ext = path.extname(file.originalname).slice(1).toLowerCase();
  const extracted = await extractText(file, ext);
  const chunks = chunkText(extracted);
  if (!chunks.length) {
    const error = new Error("No readable text was found in this document.");
    error.status = 400;
    throw error;
  }

  const documentId = crypto.randomUUID();
  const batchSize = 50;
  for (let i = 0; i < chunks.length; i += batchSize) {
    const documentsToUpsert = chunks.slice(i, i + batchSize).map((content, j) => ({
      _id: `${documentId}-${i + j}`, title: file.originalname, chunk_text: content,
      document_id: documentId, file_name: file.originalname, chunk_index: i + j
    }));
    await pineconeDocumentsRequest("upsert", { documents: documentsToUpsert });
  }

  const record = { id: documentId, name: file.originalname, chunks: chunks.length, hash, createdAt: new Date().toISOString() };
  const safeName = `${documentId}${ext ? `.${ext}` : ""}`;
  await fs.writeFile(path.join(storageDir, safeName), file.buffer, { flag: "wx" });
  record.storageName = safeName;
  documents.set(documentId, record);
  await saveMetadata();
  return { id: record.id, name: record.name, chunks: record.chunks, createdAt: record.createdAt };
}

export async function removeDocument(id) {
  await initialize();
  const record = documents.get(id);
  if (!record) return false;
  await pineconeDocumentsRequest("delete", { ids: Array.from({ length: record.chunks }, (_, index) => `${id}-${index}`) });
  await fs.rm(path.join(storageDir, record.storageName), { force: true });
  documents.delete(id);
  await saveMetadata();
  return true;
}
