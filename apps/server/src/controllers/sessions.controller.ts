import { type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { AUTH_COOKIE, clearAuthCookie } from "../utils/cookies";
import { isTokenError, verifyToken } from "../utils/token";
import { listActiveSessions, revokeAllSessions, revokeSession } from "../services/session.service";
import { nameFields, publicName } from "../services/names";
import { mapPrismaAuthError } from "./auth-errors";

export async function getCurrentUser(req: Request, res: Response) {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.userId },
            select: { id: true, ...nameFields, email: true, avatarId: true, isGuest: true },
        });

        if (!user) {
            res.status(404).json({ message: "User not found" });
            return;
        }

        // A guest's username is generated and never shown, so it is replaced by the name they picked.
        res.status(200).json({
            user: {
                id: user.id,
                username: publicName(user),
                email: user.email,
                avatarId: user.avatarId,
                isGuest: user.isGuest,
            },
        });
    } catch (e) {
        console.error(e);
        const { status, message } = mapPrismaAuthError(e);
        res.status(status).json({ message });
    }
}

export async function logout(req: Request, res: Response) {
    const token = req.cookies?.[AUTH_COOKIE];

    if (typeof token === "string" && token !== "") {
        try {
            // End the session on the server. Clearing the cookie only removes the
            // browser's copy, so a token that was already copied would keep working.
            // An expired token still names its session, hence ignoreExpiration.
            const payload = verifyToken(token, { ignoreExpiration: true });
            if (payload.sid && payload.userId) {
                await revokeSession(payload.sid, payload.userId);
            }
        } catch (e) {
            // A forged or garbled token has no session to end. Anything else, such as
            // the database being down, means the session is still alive. Say so and
            // keep the cookie, so the user can retry.
            if (!isTokenError(e)) {
                console.error(e);
                res.status(503).json({ message: "Could not end your session. Try again." });
                return;
            }
        }
    }

    clearAuthCookie(res);
    res.status(200).json({ message: "Logged out" });
}

export async function listSessions(req: Request, res: Response) {
    try {
        const sessions = await listActiveSessions(req.userId);

        res.status(200).json({
            sessions: sessions.map((session) => ({
                id: session.id,
                createdAt: session.createdAt,
                expiresAt: session.expiresAt,
                userAgent: session.userAgent,
                current: session.id === req.sessionId,
            })),
        });
    } catch (e) {
        console.error(e);
        const { status, message } = mapPrismaAuthError(e);
        res.status(status).json({ message });
    }
}

export async function revokeOneSession(req: Request, res: Response) {
    const sessionId = req.params.id as string;

    try {
        // Scoped to the caller's own sessions, so another user's id looks like a miss.
        const revoked = await revokeSession(sessionId, req.userId);

        if (!revoked) {
            res.status(404).json({ message: "Session not found" });
            return;
        }

        if (sessionId === req.sessionId) clearAuthCookie(res);
        res.status(200).json({ message: "Session revoked" });
    } catch (e) {
        console.error(e);
        const { status, message } = mapPrismaAuthError(e);
        res.status(status).json({ message });
    }
}

const revokeAllSchema = z.object({ keepCurrent: z.boolean().optional() });

export async function revokeAllUserSessions(req: Request, res: Response) {
    const parsedBody = revokeAllSchema.safeParse(req.body ?? {});

    if (!parsedBody.success) {
        res.status(400).json({ message: "validation error", issues: parsedBody.error.issues });
        return;
    }

    const keepCurrent = parsedBody.data.keepCurrent === true;

    try {
        const revoked = await revokeAllSessions(req.userId, keepCurrent ? req.sessionId : undefined);

        if (!keepCurrent) clearAuthCookie(res);
        res.status(200).json({ message: "Sessions revoked", revoked });
    } catch (e) {
        console.error(e);
        const { status, message } = mapPrismaAuthError(e);
        res.status(status).json({ message });
    }
}
