import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { postChat } from "./chat.controller";

const chatRouter = Router();

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  handler: (_req, res) => {
    res.status(429).json({ message: "Too many messages. Please wait a moment." });
  },
});

chatRouter.post("/", chatLimiter, postChat);

export default chatRouter;
