import { ingestDocument, listDocuments, removeDocument } from "../services/documentService.js";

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
  listDocuments().then(documents => res.json({ documents })).catch(error => res.status(500).json({ error: error.message }));
}

export async function deleteDocument(req, res, next) {
  try {
    const removed = await removeDocument(req.params.id);
    if (!removed) return res.status(404).json({ error: "Document not found." });
    res.json({ message: "Document removed." });
  } catch (error) {
    next(error);
  }
}
