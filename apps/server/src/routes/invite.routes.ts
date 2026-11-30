import { Router } from "express";
import { asyncHandler } from "../utils/async-handler";
import { byIp, HOUR, MINUTE, rateLimit } from "../utils/rate-limit";
import { joinAsGuestHandler, previewInvite } from "../controllers/invite.controller";

export const inviteRouter = Router();

// Open to anyone with the link. Tokens are random UUIDs, and the limit stops anyone trying them at speed.
inviteRouter.get(
    '/invites/:token',
    rateLimit({ name: "invite-preview-ip", windowMs: MINUTE, max: 60, key: byIp }),
    asyncHandler(previewInvite),
);

// Every guest is a new user row, so keep the rate low enough that nobody can mass-produce them.
inviteRouter.post(
    '/invites/:token/guest',
    rateLimit({ name: "guest-join-ip", windowMs: HOUR, max: 10, key: byIp }),
    asyncHandler(joinAsGuestHandler),
);
