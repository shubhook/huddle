import { afterAll, beforeAll, expect, test } from "bun:test";
import { call, cleanup, makeUser, openSocket, prisma, startServer, trackWorkspace, type TestServer, type TestSocket } from "../test/harness";

const { sweepExpiredWorkspaces } = await import("./workspace-sweep");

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

/** A workspace with one member, whose expiry is then set by hand. */
async function workspaceExpiring(expiresAt: Date | null) {
    const owner = await makeUser();
    const res = await call<{ workspaceId: string }>(server, "/workspaces", {
        method: "POST",
        cookie: owner.cookie,
        body: { name: "sweep me", expiresIn: "1h" },
    });
    const workspaceId = res.body.workspaceId;
    trackWorkspace(workspaceId);
    await prisma.workspace.update({ where: { id: workspaceId }, data: { expiresAt } });
    const channel = await prisma.channel.findFirstOrThrow({ where: { workspaceId } });
    await call(server, `/channels/${channel.id}/messages`, {
        method: "POST",
        cookie: owner.cookie,
        body: { content: "will be swept" },
    });
    return { owner, workspaceId, channelId: channel.id };
}

const past = () => new Date(Date.now() - 60_000);
const future = () => new Date(Date.now() + 60 * 60_000);

test("an expired workspace is ended the same way as a manual end", async () => {
    const { owner, workspaceId, channelId } = await workspaceExpiring(past());
    const socket = await openSocket(server, owner.cookie);
    sockets.push(socket);

    const result = await sweepExpiredWorkspaces();

    expect(result.endedIds).toContain(workspaceId);
    expect(await prisma.workspace.count({ where: { id: workspaceId } })).toBe(0);
    expect(await prisma.channel.count({ where: { id: channelId } })).toBe(0);
    expect(await prisma.message.count({ where: { channelId } })).toBe(0);
    expect(await prisma.workspaceMember.count({ where: { workspaceId } })).toBe(0);

    const frame = await socket.waitFor("workspace_ended", (f) => f.workspaceId === workspaceId);
    expect(frame.reason).toBe("expired");
});

test("workspaces in the future or with no expiry are left alone", async () => {
    const later = await workspaceExpiring(future());
    const never = await workspaceExpiring(null);

    const result = await sweepExpiredWorkspaces();

    expect(result.endedIds).not.toContain(later.workspaceId);
    expect(result.endedIds).not.toContain(never.workspaceId);
    expect(await prisma.workspace.count({ where: { id: { in: [later.workspaceId, never.workspaceId] } } })).toBe(2);
    expect(await prisma.message.count({ where: { channelId: { in: [later.channelId, never.channelId] } } })).toBe(2);
});

test("sweeps running at the same time end each workspace exactly once", async () => {
    const expired = await Promise.all([workspaceExpiring(past()), workspaceExpiring(past()), workspaceExpiring(past())]);
    const ids = expired.map((w) => w.workspaceId);

    const runs = await Promise.all([sweepExpiredWorkspaces(), sweepExpiredWorkspaces(), sweepExpiredWorkspaces()]);

    const endedOurs = runs.flatMap((run) => run.endedIds).filter((id) => ids.includes(id));
    expect(endedOurs.sort()).toEqual([...ids].sort());
    expect(await prisma.workspace.count({ where: { id: { in: ids } } })).toBe(0);
});

test("a sweep racing a manual end: one of them wins, nothing errors", async () => {
    const { owner, workspaceId } = await workspaceExpiring(past());

    const [sweep, manual] = await Promise.all([
        sweepExpiredWorkspaces(),
        call(server, `/workspaces/${workspaceId}`, { method: "DELETE", cookie: owner.cookie }),
    ]);

    // The manual end answers 204 when it won, and 403/404 when the sweep had already deleted it.
    const sweepWon = sweep.endedIds.includes(workspaceId);
    expect(sweepWon ? [403, 404] : [204]).toContain(manual.status);
    expect(await prisma.workspace.count({ where: { id: workspaceId } })).toBe(0);
});

test("a second sweep finds nothing left to do", async () => {
    const { workspaceId } = await workspaceExpiring(past());
    await sweepExpiredWorkspaces();
    const again = await sweepExpiredWorkspaces();
    expect(again.endedIds).not.toContain(workspaceId);
});

test("expired workspaces take their guests with them", async () => {
    const { owner, workspaceId } = await workspaceExpiring(future());
    const invite = await call<{ token: string }>(server, `/workspaces/${workspaceId}/invite`, {
        method: "POST",
        cookie: owner.cookie,
    });
    const joined = await call(server, `/invites/${invite.body.token}/guest`, {
        method: "POST",
        body: { displayName: "Sweepable" },
    });
    expect(joined.status).toBe(201);
    await prisma.workspace.update({ where: { id: workspaceId }, data: { expiresAt: past() } });

    await sweepExpiredWorkspaces();

    expect(await prisma.user.count({ where: { displayName: "Sweepable", guestWorkspaceId: workspaceId } })).toBe(0);
    expect(await prisma.user.count({ where: { displayName: "Sweepable", isGuest: true, guestWorkspaceId: null } })).toBe(0);
});

test("guests left without a workspace are removed", async () => {
    const orphan = await prisma.user.create({
        data: { username: `guest_orphan_${crypto.randomUUID().slice(0, 8)}`, isGuest: true, displayName: "Orphan" },
    });

    const result = await sweepExpiredWorkspaces();

    expect(result.orphanGuests).toBeGreaterThanOrEqual(1);
    expect(await prisma.user.count({ where: { id: orphan.id } })).toBe(0);
});
