import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { verifyRole } from "../../middlewares/verifyRole";
import { getStatsChart, getStatsSummary } from "./stats.controller";

const statsRouter = Router();

statsRouter.get("/", verifyJWT, verifyRole("admin", "volunteer"), getStatsSummary);
statsRouter.get(
  "/chart",
  verifyJWT,
  verifyRole("admin", "volunteer"),
  getStatsChart,
);

export default statsRouter;
