import { Request, Response } from "express";
import { ObjectId } from "mongodb";
import {
  bloodGroups,
  createDonationRequest,
  deleteDonationRequest,
  donateToRequest,
  DonationRequestFields,
  DonationRequestStatus,
  donationRequestStatuses,
  getDonationRequest,
  listDonationRequests,
  updateDonationRequest,
  updateDonationRequestStatus,
} from "./donationRequests.service";

const editableFields = [
  "recipientName",
  "recipientDistrict",
  "recipientUpazila",
  "hospitalName",
  "fullAddress",
  "bloodGroup",
  "donationDate",
  "donationTime",
  "requestMessage",
] as const;
const editableFieldSet = new Set<string>(editableFields);
const createFieldSet = new Set<string>([
  ...editableFields,
  "requesterName",
  "requesterEmail",
  "status",
]);
const bloodGroupSet = new Set<string>(bloodGroups);
const statusSet = new Set<string>(donationRequestStatuses);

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

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isValidTime(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [hours, minutes] = value.split(":").map(Number);
  return hours < 24 && minutes < 60;
}

function validateField(
  key: string,
  value: unknown,
): string | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return `${key} must be a non-empty string`;
  }
  if (key === "bloodGroup" && !bloodGroupSet.has(value.trim())) {
    return "bloodGroup must be a valid blood group";
  }
  if (key === "donationDate" && !isValidDate(value.trim())) {
    return "donationDate must be a valid date in YYYY-MM-DD format";
  }
  if (key === "donationTime" && !isValidTime(value.trim())) {
    return "donationTime must be a valid time in HH:mm format";
  }
  return null;
}

function isBloodGroup(value: string): value is DonationRequestFields["bloodGroup"] {
  return bloodGroupSet.has(value);
}

function validateRequestFields(
  body: Record<string, unknown>,
  required: boolean,
): { fields?: DonationRequestFields; updates?: Partial<DonationRequestFields>; message?: string } {
  const keys = Object.keys(body);
  if (required && editableFields.some((field) => !keys.includes(field))) {
    return { message: "All donation request fields are required" };
  }
  if (keys.length === 0 || keys.some((key) => !editableFieldSet.has(key))) {
    return { message: "Provide valid donation request fields" };
  }

  const values: Partial<DonationRequestFields> = {};
  for (const key of keys) {
    const error = validateField(key, body[key]);
    if (error) return { message: error };
    const value = (body[key] as string).trim();
    if (key === "bloodGroup") {
      if (!isBloodGroup(value)) return { message: "bloodGroup must be a valid blood group" };
      values.bloodGroup = value;
    } else {
      values[key as Exclude<keyof DonationRequestFields, "bloodGroup">] = value;
    }
  }

  return required
    ? { fields: values as DonationRequestFields }
    : { updates: values };
}

function validateId(req: Request, res: Response): string | null {
  const id = req.params.id;
  if (typeof id !== "string" || !validObjectId(id)) {
    res.status(400).json({ message: "Invalid donation request id" });
    return null;
  }
  return id;
}

function parseListQuery(
  req: Request,
  res: Response,
): { page: number; limit: number; status?: DonationRequestStatus } | null {
  const page = parsePageValue(req.query.page, 1);
  const limit = parsePageValue(req.query.limit, 10);
  const status = req.query.status;

  if (page === null) {
    res.status(400).json({ message: "page must be a positive integer" });
    return null;
  }
  if (limit === null || limit > 100) {
    res.status(400).json({
      message: "limit must be a positive integer no greater than 100",
    });
    return null;
  }
  if (status !== undefined && (typeof status !== "string" || !statusSet.has(status))) {
    res.status(400).json({
      message: "status must be pending, inprogress, done, or canceled",
    });
    return null;
  }

  return {
    page,
    limit,
    status: typeof status === "string" ? (status as DonationRequestStatus) : undefined,
  };
}

export async function createRequest(req: Request, res: Response): Promise<void> {
  if (!isRecord(req.body)) {
    res.status(400).json({ message: "Request body must be an object" });
    return;
  }
  if (Object.keys(req.body).some((key) => !createFieldSet.has(key))) {
    res.status(400).json({ message: "Request contains unsupported fields" });
    return;
  }

  const requestFields: Record<string, unknown> = {};
  for (const field of editableFields) {
    if (field in req.body) requestFields[field] = req.body[field];
  }
  const validation = validateRequestFields(requestFields, true);
  if (!validation.fields) {
    res.status(400).json({ message: validation.message });
    return;
  }

  const request = await createDonationRequest(
    validation.fields,
    req.user!.name,
    req.user!.email,
  );
  res.status(201).json(request);
}

export async function getPublicRequests(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseListQuery(req, res);
  if (!query) return;
  res.json(
    await listDonationRequests(query.page, query.limit, "pending"),
  );
}

export async function getMyRequests(req: Request, res: Response): Promise<void> {
  const query = parseListQuery(req, res);
  if (!query) return;
  res.json(
    await listDonationRequests(
      query.page,
      query.limit,
      query.status,
      req.user!.email,
    ),
  );
}

export async function getRequests(req: Request, res: Response): Promise<void> {
  const query = parseListQuery(req, res);
  if (!query) return;
  res.json(await listDonationRequests(query.page, query.limit, query.status));
}

export async function getRequest(req: Request, res: Response): Promise<void> {
  const id = validateId(req, res);
  if (!id) return;
  const request = await getDonationRequest(id);
  if (!request) {
    res.status(404).json({ message: "Donation request not found" });
    return;
  }
  if (
    request.requesterEmail !== req.user!.email &&
    req.user!.role !== "admin" &&
    req.user!.role !== "volunteer"
  ) {
    res.status(403).json({
      message: "Only the requester, an admin, or a volunteer can view this request",
    });
    return;
  }
  res.json(request);
}

export async function patchRequest(req: Request, res: Response): Promise<void> {
  const id = validateId(req, res);
  if (!id) return;
  if (req.user!.role === "volunteer") {
    res.status(403).json({ message: "Volunteers can only change request status" });
    return;
  }
  if (!isRecord(req.body)) {
    res.status(400).json({ message: "Request body must be an object" });
    return;
  }

  const validation = validateRequestFields(req.body, false);
  if (!validation.updates) {
    res.status(400).json({ message: validation.message });
    return;
  }

  const existing = await getDonationRequest(id);
  if (!existing) {
    res.status(404).json({ message: "Donation request not found" });
    return;
  }
  if (
    existing.requesterEmail !== req.user!.email &&
    req.user!.role !== "admin"
  ) {
    res.status(403).json({ message: "Only the requester or an admin can edit this request" });
    return;
  }

  const request = await updateDonationRequest(id, validation.updates);
  if (!request) {
    res.status(404).json({ message: "Donation request not found" });
    return;
  }
  res.json(request);
}

export async function patchRequestStatus(
  req: Request,
  res: Response,
): Promise<void> {
  const id = validateId(req, res);
  if (!id) return;
  if (!isRecord(req.body) || Object.keys(req.body).length !== 1) {
    res.status(400).json({ message: "Request body must contain only status" });
    return;
  }
  if (typeof req.body.status !== "string" || !statusSet.has(req.body.status)) {
    res.status(400).json({
      message: "status must be pending, inprogress, done, or canceled",
    });
    return;
  }

  const existing = await getDonationRequest(id);
  if (!existing) {
    res.status(404).json({ message: "Donation request not found" });
    return;
  }

  const status = req.body.status as DonationRequestStatus;
  const privileged = req.user!.role === "admin" || req.user!.role === "volunteer";
  const isOwner = existing.requesterEmail === req.user!.email;
  if (!privileged && !isOwner) {
    res.status(403).json({ message: "Only the requester, an admin, or a volunteer can change status" });
    return;
  }

  const validTransition = privileged
    ? (existing.status === "pending" &&
        (status === "inprogress" || status === "canceled")) ||
      (existing.status === "inprogress" &&
        (status === "done" || status === "canceled"))
    : existing.status === "inprogress" &&
      (status === "done" || status === "canceled");
  if (!validTransition) {
    res.status(400).json({ message: `Cannot change status from ${existing.status} to ${status}` });
    return;
  }

  const updated = await updateDonationRequestStatus(id, existing.status, status);
  if (!updated) {
    const current = await getDonationRequest(id);
    if (!current) {
      res.status(404).json({ message: "Donation request not found" });
      return;
    }
    res.status(400).json({ message: "Donation request status changed; retry the update" });
    return;
  }

  const request = await getDonationRequest(id);
  if (!request) {
    res.status(404).json({ message: "Donation request not found" });
    return;
  }
  res.json(request);
}

export async function removeRequest(req: Request, res: Response): Promise<void> {
  const id = validateId(req, res);
  if (!id) return;
  const existing = await getDonationRequest(id);
  if (!existing) {
    res.status(404).json({ message: "Donation request not found" });
    return;
  }
  if (
    existing.requesterEmail !== req.user!.email &&
    req.user!.role !== "admin"
  ) {
    res.status(403).json({ message: "Only the requester or an admin can delete this request" });
    return;
  }
  if (!(await deleteDonationRequest(id))) {
    res.status(404).json({ message: "Donation request not found" });
    return;
  }
  res.json({ message: "Donation request deleted" });
}

export async function donate(req: Request, res: Response): Promise<void> {
  const id = validateId(req, res);
  if (!id) return;
  const existing = await getDonationRequest(id);
  if (!existing) {
    res.status(404).json({ message: "Donation request not found" });
    return;
  }
  if (existing.requesterEmail === req.user!.email) {
    res.status(400).json({ message: "You cannot donate to your own request" });
    return;
  }
  if (existing.status !== "pending") {
    res.status(400).json({ message: "Only pending requests can be donated to" });
    return;
  }

  const updated = await donateToRequest(id, req.user!.name, req.user!.email);
  if (!updated) {
    const current = await getDonationRequest(id);
    if (!current) {
      res.status(404).json({ message: "Donation request not found" });
      return;
    }
    res.status(400).json({ message: "Only pending requests can be donated to" });
    return;
  }

  const request = await getDonationRequest(id);
  if (!request) {
    res.status(404).json({ message: "Donation request not found" });
    return;
  }
  res.json(request);
}
