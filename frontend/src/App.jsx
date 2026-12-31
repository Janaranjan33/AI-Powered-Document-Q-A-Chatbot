import React, { useEffect, useRef, useState } from "react";
import { Bot, FileText, MessageSquare, UploadCloud, Send, Sparkles, Trash2, Menu, Plus, X } from "lucide-react";

const isLocalFrontend = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
const defaultApi = isLocalFrontend
  ? "http://localhost:5001/api"
  : "https://ai-powered-document-q-a-chatbot.onrender.com/api";
const envApi = (import.meta.env.VITE_API_URL || defaultApi).trim().replace(/\\/g, "");
const configuredApi = !isLocalFrontend && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(envApi)
  ? defaultApi
  : envApi.replace(/\/+$/, "");
const API = /\/api$/i.test(configuredApi) ? configuredApi : `${configuredApi}/api`;

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Hi! Upload a document and ask me anything about it. I'll answer using the information I can retrieve from your files." }
  ]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const fileRef = useRef(null);
  const bottomRef = useRef(null);

  async function loadDocuments() {
    try {
      const response = await fetch(`${API}/documents`);
      const data = await response.json();
      setDocuments(data.documents || []);
    } catch {
      setNotice(`Cannot connect to backend at ${API}. Check that the deployed API is running and allows this site in CORS.`);
    }
  }

  useEffect(() => { loadDocuments(); }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function uploadFile(file) {
    if (!file) return;
    setUploading(true);
    setNotice("");
    const form = new FormData();
    form.append("document", file);
    try {
      const response = await fetch(`${API}/documents/upload`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Upload failed.");
      setNotice(`${data.document.name} indexed successfully (${data.document.chunks} chunks).`);
      await loadDocuments();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function handleUpload(event) { uploadFile(event.target.files?.[0]); }
  async function removeDocument(doc) {
    try {
      const response = await fetch(`${API}/documents/${encodeURIComponent(doc.id)}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not remove document.");
      setNotice(`${doc.name} removed.`);
      await loadDocuments();
    } catch (error) { setNotice(error.message); }
  }
  function handleDrop(event) {
    event.preventDefault();
    if (!uploading) uploadFile(event.dataTransfer.files?.[0]);
  }

  async function sendQuestion(event) {
    event.preventDefault();
    const value = question.trim();
    if (!value || busy) return;
    setMessages(current => [...current, { role: "user", content: value }]);
    setQuestion("");
    setBusy(true);
    try {
      const response = await fetch(`${API}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: value })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Something went wrong.");
      setMessages(current => [...current, { role: "assistant", content: data.answer, sources: data.sources || [] }]);
    } catch (error) {
      setMessages(current => [...current, { role: "assistant", content: `Error: ${error.message}` }]);
    } finally {
      setBusy(false);
    }
  }

  function newChat() {
    setMessages([{ role: "assistant", content: "New conversation started. Ask a question about your uploaded documents." }]);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-icon"><Bot size={22}/></div><span>DocuMind <b>AI</b></span></div>
        <button className="new-chat" onClick={newChat}><Plus size={17}/> New chat</button>
        <div className="side-label">WORKSPACE</div>
        <div className="side-item active"><MessageSquare size={17}/> Document chat</div>
        <div className="side-label docs-label">YOUR DOCUMENTS <span>{documents.length}</span></div>
        <div className="document-list">
          {documents.length === 0 && <p className="empty-small">No documents yet</p>}
          {documents.map(doc => <div className="doc-row" key={doc.id}><FileText size={16}/><span title={doc.name}>{doc.name}</span><button className="doc-remove-btn" onClick={() => removeDocument(doc)} aria-label={`Remove ${doc.name}`} title="Remove document"><X size={14}/></button></div>)}
        </div>
        <div className="sidebar-bottom"><div className="avatar">AI</div><div><b>DocuMind workspace</b><small>Personal knowledge base</small></div></div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="mobile-brand"><Menu size={19}/> DocuMind AI</div>
          <div className="top-title"><span className="status-dot"/> AI assistant <span className="top-divider">/</span> Document Q&amp;A</div>
          <div className="top-pill"><Sparkles size={14}/> RAG enabled</div>
        </header>

        <section className="content">
          <div className="welcome">
            <div className="welcome-icon"><Sparkles size={22}/></div>
            <p className="eyebrow">YOUR KNOWLEDGE, CONVERSATIONAL</p>
            <h1>Ask your documents<br/><span>anything.</span></h1>
            <p className="welcome-sub">Upload your files and get clear, context-aware answers powered by AI.</p>
          </div>

          <div className="workspace-grid">
            <section className="panel upload-panel">
              <div className="panel-heading"><div><h2>Knowledge sources</h2><p>Your uploaded documents</p></div><span className="count-badge">{documents.length} files</span></div>
              <label className={`upload-zone ${uploading ? "is-loading" : ""}`} onDragOver={event => event.preventDefault()} onDrop={handleDrop}>
                <input ref={fileRef} type="file" accept=".pdf,.ppt,.pptx,.docx,.txt" onChange={handleUpload} disabled={uploading}/>
                <div className="upload-icon"><UploadCloud size={22}/></div>
                <b>{uploading ? "Processing document..." : "Drop a document here or click to browse"}</b>
                <span>PDF, PPTX, DOCX or TXT · Max 10 MB</span>
              </label>
              {notice && <div className="notice">{notice}</div>}
              <div className="file-list">
                {documents.length === 0 ? <div className="empty-docs"><FileText size={25}/><span>Your knowledge base is empty.</span></div> :
                  documents.map(doc => <div className="file-card" key={doc.id}><div className="file-type"><FileText size={18}/></div><div className="file-info"><b title={doc.name}>{doc.name}</b><small>{doc.chunks} text chunks indexed</small></div><span className="ready">Ready</span><button className="remove-btn" onClick={() => removeDocument(doc)} aria-label={`Remove ${doc.name}`} title="Remove document"><X size={16}/></button></div>)}
              </div>
            </section>

            <section className="panel chat-panel">
              <div className="panel-heading chat-heading"><div><h2><MessageSquare size={17}/> Chat with documents</h2><p>Answers grounded in your knowledge base</p></div><button className="clear-btn" onClick={newChat}><Trash2 size={15}/> Clear</button></div>
              <div className="messages">
                {messages.map((message, index) => <div className={`message ${message.role}`} key={index}>
                  <div className="message-avatar">{message.role === "assistant" ? <Bot size={17}/> : "You"}</div>
                  <div className="message-body"><div className="message-name">{message.role === "assistant" ? "DocuMind AI" : "You"}</div><p>{message.content}</p>
                    {message.sources?.length > 0 && <div className="sources"><b>Retrieved sources</b>{message.sources.map((source, i) => <span key={i}><FileText size={13}/>{source.fileName} · chunk {source.chunkIndex ?? "—"}</span>)}</div>}
                  </div>
                </div>)}
                {busy && <div className="message assistant"><div className="message-avatar"><Bot size={17}/></div><div className="message-body"><div className="message-name">DocuMind AI</div><p className="typing">Searching documents and generating an answer<span>...</span></p></div></div>}
                <div ref={bottomRef}/>
              </div>
              <form className="composer" onSubmit={sendQuestion}>
                <input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Ask a question about your documents..." disabled={busy}/>
                <button type="submit" disabled={!question.trim() || busy} aria-label="Send question"><Send size={17}/></button>
              </form>
              <div className="chat-footnote">AI responses can be inaccurate. Verify important information against your source documents.</div>
            </section>
          </div>
        </section>
      </main>
    </div>
  );
}
