import type { Request, Response, NextFunction } from "express"
import { AUTH_COOKIE } from "./cookies";
import { isTokenError, verifyToken, type VerifiedToken } from "./token";
import { findActiveSession } from "../services/session.service";

export type { tokenPayload } from "./token";

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
    const token = req.cookies[AUTH_COOKIE] as string;

    if(token == undefined || token == "") {
        res.status(401).json({
            message: "<Missing Token>"
        });
        return;
    }

    let decoded: VerifiedToken;
    try {
        decoded = verifyToken(token);
    } catch(err) {
        if (!isTokenError(err)) console.error(err);
        res.status(401).json({
            message: "Unauthorised Endpoint"
        });
        return;
    }

    try {
        // A signed token is not enough. Logout and revocation work by ending the session row.
        const session = await findActiveSession(decoded);

        if (!session) {
            res.status(401).json({
                message: "Session ended, sign in again"
            });
            return;
        }

        req.userId = session.userId;
        req.sessionId = session.id;
        req.isGuest = session.user.isGuest;
        next();
    } catch(err) {
        console.error(err);
        res.status(503).json({
            message: "Could not verify your session. Try again."
        });
    }
}

/**
 * Use after requireAuth. Guests belong to one workspace and have no account, so they
 * cannot create workspaces, join others, or upload a picture.
 *
 * Reads req.isGuest, which requireAuth loaded with the session, so this makes no query.
 */
export function rejectGuests(req: Request, res: Response, next: NextFunction) {
    if (typeof req.isGuest !== "boolean") {
        // Mounted without requireAuth in front. Fail closed rather than let the request through.
        console.error("rejectGuests ran before requireAuth set req.isGuest");
        res.status(503).json({ message: "Could not verify your account. Try again." });
        return;
    }
    if (req.isGuest) {
        res.status(403).json({ code: "guest", message: "Guests can't do that. Create an account first." });
        return;
    }
    next();
}
