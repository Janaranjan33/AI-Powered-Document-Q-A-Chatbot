import { assertAiConfigured, gemini, pineconeDocumentsRequest } from "../config/ai.js";

export async function answerQuestion(question) {
  assertAiConfigured();

  // Pinecone uses the embedding model configured on the chunk_text schema field.
  // This keeps document and query embeddings on the same model.
  let searchResult;
  try {
    searchResult = await pineconeDocumentsRequest("search", {
      top_k: 5,
      score_by: [
        { type: "embed", fields: ["chunk_text"], query: question }
      ],
      include_fields: ["chunk_text", "title", "file_name", "document_id", "chunk_index"]
    });
  } catch (error) {
    if (error.status === 401) {
      const authError = new Error("Pinecone authentication failed. Check PINECONE_API_KEY in the deployed backend.");
      authError.status = 502;
      throw authError;
    }
    throw error;
  }

  const matches = searchResult.matches || [];
  const context = matches
    .map((match, index) => {
      const fields = match.fields || match;
      const text = fields.chunk_text;
      if (!text) return null;
      return `[Source ${index + 1}: ${fields.file_name || fields.title || "Document"}, chunk ${fields.chunk_index ?? "unknown"}]\n${text}`;
    })
    .filter(Boolean)
    .join("\n\n");

  if (!context) {
    return {
      answer: "I couldn't find relevant information in the documents currently indexed. Upload a document containing the answer, then try again.",
      sources: []
    };
  }

  const completion = await generateAnswer([
    {
      role: "system",
      content: "You are DocuMind, a careful document question-answering assistant. Answer using only the supplied context. If the context does not contain the answer, say so. Do not invent facts. Mention source filenames when useful."
    },
    {
      role: "user",
      content: `Context:\n${context}\n\nQuestion: ${question}\n\nGive a clear, concise answer grounded in the context.`
    }
  ]);

  const sources = matches.map((match) => {
    const fields = match.fields || match;
    return {
      fileName: fields.file_name || fields.title || "Unknown document",
      chunkIndex: fields.chunk_index ?? null,
      score: match._score ?? match.score ?? null
    };
  });

  return {
    answer: completion.choices[0]?.message?.content || "No answer was generated.",
    sources
  };
}

// Tries the main model first, then the backup.
async function generateAnswer(messages) {
  const models = [
    process.env.CHAT_MODEL || "gemini-3.8-flash",
    "gemini-3.5-flash-lite"
  ];

  for (const model of models) {
    try {
      return await gemini.chat.completions.create(
        { model, messages },
        { timeout: 30000, maxRetries: 1 }
      );
    } catch (error) {
      if (error.status === 401) {
        const authError = new Error("Gemini authentication failed. Check GEMINI_API_KEY in the deployed backend.");
        authError.status = 502;
        throw authError;
      }
      console.error(`${model} failed:`, error.status || error.message);
    }
  }

  const busyError = new Error("The AI service is unavailable right now. Please try again in a minute.");
  busyError.status = 503;
  throw busyError;
}