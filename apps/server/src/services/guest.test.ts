import { afterAll, beforeAll, expect, test } from "bun:test";
import { CLOSE_WORKSPACE_ENDED } from "@huddle/protocol";
import {
    call,
    cleanup,
    cookieFrom,
    makeUser,
    openSocket,
    prisma,
    startServer,
    trackWorkspace,
    type TestServer,
    type TestSocket,
    type TestUser,
} from "../test/harness";

let server: TestServer;
const sockets: TestSocket[] = [];

beforeAll(async () => {
    server = await startServer();
});

afterAll(async () => {
    for (const socket of sockets) socket.close();
    await cleanup();
    await server.stop();
});

async function workspaceWithInvite(owner: TestUser) {
    const created = await call<{ workspaceId: string }>(server, "/workspaces", {
        method: "POST",
        cookie: owner.cookie,
        body: { name: "Open house", expiresIn: "24h" },
    });
    trackWorkspace(created.body.workspaceId);
    const invite = await call<{ token: string }>(server, `/workspaces/${created.body.workspaceId}/invite`, {
        method: "POST",
        cookie: owner.cookie,
    });
    return { workspaceId: created.body.workspaceId, token: invite.body.token };
}

interface Guest {
    status: number;
    body: Record<string, unknown>;
    cookie: string;
}

async function joinAsGuest(token: string, displayName: unknown, cookie?: string): Promise<Guest> {
    const res = await call(server, `/invites/${token}/guest`, { method: "POST", body: { displayName }, cookie });
    return { status: res.status, body: res.body, cookie: res.status === 201 ? cookieFrom(res.setCookie) : "" };
}

test("a guest joins with only a name and can chat", async () => {
    const owner = await makeUser();
    const { workspaceId, token } = await workspaceWithInvite(owner);

    const guest = await joinAsGuest(token, "  Sam  ");
    expect(guest.status).toBe(201);
    expect(guest.body.workspaceId).toBe(workspaceId);

    const me = await call<{ user: Record<string, unknown> }>(server, "/auth/me", { cookie: guest.cookie });
    expect(me.body.user).toMatchObject({ username: "Sam", isGuest: true, email: null });

    const channel = await prisma.channel.findFirstOrThrow({ where: { workspaceId } });
    const sent = await call(server, `/channels/${channel.id}/messages`, {
        method: "POST",
        cookie: guest.cookie,
        body: { content: "hi from a guest" },
    });
    expect(sent.status).toBe(201);

    // Everyone sees the name the guest picked, never the generated username.
    const history = await call<{ batchMessage: { content: string; sender: { username: string } }[] }>(
        server,
        `/channels/${channel.id}/messages`,
        { cookie: owner.cookie },
    );
    expect(history.body.batchMessage[0]).toMatchObject({ content: "hi from a guest", sender: { username: "Sam" } });

    const details = await call<{ data: { members: { username: string; isGuest: boolean }[] } }>(
        server,
        `/channels/${channel.id}`,
        { cookie: owner.cookie },
    );
    expect(details.body.data.members).toContainEqual(expect.objectContaining({ username: "Sam", isGuest: true }));
});

test("a guest's live messages carry the display name", async () => {
    const owner = await makeUser();
    const { workspaceId, token } = await workspaceWithInvite(owner);
    const guest = await joinAsGuest(token, "Robin");
    const channel = await prisma.channel.findFirstOrThrow({ where: { workspaceId } });

    const ownerSocket = await openSocket(server, owner.cookie);
    sockets.push(ownerSocket);
    await call(server, `/channels/${channel.id}/messages`, {
        method: "POST",
        cookie: guest.cookie,
        body: { content: "live" },
    });

    const frame = await ownerSocket.waitFor("new_message", (f) => f.payload.channelId === channel.id);
    expect(frame.payload.senderUsername).toBe("Robin");
});

test.each([
    ["", 400],
    ["   ", 400],
    ["a".repeat(33), 400],
    [42, 400],
    ["​​", 400],
])("the name %p is refused", async (name, status) => {
    const owner = await makeUser();
    const { token } = await workspaceWithInvite(owner);
    const guest = await joinAsGuest(token, name);
    expect(guest.status).toBe(status);
    expect(guest.body.code).toBe("invalid_name");
});

test("control and invisible characters are stripped, and 32 emoji fit", async () => {
    const owner = await makeUser();
    const { token } = await workspaceWithInvite(owner);

    const bell = await joinAsGuest(token, "Al\u0007ex​\n");
    const me = await call<{ user: { username: string } }>(server, "/auth/me", { cookie: bell.cookie });
    expect(me.body.user.username).toBe("Alex");

    const emoji = await joinAsGuest(token, "🙂".repeat(32));
    expect(emoji.status).toBe(201);
});

test("names are unique per workspace, ignoring case and invisible characters", async () => {
    const owner = await makeUser();
    const { token } = await workspaceWithInvite(owner);

    expect((await joinAsGuest(token, "Jordan")).status).toBe(201);

    for (const copy of ["jordan", "JORDAN", "Jor​dan", " Jordan "]) {
        const again = await joinAsGuest(token, copy);
        expect(again.status).toBe(409);
        expect(again.body.code).toBe("name_taken");
    }
});

test("the same name is fine in another workspace", async () => {
    const owner = await makeUser();
    const first = await workspaceWithInvite(owner);
    const second = await workspaceWithInvite(owner);

    expect((await joinAsGuest(first.token, "Casey")).status).toBe(201);
    expect((await joinAsGuest(second.token, "Casey")).status).toBe(201);
});

test("a guest cannot take a registered member's username", async () => {
    const owner = await makeUser();
    const { token } = await workspaceWithInvite(owner);

    const taken = await joinAsGuest(token, owner.username.toUpperCase());
    expect(taken.status).toBe(409);
});

test("two guests racing for one name: exactly one gets it", async () => {
    const owner = await makeUser();
    const { token } = await workspaceWithInvite(owner);

    const results = await Promise.all(Array.from({ length: 5 }, () => joinAsGuest(token, "Quinn")));

    expect(results.filter((r) => r.status === 201).length).toBe(1);
    expect(results.filter((r) => r.status === 409).length).toBe(4);
});

test("a signed-in browser has to sign out before joining as a guest", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const { token } = await workspaceWithInvite(owner);

    const res = await joinAsGuest(token, "Taylor", other.cookie);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("signed_in");
});

test("a dead link gives the same gone answer to guests", async () => {
    const res = await joinAsGuest(crypto.randomUUID(), "Lee");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ status: "gone", message: "This huddle has ended or never existed." });
});

test("guests cannot create workspaces, join others, or upload a picture", async () => {
    const owner = await makeUser();
    const { token } = await workspaceWithInvite(owner);
    const other = await workspaceWithInvite(owner);
    const guest = await joinAsGuest(token, "Morgan");

    const create = await call(server, "/workspaces", { method: "POST", cookie: guest.cookie, body: { name: "mine" } });
    expect(create.status).toBe(403);

    const join = await call(server, `/workspaces/join/${other.token}`, { method: "POST", cookie: guest.cookie });
    expect(join.status).toBe(403);

    const avatar = await fetch(`${server.baseUrl}/users/me/avatar`, {
        method: "PUT",
        headers: { Cookie: guest.cookie, Origin: "http://localhost:3008", "Content-Type": "image/png" },
        body: new Uint8Array([1, 2, 3]),
    });
    expect(avatar.status).toBe(403);
});

test("ending the workspace deletes its guests, their sessions and their messages", async () => {
    const owner = await makeUser();
    const { workspaceId, token } = await workspaceWithInvite(owner);
    const guest = await joinAsGuest(token, "Riley");
    const me = await call<{ user: { id: string } }>(server, "/auth/me", { cookie: guest.cookie });
    const guestId = me.body.user.id;
    const channel = await prisma.channel.findFirstOrThrow({ where: { workspaceId } });
    await call(server, `/channels/${channel.id}/messages`, {
        method: "POST",
        cookie: guest.cookie,
        body: { content: "bye" },
    });

    const res = await call(server, `/workspaces/${workspaceId}`, { method: "DELETE", cookie: owner.cookie });
    expect(res.status).toBe(204);

    expect(await prisma.user.count({ where: { id: guestId } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: guestId } })).toBe(0);
    expect(await prisma.message.count({ where: { senderId: guestId } })).toBe(0);
    expect((await call(server, "/auth/me", { cookie: guest.cookie })).status).toBe(401);
    // The owner is a registered user and stays.
    expect(await prisma.user.count({ where: { id: owner.id } })).toBe(1);
});

test("a guest's socket gets workspace_ended, then closes with 4410", async () => {
    const owner = await makeUser();
    const { workspaceId, token } = await workspaceWithInvite(owner);
    const guest = await joinAsGuest(token, "Avery");

    const guestSocket = await openSocket(server, guest.cookie);
    const ownerSocket = await openSocket(server, owner.cookie);
    sockets.push(guestSocket, ownerSocket);

    await call(server, `/workspaces/${workspaceId}`, { method: "DELETE", cookie: owner.cookie });

    const frame = await guestSocket.waitFor("workspace_ended");
    expect(frame.workspaceId).toBe(workspaceId);
    expect((await guestSocket.waitForClose()).code).toBe(CLOSE_WORKSPACE_ENDED);

    await ownerSocket.waitFor("workspace_ended");
    await Bun.sleep(100);
    expect(ownerSocket.isOpen).toBe(true);
});

test("guest recovery survives invite and session expiry and stops at workspace expiry", async () => {
    const owner = await makeUser();
    const { workspaceId, token } = await workspaceWithInvite(owner);
    const guest = await joinAsGuest(token, "Returning guest");
    const identity = await prisma.user.findFirstOrThrow({ where: { guestWorkspaceId: workspaceId } });
    const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
    const session = await prisma.session.findFirstOrThrow({ where: { userId: identity.id } });
    expect(workspace.expiresAt).toEqual(session.expiresAt);

    const recover = (code: unknown, cookie?: string) =>
        call(server, "/guest/recover", { method: "POST", body: { code }, cookie });
    expect((await recover(guest.body.recoveryCode, owner.cookie)).status).toBe(409);
    const replacement = await call<{ recoveryCode: string }>(server, "/guest/recovery-code", {
        method: "POST", cookie: guest.cookie,
    });
    expect(replacement.status).toBe(200);
    expect((await recover(guest.body.recoveryCode)).status).toBe(404);

    await prisma.workspace.update({ where: { id: workspaceId }, data: { expiresAt: null } });
    await prisma.workspaceInvites.deleteMany({ where: { workspaceId } });
    await prisma.session.update({ where: { id: session.id }, data: { expiresAt: new Date(0) } });

    const resumed = await recover(replacement.body.recoveryCode, guest.cookie);
    expect(resumed.status).toBe(200);
    expect(resumed.body.workspaceId).toBe(workspaceId);
    const me = await call<{ user: { id: string } }>(server, "/auth/me", { cookie: cookieFrom(resumed.setCookie) });
    expect(me.body.user.id).toBe(identity.id);

    await prisma.workspace.update({ where: { id: workspaceId }, data: { expiresAt: new Date(0) } });
    expect((await recover(replacement.body.recoveryCode)).status).toBe(404);
});
