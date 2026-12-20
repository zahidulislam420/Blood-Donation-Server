import { connectToDatabase } from "../../config/database";

export type StatsRange = "daily" | "weekly" | "monthly";

type StatsPeriod = {
  start: Date;
  end: Date;
  unit: "day" | "week" | "month";
  count: number;
};

function getPeriodRange(range: StatsRange, now: Date): StatsPeriod {
  const utcDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  if (range === "daily") {
    const start = new Date(utcDay);
    start.setUTCDate(start.getUTCDate() - 6);
    const end = new Date(utcDay);
    end.setUTCDate(end.getUTCDate() + 1);
    return { start, end, unit: "day", count: 7 };
  }

  if (range === "weekly") {
    const currentWeek = new Date(utcDay);
    currentWeek.setUTCDate(
      currentWeek.getUTCDate() - ((currentWeek.getUTCDay() + 6) % 7),
    );
    const start = new Date(currentWeek);
    start.setUTCDate(start.getUTCDate() - 7 * 7);
    const end = new Date(currentWeek);
    end.setUTCDate(end.getUTCDate() + 7);
    return { start, end, unit: "week", count: 8 };
  }

  const currentMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  const start = new Date(currentMonth);
  start.setUTCMonth(start.getUTCMonth() - 5);
  const end = new Date(currentMonth);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end, unit: "month", count: 6 };
}

function getPeriodDate(start: Date, index: number, unit: StatsPeriod["unit"]): Date {
  const date = new Date(start);
  if (unit === "day") date.setUTCDate(date.getUTCDate() + index);
  else if (unit === "week") date.setUTCDate(date.getUTCDate() + index * 7);
  else date.setUTCMonth(date.getUTCMonth() + index);
  return date;
}

function formatPeriodLabel(date: Date, unit: StatsPeriod["unit"]): string {
  if (unit === "month") {
    return date.toLocaleString("en-US", {
      month: "short",
      timeZone: "UTC",
      year: "numeric",
    });
  }

  return date.toISOString().slice(0, 10);
}

export async function getStats(): Promise<{
  totalUsers: number;
  totalFunding: number;
  totalRequests: number;
}> {
  const database = await connectToDatabase();
  const users = database.collection("user");
  const requests = database.collection("donationRequests");
  const fundingExists = await database
    .listCollections({ name: "funding" }, { nameOnly: true })
    .hasNext();

  const [totalUsers, totalRequests, fundingTotals] = await Promise.all([
    users.countDocuments({ role: "donor" }),
    requests.countDocuments(),
    fundingExists
      ? database
          .collection("funding")
          .aggregate<{ total: number }>([
            { $group: { _id: null, total: { $sum: "$amount" } } },
          ])
          .toArray()
      : Promise.resolve([] as { total: number }[]),
  ]);

  return {
    totalUsers,
    totalFunding: fundingTotals[0]?.total ?? 0,
    totalRequests,
  };
}

export async function getRequestChart(
  range: StatsRange,
): Promise<{ label: string; count: number }[]> {
  const database = await connectToDatabase();
  const { start, end, unit, count } = getPeriodRange(range, new Date());
  const groups = await database
    .collection("donationRequests")
    .aggregate<{ _id: Date; count: number }>([
      {
        $set: {
          _statsCreatedAt: {
            $convert: {
              input: "$createdAt",
              to: "date",
              onError: null,
              onNull: null,
            },
          },
        },
      },
      {
        $match: {
          _statsCreatedAt: { $gte: start, $lt: end },
        },
      },
      {
        $group: {
          _id: {
            $dateTrunc: {
              date: "$_statsCreatedAt",
              unit,
              ...(unit === "week" ? { startOfWeek: "monday" } : {}),
            },
          },
          count: { $sum: 1 },
        },
      },
    ])
    .toArray();

  const countsByDate = new Map(
    groups.map(({ _id, count: periodCount }) => [
      new Date(_id).toISOString(),
      periodCount,
    ]),
  );

  return Array.from({ length: count }, (_, index) => {
    const date = getPeriodDate(start, index, unit);
    return {
      label: formatPeriodLabel(date, unit),
      count: countsByDate.get(date.toISOString()) ?? 0,
    };
  });
}
