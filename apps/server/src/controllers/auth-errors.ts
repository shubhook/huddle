/** Error mapping shared by the password and session controllers. */

/**
 * One message for a taken email and a taken username, so the response does not say which
 * of them exists. Without email verification the signup response still tells an attacker
 * that the pair is taken, which is why signup is also rate limited.
 */
export const TAKEN_MESSAGE = "That email or username is already taken.";

/** Map Prisma / DB failures to HTTP status + client-safe message. */
export function mapPrismaAuthError(e: unknown): { status: number; message: string } {
    const err = e as { code?: string; errorCode?: string; message?: string };
    const code = err.code ?? err.errorCode;

    if (
        code === "P1000" ||
        code === "P1001" ||
        code === "P1017" ||
        /Can't reach database|Authentication failed against database server|ECONNREFUSED/i.test(
            err.message ?? "",
        )
    ) {
        return {
            status: 503,
            message:
                "Database unavailable (check DATABASE_URL / Postgres credentials).",
        };
    }

    if (code === "P2002") {
        return { status: 409, message: TAKEN_MESSAGE };
    }

    return { status: 500, message: "Internal server error" };
}
