import { type Request, type Response } from "express";
import bcrypt from "bcrypt";
import { signinSchema, signupSchema } from "../types/auth.schema";
import { prisma } from "../db";
import { setAuthCookie } from "../utils/cookies";
import { startSession } from "../services/session.service";
import { mapPrismaAuthError, TAKEN_MESSAGE } from "./auth-errors";

/** Same text for an unknown email, a wrong password, and a GitHub-only account. */
const INVALID_LOGIN_MESSAGE = "Invalid email or password";

/**
 * bcrypt takes about the same time on any hash. Comparing against this one when the
 * account is missing keeps "no such email" from answering faster than "wrong password".
 */
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export async function signup(req: Request, res: Response) {
    const parsedBody = signupSchema.safeParse(req.body);

    if (!parsedBody.success) {
        res.status(400).json({
            // The first problem, in words the form can show as it is.
            message: parsedBody.error.issues[0]?.message ?? "validation error",
            issues: parsedBody.error.issues,
        });
        return;
    }

    const { username, email, password } = parsedBody.data;

    // Hash before looking anything up, so a taken email costs the same time as a free one.
    const hashedPassword = await bcrypt.hash(password, 10);

    try {
        // The unique index is case sensitive. Check case-insensitively so Bob@x.com
        // and bob@x.com cannot both exist.
        const existing = await prisma.user.findFirst({
            where: {
                OR: [
                    { email: { equals: email, mode: "insensitive" } },
                    { username: { equals: username, mode: "insensitive" } },
                ],
            },
            select: { id: true },
        });

        if (existing) {
            res.status(409).json({ message: TAKEN_MESSAGE });
            return;
        }

        const user = await prisma.user.create({
            data: {
                email: email,
                hashedPassword: hashedPassword,
                username: username,
            },
        });

        const BearerToken = await startSession(user.id, req.get("user-agent"));

        setAuthCookie(res, BearerToken);
        res.status(201).json({
            message: "User Created",
            username,
        });
    } catch (e) {
        console.error(e);
        const { status, message } = mapPrismaAuthError(e);
        res.status(status).json({ message });
        return;
    }
}

export async function signin(req: Request, res: Response) {
    const parsedBody = signinSchema.safeParse(req.body);

    if (!parsedBody.success) {
        res.status(400).json({
            message: parsedBody.error.issues[0]?.message ?? "validation error",
            issues: parsedBody.error.issues,
        });
        return;
    }

    const { email, password } = parsedBody.data;

    try {
        // Accounts made before emails were lowercased may be stored with capitals.
        const user = await prisma.user.findFirst({
            where: { email: { equals: email, mode: "insensitive" } },
        });

        // Always run one bcrypt comparison, whether or not the account exists and
        // whether or not it has a password (GitHub-only accounts do not).
        const passwordMatches = await bcrypt.compare(password, user?.hashedPassword ?? DUMMY_HASH);

        if (!user || !user.hashedPassword || !passwordMatches) {
            res.status(401).json({ message: INVALID_LOGIN_MESSAGE });
            return;
        }

        const BearerToken = await startSession(user.id, req.get("user-agent"));

        setAuthCookie(res, BearerToken);
        res.status(200).json({
            username: user.username,
        });
    } catch (e) {
        console.error(e);
        const { status, message } = mapPrismaAuthError(e);
        res.status(status).json({ message });
        return;
    }
}
