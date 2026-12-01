import type { Request, Response } from "express";
import { z } from "zod";
import { guestDisplayName } from "@huddle/protocol";
import { findUsableInvite, GONE_BODY } from "../services/invite.service";
import { GuestJoinFailure, joinAsGuest, recoverGuest, replaceGuestCode } from "../services/guest.service";
import { findActiveSession } from "../services/session.service";
import { AUTH_COOKIE, setAuthCookie } from "../utils/cookies";
import { isTokenError, verifyToken } from "../utils/token";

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
    } catch (error) {
        if (!isTokenError(error)) throw error;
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

        const joined = await joinAsGuest(req.params.token, body.data.displayName, req.get("user-agent"));
        setAuthCookie(res, joined.sessionToken);

        res.set("Cache-Control", "no-store").status(201).json({ workspaceId: joined.workspaceId, recoveryCode: joined.recoveryCode });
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

export async function replaceGuestCodeHandler(req: Request, res: Response) {
    const recoveryCode = await replaceGuestCode(req.userId);
    if (!recoveryCode) {
        res.status(403).json({ message: "Only guests can create recovery codes." });
        return;
    }
    res.set("Cache-Control", "no-store").json({ recoveryCode });
}

const recoveryBody = z.object({ code: z.string().regex(/^[A-Za-z0-9_-]{32}$/) });

export async function recoverGuestHandler(req: Request, res: Response) {
    if (await hasActiveSession(req)) {
        res.status(409).json({ message: "Sign out before using a guest recovery code." });
        return;
    }
    const body = recoveryBody.safeParse(req.body);
    const guest = body.success && await recoverGuest(body.data.code, req.get("user-agent"));
    if (!guest) {
        res.status(404).json({ message: "This code is invalid or the huddle has ended." });
        return;
    }
    setAuthCookie(res, guest.token);
    res.set("Cache-Control", "no-store").json({ workspaceId: guest.workspaceId });
}
