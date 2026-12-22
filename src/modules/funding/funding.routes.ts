import { Router } from "express";
import { requireActive } from "../../middlewares/requireActive";
import { verifyJWT } from "../../middlewares/verifyJWT";
import {
  checkout,
  getFunding,
  paymentCancel,
  paymentFail,
  paymentSuccess,
} from "./funding.controller";

const fundingRouter = Router();

fundingRouter.post("/checkout", verifyJWT, requireActive, checkout);
fundingRouter.post("/success", paymentSuccess);
fundingRouter.post("/fail", paymentFail);
fundingRouter.post("/cancel", paymentCancel);
fundingRouter.get("/", verifyJWT, requireActive, getFunding);

export default fundingRouter;
