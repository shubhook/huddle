import { type Request, type Response } from "express";
import * as arctic from "arctic";
import { timingSafeEqual } from "node:crypto";
import { github } from "../utils/oauth";
import type { GithubUser, GitHubEmail } from "../types/oauth.types";
import { crossSiteSameSite, setAuthCookie } from "../utils/cookies";
import { env } from "../utils/env";
import { startSession } from "../services/session.service";
import { resolveGithubUser } from "../services/github-identity";

const GITHUB_STATE_COOKIE = "github_oauth_state";
const GITHUB_STATE_TTL_MS = 10 * 60 * 1000;

// Shared by setting and clearing, so the clear matches the SameSite the cookie was set with.
// The OAuth callback is a cross-site redirect from GitHub, hence the cross-site policy.
const githubStateCookieOptions = {
    httpOnly: true,
    sameSite: crossSiteSameSite,
    path: "/",
    secure: env.cookieSecure,
};

const safeEqual = (a: string, b: string) => {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
};

export async function initiateGithubAuth(req: Request, res: Response) {
    if (!github) {
        res.status(503).json({ message: "GitHub OAuth is not configured" });
        return;
    }

    const state = arctic.generateState();

    // read:user is read-only. The old "user" scope also let this app edit the GitHub profile.
    const scope = ["read:user", "user:email"];
    const url = github.createAuthorizationURL(state, scope);

    res.cookie(GITHUB_STATE_COOKIE, state, {
        ...githubStateCookieOptions,
        maxAge: GITHUB_STATE_TTL_MS,
    });
    res.redirect(url.toString());
}

/** Where the browser lands after GitHub. Errors become a code in the hash, never a stack trace. */
function webUrl(path: string) {
    const webOrigin = env.clientOrigins[0] ?? "http://localhost:3008";
    return `${webOrigin}/#${path}`;
}

export async function handleGithubCallback(req: Request, res: Response) {
    if (!github) {
        res.status(503).json({ message: "GitHub OAuth is not configured" });
        return;
    }

    const failWith = (code: string) => {
        res.redirect(webUrl(`/signin/${code}`));
    };

    const { code, state, error } = req.query;
    const storedState = req.cookies?.[GITHUB_STATE_COOKIE];

    // The state is single use, so it goes whether this attempt works or not.
    res.clearCookie(GITHUB_STATE_COOKIE, githubStateCookieOptions);

    if (typeof error === "string") {
        failWith("github_denied");
        return;
    }

    if (
        typeof code !== "string" ||
        typeof state !== "string" ||
        typeof storedState !== "string" ||
        !safeEqual(state, storedState)
    ) {
        failWith("invalid_state");
        return;
    }

    try {
        const token = await github.validateAuthorizationCode(code);
        const headers = { Authorization: `Bearer ${token.accessToken()}` };

        const userResponse = await fetch("https://api.github.com/user", { headers });
        if (!userResponse.ok) throw new Error(`GitHub /user returned ${userResponse.status}`);
        const githubUser = (await userResponse.json()) as GithubUser;

        // Always read the email list. The profile email can be unverified, this one says which are not.
        const emailResponse = await fetch("https://api.github.com/user/emails", { headers });
        if (!emailResponse.ok) throw new Error(`GitHub /user/emails returned ${emailResponse.status}`);
        const emails = (await emailResponse.json()) as GitHubEmail[];
        const primary = emails.find((entry) => entry.primary && entry.verified);

        if (!primary) {
            failWith("no_verified_email");
            return;
        }

        const resolved = await resolveGithubUser({
            githubId: String(githubUser.id),
            login: githubUser.login,
            email: primary.email,
        });

        if ("conflict" in resolved) {
            failWith("email_in_use");
            return;
        }

        const sessionToken = await startSession(resolved.user.id, req.get("user-agent"));

        setAuthCookie(res, sessionToken);
        res.redirect(webUrl("/app"));
    } catch (e) {
        console.error(e);
        failWith("github_failed");
    }
}
