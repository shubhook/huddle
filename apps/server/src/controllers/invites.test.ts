import { afterAll, beforeAll, expect, test } from "bun:test";
import { call, cleanup, makeUser, prisma, startServer, trackWorkspace, type TestServer, type TestUser } from "../test/harness";

let server: TestServer;

beforeAll(async () => {
    server = await startServer();
});

afterAll(async () => {
    await cleanup();
    await server.stop();
});

async function workspaceWithInvite(owner: TestUser, expiresIn = "never") {
    const created = await call<{ workspaceId: string; expiresAt: string | null }>(server, "/workspaces", {
        method: "POST",
        cookie: owner.cookie,
        body: { name: "Studio", expiresIn },
    });
    trackWorkspace(created.body.workspaceId);
    const invite = await call<{ token: string; inviteId: string; expiresAt: string }>(
        server,
        `/workspaces/${created.body.workspaceId}/invite`,
        { method: "POST", cookie: owner.cookie },
    );
    return { workspaceId: created.body.workspaceId, workspaceExpiresAt: created.body.expiresAt, ...invite.body };
}

/** Status and raw body text for both ways of using a link: the preview and the join. */
async function useLink(token: string, joiner: TestUser) {
    const preview = await fetch(`${server.baseUrl}/invites/${encodeURIComponent(token)}`);
    const join = await fetch(`${server.baseUrl}/workspaces/join/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { Cookie: joiner.cookie, Origin: "http://localhost:3008" },
    });
    return {
        preview: { status: preview.status, body: await preview.text() },
        join: { status: join.status, body: await join.text() },
    };
}

test("a live invite previews the workspace name without an account", async () => {
    const owner = await makeUser();
    const { token, workspaceId } = await workspaceWithInvite(owner, "24h");

    const res = await fetch(`${server.baseUrl}/invites/${token}`);
    const body = (await res.json()) as { workspaceId: string; workspaceName: string; expiresAt: string | null };

    expect(res.status).toBe(200);
    expect(body.workspaceId).toBe(workspaceId);
    expect(body.workspaceName).toBe("Studio");
    expect(body.expiresAt).not.toBeNull();
});

test("unknown, revoked, expired and ended links all get the identical answer", async () => {
    const owner = await makeUser();
    const joiner = await makeUser();

    const revoked = await workspaceWithInvite(owner);
    await call(server, `/workspaces/${revoked.workspaceId}/invites/${revoked.inviteId}`, {
        method: "DELETE",
        cookie: owner.cookie,
    });

    const expiredInvite = await workspaceWithInvite(owner);
    await prisma.workspaceInvites.update({
        where: { id: expiredInvite.inviteId },
        data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const ended = await workspaceWithInvite(owner);
    await call(server, `/workspaces/${ended.workspaceId}`, { method: "DELETE", cookie: owner.cookie });

    // Past its expiry, but the sweep has not run yet.
    const expiredWorkspace = await workspaceWithInvite(owner, "1h");
    await prisma.workspace.update({
        where: { id: expiredWorkspace.workspaceId },
        data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const results = await Promise.all([
        useLink(crypto.randomUUID(), joiner),
        useLink(revoked.token, joiner),
        useLink(expiredInvite.token, joiner),
        useLink(ended.token, joiner),
        useLink(expiredWorkspace.token, joiner),
        useLink("x".repeat(500), joiner),
    ]);

    const expected = {
        status: 404,
        body: JSON.stringify({ status: "gone", message: "This huddle has ended or never existed." }),
    };
    for (const result of results) {
        expect(result.preview).toEqual(expected);
        expect(result.join).toEqual(expected);
    }

    // Nobody got in through any of them.
    expect(await prisma.workspaceMember.count({ where: { userId: joiner.id } })).toBe(0);
});

test("a live invite still lets a signed-in user join", async () => {
    const owner = await makeUser();
    const joiner = await makeUser();
    const { token, workspaceId } = await workspaceWithInvite(owner);

    const res = await call<{ workspaceId: string }>(server, `/workspaces/join/${token}`, {
        method: "POST",
        cookie: joiner.cookie,
    });

    expect(res.status).toBe(201);
    expect(res.body.workspaceId).toBe(workspaceId);
});

test("an invite never outlives its workspace", async () => {
    const owner = await makeUser();
    const { expiresAt, workspaceExpiresAt } = await workspaceWithInvite(owner, "1h");
    expect(expiresAt).toBe(workspaceExpiresAt as string);
});

test("an invite for a workspace without expiry lasts seven days", async () => {
    const owner = await makeUser();
    const before = Date.now();
    const { expiresAt } = await workspaceWithInvite(owner, "never");
    const ms = new Date(expiresAt).getTime() - before;
    expect(ms).toBeGreaterThan(7 * 24 * 60 * 60 * 1000 - 5000);
    expect(ms).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000 + 5000);
});

test("no new invites for a workspace past its expiry", async () => {
    const owner = await makeUser();
    const { workspaceId } = await workspaceWithInvite(owner, "1h");
    await prisma.workspace.update({ where: { id: workspaceId }, data: { expiresAt: new Date(Date.now() - 1000) } });

    const res = await call(server, `/workspaces/${workspaceId}/invite`, { method: "POST", cookie: owner.cookie });
    expect(res.status).toBe(404);
});
