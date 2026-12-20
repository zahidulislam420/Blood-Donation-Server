import { Router } from "express";
import { requireActive } from "../../middlewares/requireActive";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { verifyRole } from "../../middlewares/verifyRole";
import {
  getMe,
  getUsers,
  patchMe,
  patchUserRole,
  patchUserStatus,
} from "./users.controller";

const usersRouter = Router();

usersRouter.get("/me", verifyJWT, getMe);
usersRouter.patch("/me", verifyJWT, requireActive, patchMe);
usersRouter.get("/", verifyJWT, verifyRole("admin"), getUsers);
usersRouter.patch("/:id/status", verifyJWT, verifyRole("admin"), patchUserStatus);
usersRouter.patch("/:id/role", verifyJWT, verifyRole("admin"), patchUserRole);

export default usersRouter;
