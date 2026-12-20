import { NextFunction, Request, Response } from "express";

export function requireActive(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (req.user?.status === "blocked") {
    res.status(403).json({ message: "Your account is blocked" });
    return;
  }

  next();
}
