import { Request, Response } from "express";
import { ObjectId } from "mongodb";
import {
  getUserById,
  listUsers,
  updateUserProfile,
  updateUserRole,
  updateUserStatus,
} from "./users.service";

const profileFields = [
  "name",
  "avatar",
  "bloodGroup",
  "district",
  "upazila",
] as const;
const profileFieldSet = new Set<string>(profileFields);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePageValue(value: unknown, fallback: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function validObjectId(id: string): boolean {
  return /^[a-f\d]{24}$/i.test(id) && ObjectId.isValid(id);
}

export async function getMe(req: Request, res: Response): Promise<void> {
  const user = await getUserById(req.user!.id);
  if (!user) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  res.json(user);
}

export async function patchMe(req: Request, res: Response): Promise<void> {
  if (!isRecord(req.body)) {
    res.status(400).json({ message: "Request body must be an object" });
    return;
  }

  const keys = Object.keys(req.body);
  if (keys.length === 0 || keys.some((key) => !profileFieldSet.has(key))) {
    res.status(400).json({ message: "Provide valid profile fields to update" });
    return;
  }

  const updates: Record<string, string> = {};
  for (const key of keys) {
    const value = req.body[key];
    if (typeof value !== "string" || (key === "name" && value.trim().length === 0)) {
      res.status(400).json({ message: `Invalid value for ${key}` });
      return;
    }
    updates[key] = value.trim();
  }

  const user = await updateUserProfile(req.user!.id, updates);
  if (!user) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  res.json(user);
}

export async function getUsers(req: Request, res: Response): Promise<void> {
  const page = parsePageValue(req.query.page, 1);
  const limit = parsePageValue(req.query.limit, 10);
  const status = req.query.status;

  if (page === null) {
    res.status(400).json({ message: "page must be a positive integer" });
    return;
  }
  if (limit === null || limit > 100) {
    res.status(400).json({ message: "limit must be a positive integer no greater than 100" });
    return;
  }
  if (
    status !== undefined &&
    status !== "active" &&
    status !== "blocked"
  ) {
    res.status(400).json({ message: "status must be active or blocked" });
    return;
  }

  res.json(await listUsers(page, limit, status));
}

export async function patchUserStatus(
  req: Request,
  res: Response,
): Promise<void> {
  const id = req.params.id;
  if (typeof id !== "string" || !validObjectId(id)) {
    res.status(400).json({ message: "Invalid user id" });
    return;
  }
  if (!isRecord(req.body) || Object.keys(req.body).length !== 1) {
    res.status(400).json({ message: "Request body must contain only status" });
    return;
  }
  if (req.body.status !== "active" && req.body.status !== "blocked") {
    res.status(400).json({ message: "status must be active or blocked" });
    return;
  }
  if (id.toLowerCase() === req.user!.id.toLowerCase() && req.body.status === "blocked") {
    res.status(400).json({ message: "You cannot block your own account" });
    return;
  }

  const updated = await updateUserStatus(id, req.body.status);
  if (!updated) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  res.json({ message: "User status updated" });
}

export async function patchUserRole(
  req: Request,
  res: Response,
): Promise<void> {
  const id = req.params.id;
  if (typeof id !== "string" || !validObjectId(id)) {
    res.status(400).json({ message: "Invalid user id" });
    return;
  }
  if (!isRecord(req.body) || Object.keys(req.body).length !== 1) {
    res.status(400).json({ message: "Request body must contain only role" });
    return;
  }
  if (
    req.body.role !== "donor" &&
    req.body.role !== "volunteer" &&
    req.body.role !== "admin"
  ) {
    res.status(400).json({ message: "role must be donor, volunteer, or admin" });
    return;
  }

  const updated = await updateUserRole(id, req.body.role);
  if (!updated) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  res.json({ message: "User role updated" });
}
