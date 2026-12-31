# DocuMind AI — Document Q&A Chatbot

A runnable RAG starter built with React, Node.js/Express, OpenAI embeddings/chat, and Pinecone.

## Requirements
- Node.js 20+
- OpenAI API key
- Pinecone API key and an index configured for the embedding dimensions used by your model (default `text-embedding-3-small` = 1536 dimensions)
- Pinecone index metric: cosine

## 1. Configure the backend
```bash
cd backend
cp .env.example .env
```
Fill in `OPENAI_API_KEY`, `PINECONE_API_KEY`, and `PINECONE_INDEX`.

## 2. Install and run the backend
```bash
npm install
npm run dev
```
Backend runs at http://localhost:5000.

## 3. Configure and run the frontend
Open a second terminal:
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open the Vite URL shown in the terminal (normally http://localhost:5173).

## Deployment settings
- In Vercel, set `VITE_API_URL` to the public backend URL with `/api` at the end (for this project: `https://ai-powered-document-q-a-chatbot.onrender.com/api`), then redeploy the frontend. Vite embeds this value during the build.
- In the backend host, set `FRONTEND_ORIGIN` to the published frontend origin (for example, `https://q-a-chatbot-theta.vercel.app`). Multiple origins can be comma-separated.

## How to use
1. Upload or drag and drop a PDF, PPTX, DOCX, or TXT document.
2. Wait for the success message.
3. Ask a question in the chat.
4. The answer includes source document names and page/chunk metadata when available.

## Notes
- Uploaded files and document metadata are stored under `backend/storage/documents` by default. Set `DOCUMENT_STORAGE_DIR` to a persistent mounted volume in production so documents survive restarts and redeploys.
- Uploading identical file content twice is rejected as a duplicate. Removing a document also deletes its indexed chunks from Pinecone.
- Legacy binary `.ppt` files are accepted by the picker but must be saved as `.pptx` before upload; PPTX slide text is extracted for indexing.
- For production, add persistent metadata storage (MongoDB/PostgreSQL), authentication, per-user namespaces, file size limits, malware scanning, rate limits, and deletion workflows.
- The starter uses Pinecone serverless-compatible SDK calls. Create the index in Pinecone before running.
- Do not commit `.env` files or API keys.
