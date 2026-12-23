import "./types/express";
import express, { ErrorRequestHandler } from "express";
import cors from "cors";
import { connectToDatabase } from "./config/database";
import usersRouter from "./modules/users/users.routes";
import donationRequestsRouter from "./modules/donationRequests/donationRequests.routes";
import statsRouter from "./modules/stats/stats.routes";
import donorsRouter from "./modules/donors/donors.routes";
import fundingRouter from "./modules/funding/funding.routes";
import chatRouter from "./modules/chat/chat.routes";
import { getClientUrls } from "./utils/clientUrls";

const app = express();
const clientOrigins = getClientUrls();

app.set("trust proxy", 1);
app.use(
  cors({
    origin: clientOrigins,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.get("/", (_req, res) => {
  res.json({ message: "LifeDrop API is running" });
});
app.use("/api/users", usersRouter);
app.use("/api/donation-requests", donationRequestsRouter);
app.use("/api/stats", statsRouter);
app.use("/api/donors", donorsRouter);
app.use("/api/funding", fundingRouter);
app.use("/api/chat", chatRouter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/health/db", async (_req, res) => {
  try {
    const database = await connectToDatabase();
    await database.command({ ping: 1 });
    res.json({ status: "ok", database: database.databaseName });
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error ? error.message : "Database connection failed";
    const mongoUri = process.env.MONGODB_URI;
    const password = mongoUri?.match(/:\/\/[^:/@]*:([^@]*)@/)?.[1];
    const secrets = [mongoUri, password].filter(
      (secret): secret is string => Boolean(secret),
    );
    const message = secrets.reduce(
      (safeMessage, secret) => safeMessage.split(secret).join("[redacted]"),
      errorMessage,
    );

    console.error("Database health check failed:", message);
    res.status(500).json({
      status: "error",
      message:
        process.env.NODE_ENV === "production"
          ? "Database connection failed"
          : message,
    });
  }
});

app.use((_req, res) => {
  res.status(404).json({ message: "Not found" });
});

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const message =
    process.env.NODE_ENV === "production"
      ? "Internal server error"
      : error instanceof Error
        ? error.message
        : "Internal server error";
  res.status(500).json({ message });
};

app.use(errorHandler);

export default app;
