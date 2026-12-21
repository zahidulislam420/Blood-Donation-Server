import { Request, Response } from "express";
import { DonorSearchFilters, searchDonors } from "./donors.service";

const bloodGroups = new Set([
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
]);

function parseFilter(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") return null;
  return value.trim();
}

export async function getDonors(req: Request, res: Response): Promise<void> {
  const bloodGroup = parseFilter(req.query.bloodGroup);
  const district = parseFilter(req.query.district);
  const upazila = parseFilter(req.query.upazila);

  if (bloodGroup === null || district === null || upazila === null) {
    res.status(400).json({ message: "Search filters must be strings" });
    return;
  }
  if (bloodGroup !== undefined && !bloodGroups.has(bloodGroup)) {
    res.status(400).json({ message: "Invalid bloodGroup" });
    return;
  }

  const filters: DonorSearchFilters = {};
  if (bloodGroup) filters.bloodGroup = bloodGroup;
  if (district) filters.district = district;
  if (upazila) filters.upazila = upazila;

  if (Object.keys(filters).length === 0) {
    res.status(400).json({ message: "Provide at least one search filter" });
    return;
  }

  res.json(await searchDonors(filters));
}
