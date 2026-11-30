import type { Request, Response, NextFunction } from "express"
import { AUTH_COOKIE } from "./cookies";
import { isTokenError, verifyToken, type VerifiedToken } from "./token";
import { findActiveSession } from "../services/session.service";
import { prisma } from "../db";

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
 */
export async function rejectGuests(req: Request, res: Response, next: NextFunction) {
    try {
        const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { isGuest: true } });
        if (user?.isGuest) {
            res.status(403).json({ code: "guest", message: "Guests can't do that. Create an account first." });
            return;
        }
        next();
    } catch (err) {
        console.error(err);
        res.status(503).json({ message: "Could not verify your account. Try again." });
    }
}
