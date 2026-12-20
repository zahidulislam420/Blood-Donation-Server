import { Request, Response } from "express";
import { getRequestChart, getStats, StatsRange } from "./stats.service";

export async function getStatsSummary(
  _req: Request,
  res: Response,
): Promise<void> {
  res.json(await getStats());
}

export async function getStatsChart(
  req: Request,
  res: Response,
): Promise<void> {
  const requestedRange = req.query.range;
  const range: StatsRange =
    requestedRange === "weekly" || requestedRange === "monthly"
      ? requestedRange
      : "daily";

  res.json(await getRequestChart(range));
}
