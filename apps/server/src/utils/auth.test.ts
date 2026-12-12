import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { NextFunction, Request, Response } from "express";
import sharp from "sharp";
import {
    call,
    cleanup,
    cookieFrom,
    makeUser,
    ORIGIN,
    startServer,
    trackWorkspace,
    type TestServer,
    type TestUser,
} from "../test/harness";
import { rejectGuests } from "./auth";

/** Runs rejectGuests on a bare request and reports what it did. No database is involved. */
function runRejectGuests(isGuest: unknown) {
    const outcome = { status: 0, body: undefined as unknown, next: false };
    const res = {
        status(code: number) {
            outcome.status = code;
            return this;
        },
        json(body: unknown) {
            outcome.body = body;
            return this;
        },
    } as unknown as Response;
    const req = { isGuest } as unknown as Request;
    const next: NextFunction = () => {
        outcome.next = true;
    };
    rejectGuests(req, res, next);
    return outcome;
}

describe("rejectGuests reads req.isGuest", () => {
    test("a guest gets 403 with the guest code", () => {
        const outcome = runRejectGuests(true);
        expect(outcome.next).toBe(false);
        expect(outcome.status).toBe(403);
        expect(outcome.body).toMatchObject({ code: "guest" });
    });

    test("a registered user passes through", () => {
        const outcome = runRejectGuests(false);
        expect(outcome.next).toBe(true);
        expect(outcome.status).toBe(0);
    });

    test("without requireAuth in front it fails closed", () => {
        const outcome = runRejectGuests(undefined);
        expect(outcome.next).toBe(false);
        expect(outcome.status).toBe(503);
    });
});

describe("guest-blocked routes", () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startServer();
    });

    afterAll(async () => {
        await cleanup();
        await server.stop();
    });

    async function workspaceWithInvite(owner: TestUser) {
        const created = await call<{ workspaceId: string }>(server, "/workspaces", {
            method: "POST",
            cookie: owner.cookie,
            body: { name: "Guest check", expiresIn: "24h" },
        });
        expect(created.status).toBe(201);
        trackWorkspace(created.body.workspaceId);
        const invite = await call<{ token: string }>(server, `/workspaces/${created.body.workspaceId}/invite`, {
            method: "POST",
            cookie: owner.cookie,
        });
        return invite.body.token;
    }

    function putAvatar(cookie: string, body: Uint8Array) {
        return fetch(`${server.baseUrl}/users/me/avatar`, {
            method: "PUT",
            headers: { Cookie: cookie, Origin: ORIGIN, "Content-Type": "image/png" },
            body,
        });
    }

    const png = () =>
        sharp({ create: { width: 8, height: 8, channels: 3, background: "#3366ff" } }).png().toBuffer();

    test("a guest gets 403 on each one and a registered user does not", async () => {
        const owner = await makeUser();
        const guestInvite = await workspaceWithInvite(owner);
        const joinable = await workspaceWithInvite(owner);

        const joined = await call(server, `/invites/${guestInvite}/guest`, {
            method: "POST",
            body: { displayName: "Quinn" },
        });
        expect(joined.status).toBe(201);
        const guest = cookieFrom(joined.setCookie);
        const member = await makeUser();
        const image = await png();

        const guestCreate = await call(server, "/workspaces", {
            method: "POST",
            cookie: guest,
            body: { name: "mine", expiresIn: "24h" },
        });
        expect(guestCreate.status).toBe(403);
        expect(guestCreate.body).toMatchObject({ code: "guest" });
        expect((await call(server, `/workspaces/join/${joinable}`, { method: "POST", cookie: guest })).status).toBe(403);
        expect((await putAvatar(guest, image)).status).toBe(403);

        const memberCreate = await call<{ workspaceId: string }>(server, "/workspaces", {
            method: "POST",
            cookie: member.cookie,
            body: { name: "mine", expiresIn: "24h" },
        });
        expect(memberCreate.status).toBe(201);
        trackWorkspace(memberCreate.body.workspaceId);
        expect((await call(server, `/workspaces/join/${joinable}`, { method: "POST", cookie: member.cookie })).status).toBe(201);
        expect((await putAvatar(member.cookie, image)).status).toBe(200);
    });
});
