import { afterAll, beforeAll, expect, test } from "bun:test";
import { call, cleanup, cookieFrom, makeUser, prisma, startServer, trackUser, type TestServer } from "../test/harness";

let server: TestServer;

beforeAll(async () => {
    server = await startServer();
});

afterAll(async () => {
    await cleanup();
    await server.stop();
});

function credentials() {
    const stamp = crypto.randomUUID().slice(0, 8);
    return { username: `a_${stamp}`, email: `${stamp}@huddle.test`, password: "correct horse" };
}

async function signup(body = credentials()) {
    const res = await call<{ message: string; username?: string }>(server, "/auth/signup", { method: "POST", body });
    if (res.status === 201) {
        const user = await prisma.user.findUniqueOrThrow({ where: { email: body.email }, select: { id: true } });
        trackUser(user.id);
    }
    return { ...res, body: res.body, creds: body };
}

test("signup creates the account, sets the cookie and starts a session", async () => {
    const res = await signup();
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ message: "User Created", username: res.creds.username });

    const me = await call<{ user: Record<string, unknown> }>(server, "/auth/me", { cookie: cookieFrom(res.setCookie) });
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ username: res.creds.username, email: res.creds.email, isGuest: false });
});

test("signup rejects bad input with the first issue and a taken email or username with one message", async () => {
    const invalid = await call<{ message: string }>(server, "/auth/signup", {
        method: "POST",
        body: { ...credentials(), password: "short" },
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.message).toBe("password must be at least 8 characters");

    const first = await signup();
    const sameEmail = await signup({ ...credentials(), email: first.creds.email.toUpperCase() });
    const sameName = await signup({ ...credentials(), username: first.creds.username.toUpperCase() });
    expect(sameEmail.status).toBe(409);
    expect(sameName.status).toBe(409);
    expect(sameEmail.body.message).toBe(sameName.body.message);
});

test("signin accepts the password and gives one answer for every kind of failure", async () => {
    const { creds } = await signup();

    const ok = await call<{ username: string }>(server, "/auth/signin", {
        method: "POST",
        body: { email: creds.email, password: creds.password },
    });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ username: creds.username });
    expect(cookieFrom(ok.setCookie)).toStartWith("jwt_token=");

    const wrong = await call(server, "/auth/signin", { method: "POST", body: { email: creds.email, password: "nope nope" } });
    const unknown = await call(server, "/auth/signin", {
        method: "POST",
        body: { email: "nobody@huddle.test", password: "nope nope" },
    });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
});

test("/auth/me needs a live session", async () => {
    expect((await call(server, "/auth/me")).status).toBe(401);
    expect((await call(server, "/auth/me", { cookie: "jwt_token=garbage" })).status).toBe(401);
});

test("logout revokes the session and clears the cookie, and is safe to repeat", async () => {
    const user = await makeUser();

    const out = await call(server, "/auth/logout", { method: "POST", cookie: user.cookie });
    expect(out.status).toBe(200);
    expect(out.setCookie).toContain("jwt_token=;");
    expect((await call(server, "/auth/me", { cookie: user.cookie })).status).toBe(401);

    expect((await call(server, "/auth/logout", { method: "POST", cookie: user.cookie })).status).toBe(200);
    expect((await call(server, "/auth/logout", { method: "POST" })).status).toBe(200);
});

test("the session list marks the current session, and one session can be revoked", async () => {
    const { creds, setCookie } = await signup();
    const first = cookieFrom(setCookie);
    const second = cookieFrom(
        (await call(server, "/auth/signin", { method: "POST", body: { email: creds.email, password: creds.password } }))
            .setCookie,
    );

    const list = await call<{ sessions: { id: string; current: boolean }[] }>(server, "/auth/sessions", { cookie: first });
    expect(list.status).toBe(200);
    expect(list.body.sessions).toHaveLength(2);
    const current = list.body.sessions.filter((session) => session.current);
    expect(current).toHaveLength(1);
    const other = list.body.sessions.find((session) => !session.current)!;

    const revoke = await call(server, `/auth/sessions/${other.id}`, { method: "DELETE", cookie: first });
    expect(revoke.status).toBe(200);
    expect(revoke.setCookie).toBeNull();
    expect((await call(server, "/auth/me", { cookie: second })).status).toBe(401);
    expect((await call(server, "/auth/me", { cookie: first })).status).toBe(200);

    // Already revoked, and another user's session, both look like a miss.
    expect((await call(server, `/auth/sessions/${other.id}`, { method: "DELETE", cookie: first })).status).toBe(404);
    const stranger = await makeUser();
    expect((await call(server, `/auth/sessions/${current[0]!.id}`, { method: "DELETE", cookie: stranger.cookie })).status).toBe(404);

    // Revoking your own current session clears the cookie.
    const self = await call(server, `/auth/sessions/${current[0]!.id}`, { method: "DELETE", cookie: first });
    expect(self.status).toBe(200);
    expect(self.setCookie).toContain("jwt_token=;");
});

test("revoke-all ends every session, or every other one with keepCurrent", async () => {
    const user = await makeUser();
    const { startSession } = await import("../services/session.service");
    const otherToken = await startSession(user.id);

    const keep = await call<{ revoked: number }>(server, "/auth/sessions/revoke-all", {
        method: "POST",
        cookie: user.cookie,
        body: { keepCurrent: true },
    });
    expect(keep.status).toBe(200);
    expect(keep.body.revoked).toBe(1);
    expect(keep.setCookie).toBeNull();
    expect((await call(server, "/auth/me", { cookie: `jwt_token=${otherToken}` })).status).toBe(401);
    expect((await call(server, "/auth/me", { cookie: user.cookie })).status).toBe(200);

    const bad = await call(server, "/auth/sessions/revoke-all", { method: "POST", cookie: user.cookie, body: { keepCurrent: "yes" } });
    expect(bad.status).toBe(400);

    const all = await call<{ revoked: number }>(server, "/auth/sessions/revoke-all", { method: "POST", cookie: user.cookie });
    expect(all.status).toBe(200);
    expect(all.body.revoked).toBe(1);
    expect(all.setCookie).toContain("jwt_token=;");
    expect((await call(server, "/auth/me", { cookie: user.cookie })).status).toBe(401);
});

test("GitHub routes answer 503 when OAuth is not configured", async () => {
    expect((await call(server, "/auth/github")).status).toBe(503);
    expect((await call(server, "/auth/github/callback?code=x&state=y")).status).toBe(503);
});
