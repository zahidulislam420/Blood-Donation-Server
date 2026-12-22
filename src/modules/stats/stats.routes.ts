import { Router } from "express";
import { requireActive } from "../../middlewares/requireActive";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { verifyRole } from "../../middlewares/verifyRole";
import { getStatsChart, getStatsSummary } from "./stats.controller";

const statsRouter = Router();

statsRouter.get(
  "/",
  verifyJWT,
  requireActive,
  verifyRole("admin", "volunteer"),
  getStatsSummary,
);
statsRouter.get(
  "/chart",
  verifyJWT,
  requireActive,
  verifyRole("admin", "volunteer"),
  getStatsChart,
);

export default statsRouter;
