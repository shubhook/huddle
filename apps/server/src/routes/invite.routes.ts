import { Router } from "express";
import { asyncHandler } from "../utils/async-handler";
import { byIp, MINUTE, rateLimit } from "../utils/rate-limit";
import { previewInvite } from "../controllers/invite.controller";

export const inviteRouter = Router();

// Open to anyone with the link. Tokens are random UUIDs, and the limit stops anyone trying them at speed.
inviteRouter.get(
    '/invites/:token',
    rateLimit({ name: "invite-preview-ip", windowMs: MINUTE, max: 60, key: byIp }),
    asyncHandler(previewInvite),
);
