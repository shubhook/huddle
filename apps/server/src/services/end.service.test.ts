import { afterAll, beforeAll, expect, test } from "bun:test";
import {
    call,
    cleanup,
    makeUser,
    prisma,
    startServer,
    trackWorkspace,
    type TestServer,
    type TestUser,
} from "../test/harness";

const { endWorkspace, endChannel } = await import("./end.service");

let server: TestServer;

beforeAll(async () => {
    server = await startServer();
});

afterAll(async () => {
    await cleanup();
    await server.stop();
});

interface Seeded {
    owner: TestUser;
    member: TestUser;
    workspaceId: string;
    channelIds: string[];
}

/** A workspace with two channels, two members, history, read markers, a DM and an invite. */
async function seed(): Promise<Seeded> {
    const owner = await makeUser();
    const member = await makeUser();

    const created = await call<{ workspaceId: string }>(server, "/workspaces", {
        method: "POST",
        cookie: owner.cookie,
        body: { name: "to end" },
    });
    const workspaceId = created.body.workspaceId;
    trackWorkspace(workspaceId);

    await call(server, `/workspaces/${workspaceId}/channels`, {
        method: "POST",
        cookie: owner.cookie,
        body: { name: "random" },
    });
    const invite = await call<{ token: string }>(server, `/workspaces/${workspaceId}/invite`, {
        method: "POST",
        cookie: owner.cookie,
    });
    await call(server, `/workspaces/join/${invite.body.token}`, { method: "POST", cookie: member.cookie });

    const channels = await prisma.channel.findMany({ where: { workspaceId }, select: { id: true } });
    const channelIds = channels.map((channel) => channel.id);

    for (const channelId of channelIds) {
        await call(server, `/channels/${channelId}/messages`, {
            method: "POST",
            cookie: owner.cookie,
            body: { content: "from owner" },
        });
        const sent = await call<{ data: { id: string } }>(server, `/channels/${channelId}/messages`, {
            method: "POST",
            cookie: member.cookie,
            body: { content: "from member" },
        });
        await call(server, `/channels/${channelId}/read`, {
            method: "PUT",
            cookie: owner.cookie,
            body: { messageId: sent.body.data.id },
        });
    }

    await prisma.directMessage.create({
        data: { content: "psst", senderId: owner.id, receiverId: member.id, workspaceId },
    });
    // One more invite that nobody used.
    await call(server, `/workspaces/${workspaceId}/invite`, { method: "POST", cookie: owner.cookie });

    return { owner, member, workspaceId, channelIds };
}

/** Every row that could still point at the workspace or its channels. All zero means no orphans. */
async function leftovers(workspaceId: string, channelIds: string[]) {
    const [workspace, channels, workspaceMembers, channelMembers, messages, invites, dms] = await Promise.all([
        prisma.workspace.count({ where: { id: workspaceId } }),
        prisma.channel.count({ where: { OR: [{ workspaceId }, { id: { in: channelIds } }] } }),
        prisma.workspaceMember.count({ where: { workspaceId } }),
        prisma.channelMember.count({ where: { channelId: { in: channelIds } } }),
        prisma.message.count({ where: { channelId: { in: channelIds } } }),
        prisma.workspaceInvites.count({ where: { workspaceId } }),
        prisma.directMessage.count({ where: { workspaceId } }),
    ]);
    return { workspace, channels, workspaceMembers, channelMembers, messages, invites, dms };
}

const NOTHING_LEFT = {
    workspace: 0,
    channels: 0,
    workspaceMembers: 0,
    channelMembers: 0,
    messages: 0,
    invites: 0,
    dms: 0,
};

test("the seed really has rows in every table", async () => {
    const { workspaceId, channelIds } = await seed();
    expect(await leftovers(workspaceId, channelIds)).toEqual({
        workspace: 1,
        channels: 2,
        workspaceMembers: 2,
        channelMembers: 4,
        messages: 4,
        invites: 2,
        dms: 1,
    });
});

test("the owner ends a workspace and nothing under it is left", async () => {
    const { owner, workspaceId, channelIds } = await seed();

    const res = await call(server, `/workspaces/${workspaceId}`, { method: "DELETE", cookie: owner.cookie });

    expect(res.status).toBe(204);
    expect(await leftovers(workspaceId, channelIds)).toEqual(NOTHING_LEFT);
});

test("the users themselves survive an ended workspace", async () => {
    const { owner, member, workspaceId } = await seed();
    await call(server, `/workspaces/${workspaceId}`, { method: "DELETE", cookie: owner.cookie });

    expect(await prisma.user.count({ where: { id: { in: [owner.id, member.id] } } })).toBe(2);
    const me = await call(server, "/auth/me", { cookie: member.cookie });
    expect(me.status).toBe(200);
});

test("a member cannot end the workspace", async () => {
    const { member, workspaceId, channelIds } = await seed();

    const res = await call(server, `/workspaces/${workspaceId}`, { method: "DELETE", cookie: member.cookie });

    expect(res.status).toBe(403);
    expect((await leftovers(workspaceId, channelIds)).workspace).toBe(1);
});

test("ending one workspace leaves another untouched", async () => {
    const first = await seed();
    const second = await seed();
    const before = await leftovers(second.workspaceId, second.channelIds);

    await call(server, `/workspaces/${first.workspaceId}`, { method: "DELETE", cookie: first.owner.cookie });

    expect(await leftovers(second.workspaceId, second.channelIds)).toEqual(before);
});

test("an ended workspace is gone for its former members too", async () => {
    const { owner, member, workspaceId, channelIds } = await seed();
    await call(server, `/workspaces/${workspaceId}`, { method: "DELETE", cookie: owner.cookie });

    for (const who of [owner, member]) {
        expect((await call(server, `/workspaces/${workspaceId}`, { cookie: who.cookie })).status).toBe(403);
        expect((await call(server, `/channels/${channelIds[0]}/messages`, { cookie: who.cookie })).status).toBe(404);
        const list = await call<{ workspaces: { id: string }[] }>(server, "/workspaces", { cookie: who.cookie });
        expect(list.body.workspaces.some((workspace) => workspace.id === workspaceId)).toBe(false);
    }
});

test("ending twice is a no-op the second time", async () => {
    const { workspaceId } = await seed();

    const first = await endWorkspace(workspaceId, "ended");
    const second = await endWorkspace(workspaceId, "ended");

    expect(first?.workspaceId).toBe(workspaceId);
    expect(first?.userIds.length).toBe(2);
    expect(first?.channelIds.length).toBe(2);
    expect(second).toBeNull();
});

test("two ends at the same time: exactly one wins", async () => {
    const { workspaceId, channelIds } = await seed();

    const results = await Promise.all([
        endWorkspace(workspaceId, "ended"),
        endWorkspace(workspaceId, "expired"),
        endWorkspace(workspaceId, "ended"),
    ]);

    expect(results.filter((result) => result !== null).length).toBe(1);
    expect(await leftovers(workspaceId, channelIds)).toEqual(NOTHING_LEFT);
});

test("ending a channel deletes its messages and memberships only", async () => {
    const { owner, workspaceId, channelIds } = await seed();
    const [ended, kept] = channelIds as [string, string];
    const keptMessages = await prisma.message.count({ where: { channelId: kept } });

    const res = await call(server, `/channels/${ended}`, { method: "DELETE", cookie: owner.cookie });

    expect(res.status).toBe(200);
    expect(await prisma.channel.count({ where: { id: ended } })).toBe(0);
    expect(await prisma.message.count({ where: { channelId: ended } })).toBe(0);
    expect(await prisma.channelMember.count({ where: { channelId: ended } })).toBe(0);
    expect(await prisma.channel.count({ where: { id: kept } })).toBe(1);
    expect(await prisma.message.count({ where: { channelId: kept } })).toBe(keptMessages);
    expect(await prisma.workspace.count({ where: { id: workspaceId } })).toBe(1);
});

test("a member cannot end a channel", async () => {
    const { member, channelIds } = await seed();
    const res = await call(server, `/channels/${channelIds[0]}`, { method: "DELETE", cookie: member.cookie });
    expect(res.status).toBe(403);
    expect(await prisma.channel.count({ where: { id: channelIds[0] } })).toBe(1);
});

test("ending a channel twice at once: exactly one wins", async () => {
    const { channelIds } = await seed();
    const channelId = channelIds[0] as string;

    const results = await Promise.all([endChannel(channelId), endChannel(channelId)]);

    expect(results.filter((result) => result !== null).length).toBe(1);
});
