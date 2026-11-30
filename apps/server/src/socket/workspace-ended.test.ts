import { afterAll, beforeAll, expect, test } from "bun:test";
import {
    call,
    cleanup,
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

async function createWorkspace(owner: TestUser, name: string) {
    const res = await call<{ workspaceId: string }>(server, "/workspaces", {
        method: "POST",
        cookie: owner.cookie,
        body: { name },
    });
    trackWorkspace(res.body.workspaceId);
    const general = await prisma.channel.findFirstOrThrow({ where: { workspaceId: res.body.workspaceId } });
    return { workspaceId: res.body.workspaceId, channelId: general.id };
}

async function join(owner: TestUser, workspaceId: string, who: TestUser) {
    const invite = await call<{ token: string }>(server, `/workspaces/${workspaceId}/invite`, {
        method: "POST",
        cookie: owner.cookie,
    });
    await call(server, `/workspaces/join/${invite.body.token}`, { method: "POST", cookie: who.cookie });
}

async function connect(user: TestUser) {
    const socket = await openSocket(server, user.cookie);
    sockets.push(socket);
    return socket;
}

test("every member's socket gets workspace_ended and stays open", async () => {
    const owner = await makeUser();
    const member = await makeUser();
    const { workspaceId } = await createWorkspace(owner, "realtime end");
    await join(owner, workspaceId, member);

    const ownerSocket = await connect(owner);
    const memberSocket = await connect(member);

    const res = await call(server, `/workspaces/${workspaceId}`, { method: "DELETE", cookie: owner.cookie });
    expect(res.status).toBe(204);

    for (const socket of [ownerSocket, memberSocket]) {
        const frame = await socket.waitFor("workspace_ended");
        expect(frame).toEqual({ type: "workspace_ended", workspaceId, reason: "ended" });
    }

    // Registered users may be in other workspaces, so their sockets are not closed.
    await Bun.sleep(100);
    expect(ownerSocket.isOpen).toBe(true);
    expect(memberSocket.isOpen).toBe(true);
});

test("after an end, the socket still gets messages from the user's other workspaces", async () => {
    const owner = await makeUser();
    const member = await makeUser();
    const ended = await createWorkspace(owner, "will end");
    const kept = await createWorkspace(owner, "will stay");
    await join(owner, ended.workspaceId, member);
    await join(owner, kept.workspaceId, member);

    const memberSocket = await connect(member);

    await call(server, `/workspaces/${ended.workspaceId}`, { method: "DELETE", cookie: owner.cookie });
    await memberSocket.waitFor("workspace_ended", (frame) => frame.workspaceId === ended.workspaceId);

    await call(server, `/channels/${kept.channelId}/messages`, {
        method: "POST",
        cookie: owner.cookie,
        body: { content: "still here" },
    });
    const message = await memberSocket.waitFor("new_message", (frame) => frame.payload.channelId === kept.channelId);
    expect(message.payload.content).toBe("still here");
});

test("users outside the workspace hear nothing", async () => {
    const owner = await makeUser();
    const outsider = await makeUser();
    const { workspaceId } = await createWorkspace(owner, "private end");
    await createWorkspace(outsider, "elsewhere");

    const outsiderSocket = await connect(outsider);
    const ownerSocket = await connect(owner);

    await call(server, `/workspaces/${workspaceId}`, { method: "DELETE", cookie: owner.cookie });
    await ownerSocket.waitFor("workspace_ended");
    await Bun.sleep(100);

    expect(outsiderSocket.frames.some((frame) => frame.type === "workspace_ended")).toBe(false);
});

test("ending a channel tells its members with channel_deleted", async () => {
    const owner = await makeUser();
    const member = await makeUser();
    const { workspaceId, channelId } = await createWorkspace(owner, "channel end");
    await join(owner, workspaceId, member);
    const memberSocket = await connect(member);

    await call(server, `/channels/${channelId}`, { method: "DELETE", cookie: owner.cookie });

    const frame = await memberSocket.waitFor("channel_deleted");
    expect(frame.channelId).toBe(channelId);
});
