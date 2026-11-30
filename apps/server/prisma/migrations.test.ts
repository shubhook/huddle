import { afterAll, beforeAll, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";

/**
 * Production runs `prisma migrate deploy` on every boot, so each migration added for
 * temporary workspaces must leave existing data alone. This builds a scratch database
 * from the migrations that production already has, fills it with rows, applies the new
 * migrations, and checks that every row is still there.
 */

/** Migrations at or after this prefix are the ones this change adds. */
const FIRST_NEW_MIGRATION = "20261130";

const baseUrl = process.env.DATABASE_URL ?? "postgresql://huddle:huddle@127.0.0.1:5432/huddle";
const scratchName = `huddle_migtest_${process.pid}`;
const scratchUrl = (() => {
    const url = new URL(baseUrl);
    url.pathname = `/${scratchName}`;
    return url.toString();
})();

const migrationsDir = path.join(import.meta.dir, "migrations");
let admin: Client;
let db: Client;

async function migrationNames(): Promise<string[]> {
    const entries = await readdir(migrationsDir, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

async function apply(names: string[]) {
    for (const name of names) {
        const sql = await Bun.file(path.join(migrationsDir, name, "migration.sql")).text();
        await db.query(sql);
    }
}

const TABLES = [
    "User",
    "Session",
    "Workspace",
    "WorkspaceMember",
    "Channel",
    "ChannelMember",
    "Message",
    "DirectMessage",
    "WorkspaceInvites",
] as const;

async function counts(): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    for (const table of TABLES) {
        const { rows } = await db.query<{ n: string }>(`SELECT count(*) AS n FROM "${table}"`);
        result[table] = Number(rows[0]?.n ?? 0);
    }
    return result;
}

beforeAll(async () => {
    admin = new Client({ connectionString: baseUrl });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS "${scratchName}"`);
    await admin.query(`CREATE DATABASE "${scratchName}"`);
    db = new Client({ connectionString: scratchUrl });
    await db.connect();
});

afterAll(async () => {
    await db?.end();
    await admin?.query(`DROP DATABASE IF EXISTS "${scratchName}"`);
    await admin?.end();
});

test("the new migrations keep every existing row", async () => {
    const names = await migrationNames();
    const old = names.filter((name) => name < FIRST_NEW_MIGRATION);
    const added = names.filter((name) => name >= FIRST_NEW_MIGRATION);
    expect(old.length).toBe(7);
    expect(added.length).toBeGreaterThan(0);

    await apply(old);

    // Two users, a workspace with two channels, history, a read marker, a DM, an invite and a session.
    await db.query(`
        INSERT INTO "User" (id, username, email, "hashedPassword") VALUES
            ('u1', 'alice', 'alice@example.test', 'x'),
            ('u2', 'bob', 'bob@example.test', NULL);
        INSERT INTO "Session" (id, "userId", "expiresAt") VALUES ('s1', 'u1', now() + interval '1 day');
        INSERT INTO "Workspace" (id, name) VALUES ('w1', 'Studio');
        INSERT INTO "WorkspaceMember" (id, "userId", "workspaceId", role) VALUES
            ('wm1', 'u1', 'w1', 'owner'),
            ('wm2', 'u2', 'w1', 'member');
        INSERT INTO "Channel" (id, name, "workspaceId") VALUES ('c1', 'general', 'w1'), ('c2', 'random', 'w1');
        INSERT INTO "Message" (id, content, "senderId", "channelId") VALUES
            ('m1', 'hello', 'u1', 'c1'),
            ('m2', 'hi', 'u2', 'c1');
        INSERT INTO "ChannelMember" (id, "userId", "channelId", "lastReadMessageId") VALUES
            ('cm1', 'u1', 'c1', 'm2'),
            ('cm2', 'u2', 'c1', NULL),
            ('cm3', 'u1', 'c2', NULL);
        INSERT INTO "DirectMessage" (id, content, "senderId", "receiverId", "workspaceId") VALUES
            ('d1', 'psst', 'u1', 'u2', 'w1');
        INSERT INTO "WorkspaceInvites" (id, token, "workspaceId", "createdId", "expiresAt") VALUES
            ('i1', 'tok-1', 'w1', 'u1', now() + interval '7 days');
    `);
    const before = await counts();

    await apply(added);

    expect(await counts()).toEqual(before);

    // Existing workspaces never expire.
    const workspace = await db.query<{ expiresAt: Date | null }>(`SELECT "expiresAt" FROM "Workspace" WHERE id = 'w1'`);
    expect(workspace.rows[0]?.expiresAt).toBeNull();

    // The read marker and the existing user columns are untouched.
    const marker = await db.query<{ lastReadMessageId: string }>(`SELECT "lastReadMessageId" FROM "ChannelMember" WHERE id = 'cm1'`);
    expect(marker.rows[0]?.lastReadMessageId).toBe("m2");
    const user = await db.query<{ email: string; username: string }>(`SELECT email, username FROM "User" WHERE id = 'u1'`);
    expect(user.rows[0]).toEqual({ email: "alice@example.test", username: "alice" });
});

test("after the migrations, deleting a workspace removes everything under it", async () => {
    await db.query(`DELETE FROM "Workspace" WHERE id = 'w1'`);

    const after = await counts();
    expect(after).toEqual({
        User: 2,
        Session: 1,
        Workspace: 0,
        WorkspaceMember: 0,
        Channel: 0,
        ChannelMember: 0,
        Message: 0,
        DirectMessage: 0,
        WorkspaceInvites: 0,
    });
});
