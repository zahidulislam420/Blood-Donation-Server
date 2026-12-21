import { Router } from "express";
import { getDonors } from "./donors.controller";

const donorsRouter = Router();

donorsRouter.get("/search", getDonors);

export default donorsRouter;
