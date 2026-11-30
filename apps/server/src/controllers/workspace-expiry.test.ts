import { afterAll, beforeAll, expect, test } from "bun:test";
import { call, cleanup, makeUser, prisma, startServer, trackWorkspace, type TestServer } from "../test/harness";

let server: TestServer;

beforeAll(async () => {
    server = await startServer();
});

afterAll(async () => {
    await cleanup();
    await server.stop();
});

async function create(cookie: string, body: Record<string, unknown>) {
    const res = await call<{ workspaceId: string; expiresAt: string | null }>(server, "/workspaces", {
        method: "POST",
        cookie,
        body,
    });
    if (res.body.workspaceId) trackWorkspace(res.body.workspaceId);
    return res;
}

test("a workspace created without expiresIn never expires", async () => {
    const owner = await makeUser();
    const res = await create(owner.cookie, { name: "no expiry" });

    expect(res.status).toBe(201);
    expect(res.body.expiresAt).toBeNull();
    const row = await prisma.workspace.findUniqueOrThrow({ where: { id: res.body.workspaceId } });
    expect(row.expiresAt).toBeNull();
});

test.each([
    ["1h", 60 * 60 * 1000],
    ["24h", 24 * 60 * 60 * 1000],
    ["7d", 7 * 24 * 60 * 60 * 1000],
] as const)("expiresIn %s sets expiresAt that far ahead", async (expiresIn, ms) => {
    const owner = await makeUser();
    const before = Date.now();
    const res = await create(owner.cookie, { name: `lives ${expiresIn}`, expiresIn });

    expect(res.status).toBe(201);
    const expiresAt = new Date(res.body.expiresAt ?? 0).getTime();
    expect(expiresAt).toBeGreaterThanOrEqual(before + ms);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + ms);
});

test("expiresIn never is accepted", async () => {
    const owner = await makeUser();
    const res = await create(owner.cookie, { name: "forever", expiresIn: "never" });
    expect(res.status).toBe(201);
    expect(res.body.expiresAt).toBeNull();
});

test("an unknown expiresIn is refused", async () => {
    const owner = await makeUser();
    const res = await create(owner.cookie, { name: "bad", expiresIn: "3y" });
    expect(res.status).toBe(400);
});

test("the workspace list and details carry expiresAt", async () => {
    const owner = await makeUser();
    const { body } = await create(owner.cookie, { name: "listed", expiresIn: "1h" });

    const list = await call<{ workspaces: { id: string; expiresAt: string | null }[] }>(server, "/workspaces", {
        cookie: owner.cookie,
    });
    expect(list.body.workspaces.find((w) => w.id === body.workspaceId)?.expiresAt).toBe(body.expiresAt);

    const details = await call<{ workspaceDetails: { general: { expiresAt: string | null } } }>(
        server,
        `/workspaces/${body.workspaceId}`,
        { cookie: owner.cookie },
    );
    expect(details.body.workspaceDetails.general.expiresAt).toBe(body.expiresAt);
});
