import { Router } from "express";
import { requireActive } from "../../middlewares/requireActive";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { verifyRole } from "../../middlewares/verifyRole";
import {
  createRequest,
  donate,
  getMyRequests,
  getPublicRequests,
  getRequest,
  getRequests,
  patchRequest,
  patchRequestStatus,
  removeRequest,
} from "./donationRequests.controller";

const donationRequestsRouter = Router();

donationRequestsRouter.post("/", verifyJWT, requireActive, createRequest);
donationRequestsRouter.get("/public", getPublicRequests);
donationRequestsRouter.get("/mine", verifyJWT, getMyRequests);
donationRequestsRouter.get("/", verifyJWT, verifyRole("admin", "volunteer"), getRequests);
donationRequestsRouter.get("/:id", verifyJWT, getRequest);
donationRequestsRouter.patch("/:id/status", verifyJWT, patchRequestStatus);
donationRequestsRouter.patch("/:id", verifyJWT, requireActive, patchRequest);
donationRequestsRouter.delete("/:id", verifyJWT, requireActive, removeRequest);
donationRequestsRouter.post("/:id/donate", verifyJWT, requireActive, donate);

export default donationRequestsRouter;
