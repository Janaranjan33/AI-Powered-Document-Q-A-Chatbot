import { answerQuestion } from "../services/ragService.js";

export async function chat(req, res, next) {
  try {
    const question = req.body?.question?.trim();
    if (!question) return res.status(400).json({ error: "Question is required." });
    if (question.length > 2000) return res.status(400).json({ error: "Question is too long (maximum 2000 characters)." });
    const result = await answerQuestion(question);
    res.json(result);
  } catch (error) {
    next(error);
  }
}
