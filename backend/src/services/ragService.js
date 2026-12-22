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

  let completion;
  try {
    completion = await gemini.chat.completions.create({
      model: process.env.GEMINI_CHAT_MODEL || "gemini-2.0-flash",
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content: "You are DocuMind, a careful document question-answering assistant. Answer using only the supplied context. If the context does not contain the answer, say so. Do not invent facts. Mention source filenames when useful."
        },
        {
          role: "user",
          content: `Context:\n${context}\n\nQuestion: ${question}\n\nGive a clear, concise answer grounded in the context.`
        }
      ]
    });
  } catch (error) {
    if (error.status === 401) {
      const authError = new Error("Gemini authentication failed. Check GEMINI_API_KEY in the deployed backend.");
      authError.status = 502;
      throw authError;
    }
    throw error;
  }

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
