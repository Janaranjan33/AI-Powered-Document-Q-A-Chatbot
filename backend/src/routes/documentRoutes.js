import { Router } from "express";
import multer from "multer";
import { uploadDocument, getDocuments, deleteDocument } from "../controllers/documentController.js";

const router = Router();
const maxMb = Number(process.env.MAX_FILE_SIZE_MB || 10);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxMb * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const allowed = [".pdf", ".pptx", ".ppt", ".docx", ".txt"];
    const ext = file.originalname.slice(file.originalname.lastIndexOf(".")).toLowerCase();
    if (allowed.includes(ext)) callback(null, true);
    else callback(new Error("Only PDF, PPT/PPTX, DOCX, and TXT files are supported."));
  }
});

router.get("/", getDocuments);
router.post("/upload", upload.single("document"), uploadDocument);
router.delete("/:id", deleteDocument);
export default router;
