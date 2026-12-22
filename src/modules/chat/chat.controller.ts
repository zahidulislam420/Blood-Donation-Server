import { Request, Response } from "express";
import axios from "axios";
import { generateChatReply, ChatMessage } from "./chat.service";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateMessages(
  value: unknown,
): { messages?: ChatMessage[]; message?: string } {
  if (!Array.isArray(value) || value.length === 0) {
    return { message: "messages must be a non-empty array" };
  }

  const messages: ChatMessage[] = [];
  for (const item of value) {
    if (!isRecord(item) || (item.role !== "user" && item.role !== "assistant")) {
      return { message: "Each message must have a valid role" };
    }
    if (
      typeof item.content !== "string" ||
      item.content.trim().length === 0 ||
      item.content.length > 500
    ) {
      return {
        message: "Each message content must be a non-empty string of at most 500 characters",
      };
    }
    messages.push({ role: item.role, content: item.content });
  }

  if (messages[messages.length - 1].role !== "user") {
    return { message: "The last message must have the user role" };
  }

  return { messages: messages.slice(-10) };
}

export async function postChat(req: Request, res: Response): Promise<void> {
  if (!isRecord(req.body)) {
    res.status(400).json({ message: "Request body must be an object" });
    return;
  }

  const validation = validateMessages(req.body.messages);
  if (!validation.messages) {
    res.status(400).json({ message: validation.message });
    return;
  }

  try {
    const reply = await generateChatReply(validation.messages);
    res.json({ reply });
  } catch (error: unknown) {
    const errorDetail = axios.isAxiosError(error)
      ? error.response?.status ?? error.message
      : error instanceof Error
        ? error.message
        : "Unknown error";
    console.error("Gemini chat request failed:", errorDetail);
    res.status(502).json({
      message: "The assistant is not available right now. Please try again later.",
    });
  }
}
