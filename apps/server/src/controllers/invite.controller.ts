import type { Request, Response } from "express";
import { z } from "zod";
import { guestDisplayName } from "@huddle/protocol";
import { findUsableInvite, GONE_BODY } from "../services/invite.service";
import { GuestJoinFailure, joinAsGuest } from "../services/guest.service";
import { findActiveSession, startSession } from "../services/session.service";
import { AUTH_COOKIE, setAuthCookie } from "../utils/cookies";
import { verifyToken } from "../utils/token";

/**
 * What an invite link opens, for the join screen. Needs no account: anyone holding the
 * link may join, so showing them the workspace name gives away nothing new.
 */
export async function previewInvite(req: Request, res: Response) {
    try {
        const invite = await findUsableInvite(req.params.token);
        if (!invite) {
            res.status(404).json(GONE_BODY);
            return;
        }

        res.status(200).json({
            // Anyone with the link can join and learn the id anyway. The client uses it to
            // send an existing member straight in instead of asking them to join again.
            workspaceId: invite.workspace.id,
            workspaceName: invite.workspace.name,
            channelName: null,
            expiresAt: invite.workspace.expiresAt,
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: "Could not read that invite. Please try again." });
    }
}

const guestJoinBody = z.object({ displayName: guestDisplayName });

/** True when the request already carries a live session, guest or registered. */
async function hasActiveSession(req: Request): Promise<boolean> {
    const token = req.cookies?.[AUTH_COOKIE];
    if (typeof token !== "string" || token === "") return false;
    try {
        return (await findActiveSession(verifyToken(token))) !== null;
    } catch {
        return false;
    }
}

/**
 * Joins the invite's workspace as a guest: no account, just a display name. Sets the
 * same session cookie a sign-in would, so the rest of the app treats the guest like any
 * member. A browser that is already signed in must sign out first, so a join can never
 * silently replace someone's account session.
 */
export async function joinAsGuestHandler(req: Request, res: Response) {
    const body = guestJoinBody.safeParse(req.body);
    if (!body.success) {
        res.status(400).json({ code: "invalid_name", message: body.error.issues[0]?.message ?? "Invalid name" });
        return;
    }

    try {
        if (await hasActiveSession(req)) {
            res.status(409).json({ code: "signed_in", message: "You are already signed in. Sign out to join as a guest." });
            return;
        }

        const joined = await joinAsGuest(req.params.token, body.data.displayName);
        const token = await startSession(joined.userId, req.get("user-agent"));
        setAuthCookie(res, token);

        res.status(201).json({ workspaceId: joined.workspaceId, channelId: null });
    } catch (e) {
        if (e instanceof GuestJoinFailure) {
            if (e.code === "gone") res.status(404).json(GONE_BODY);
            else res.status(409).json({ code: e.code, message: e.message });
            return;
        }
        console.error(e);
        res.status(500).json({ message: "Could not join. Please try again." });
    }
}
