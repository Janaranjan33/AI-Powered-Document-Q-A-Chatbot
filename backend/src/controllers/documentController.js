import { ingestDocument, listDocuments } from "../services/documentService.js";

export async function uploadDocument(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ error: "Please choose a document to upload." });
    const document = await ingestDocument(req.file);
    res.status(201).json({ message: "Document processed and indexed successfully.", document });
  } catch (error) {
    next(error);
  }
}

export function getDocuments(_req, res) {
  res.json({ documents: listDocuments() });
}
