/**
 * End-to-end smoke test for temporary workspaces, against a real server process.
 *
 *   DATABASE_URL=postgresql://huddle:huddle@127.0.0.1:5432/huddle bun run smoke
 *
 * Starts the API on a spare port, signs up a host, creates a workspace that ends in an
 * hour, invites a guest, opens a socket for each, chats, ends the workspace as the host,
 * and checks that both clients were told, the guest was disconnected, the old link now
 * reads "gone", and the database holds nothing of the workspace. Use a local database only.
 */
import { randomBytes } from "node:crypto";
import path from "node:path";
import { CLOSE_WORKSPACE_ENDED, serverFrameSchema, type ClientFrame, type ServerFrame } from "@huddle/protocol";

const databaseUrl = process.env.DATABASE_URL ?? "postgresql://huddle:huddle@127.0.0.1:5432/huddle";
const host = new URL(databaseUrl).hostname;
if (host !== "127.0.0.1" && host !== "localhost") {
    console.error(`Refusing to run against ${host}. The smoke test writes data; point DATABASE_URL at a local database.`);
    process.exit(2);
}

const PORT = Number(process.env.SMOKE_PORT) || 3999;
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = "http://localhost:3008";

let step = 0;
function ok(message: string) {
    step += 1;
    console.log(`  ok ${step}  ${message}`);
}
function fail(message: string): never {
    throw new Error(message);
}
function expectEqual<T>(actual: T, expected: T, what: string) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        fail(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
}

async function request(method: string, pathname: string, options: { cookie?: string; body?: unknown } = {}) {
    const headers: Record<string, string> = { Origin: ORIGIN };
    if (options.cookie) headers.Cookie = options.cookie;
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(`${BASE}${pathname}`, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await res.text();
    return {
        status: res.status,
        body: (text ? JSON.parse(text) : {}) as Record<string, unknown>,
        cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "",
    };
}

class Client {
    readonly frames: ServerFrame[] = [];
    closeCode: number | null = null;
    private readonly ws: WebSocket;

    constructor(readonly name: string, cookie: string) {
        this.ws = new WebSocket(`ws://127.0.0.1:${PORT}`, { headers: { Cookie: cookie, Origin: ORIGIN } });
        this.ws.addEventListener("message", (event) => {
            const parsed = serverFrameSchema.safeParse(JSON.parse(String(event.data)));
            if (parsed.success) this.frames.push(parsed.data);
        });
        this.ws.addEventListener("close", (event) => {
            this.closeCode = event.code;
        });
    }

    send(frame: ClientFrame) {
        this.ws.send(JSON.stringify(frame));
    }

    async waitFor<T extends ServerFrame["type"]>(type: T): Promise<Extract<ServerFrame, { type: T }>> {
        const start = Date.now();
        while (Date.now() - start < 5000) {
            const found = this.frames.find((frame) => frame.type === type);
            if (found) return found as Extract<ServerFrame, { type: T }>;
            await Bun.sleep(20);
        }
        fail(`${this.name} never got ${type} (saw ${this.frames.map((frame) => frame.type).join(", ") || "nothing"})`);
    }

    async waitForClose(): Promise<number> {
        const start = Date.now();
        while (Date.now() - start < 5000) {
            if (this.closeCode !== null) return this.closeCode;
            await Bun.sleep(20);
        }
        fail(`${this.name}'s socket never closed`);
    }

    get isOpen() {
        return this.ws.readyState === WebSocket.OPEN;
    }

    close() {
        if (this.isOpen) this.ws.close();
    }
}

const server = Bun.spawn(["bun", "run", "src/index.ts"], {
    cwd: path.join(import.meta.dir, ".."),
    env: {
        ...process.env,
        PORT: String(PORT),
        DATABASE_URL: databaseUrl,
        // A throwaway signing key for this run only.
        JWT_SECRET: randomBytes(48).toString("base64"),
        CLIENT_ORIGIN: ORIGIN,
        REDIS_URL: "",
        NODE_ENV: "development",
    },
    stdout: "ignore",
    stderr: "pipe",
});

const clients: Client[] = [];

async function waitForServer() {
    const start = Date.now();
    while (Date.now() - start < 15_000) {
        try {
            if ((await fetch(`${BASE}/health`)).ok) return;
        } catch {
            // not up yet
        }
        await Bun.sleep(200);
    }
    fail("server did not start within 15 s");
}

async function main() {
    console.log(`Smoke test against ${BASE} (database on ${host})`);
    await waitForServer();
    ok("server is up");

    const stamp = randomBytes(4).toString("hex");
    const signup = await request("POST", "/auth/signup", {
        body: { username: `host_${stamp}`, email: `host_${stamp}@smoke.test`, password: randomBytes(12).toString("hex") },
    });
    expectEqual(signup.status, 201, "host signup status");
    const hostCookie = signup.cookie;
    ok("host signed up");

    const created = await request("POST", "/workspaces", {
        cookie: hostCookie,
        body: { name: "Smoke huddle", expiresIn: "1h" },
    });
    expectEqual(created.status, 201, "create workspace status");
    const workspaceId = String(created.body.workspaceId);
    if (!created.body.expiresAt) fail("workspace has no expiry");
    ok(`workspace created, ends at ${created.body.expiresAt}`);

    const invite = await request("POST", `/workspaces/${workspaceId}/invite`, { cookie: hostCookie });
    const token = String(invite.body.token);
    ok("invite link created");

    const preview = await request("GET", `/invites/${token}`);
    expectEqual(preview.body.workspaceName, "Smoke huddle", "invite preview name");
    ok("invite preview works without an account");

    const guestJoin = await request("POST", `/invites/${token}/guest`, { body: { displayName: "Smoke Guest" } });
    expectEqual(guestJoin.status, 201, "guest join status");
    const guestCookie = guestJoin.cookie;
    ok("guest joined with a display name");

    const details = await request("GET", `/workspaces/${workspaceId}`, { cookie: hostCookie });
    const channels = (details.body.workspaceDetails as { channels: { id: string }[] }).channels;
    const channelId = channels[0]?.id ?? fail("workspace has no channel");

    const hostClient = new Client("host", hostCookie);
    const guestClient = new Client("guest", guestCookie);
    clients.push(hostClient, guestClient);
    await hostClient.waitFor("subscribed");
    await guestClient.waitFor("subscribed");
    ok("both clients connected over the WebSocket");

    guestClient.send({
        type: "send_message",
        payload: { channelId, workspaceId, content: "hello from the guest", clientMessageId: `smoke-${stamp}` },
    });
    const received = await hostClient.waitFor("new_message");
    expectEqual(received.payload.content, "hello from the guest", "message the host received");
    expectEqual(received.payload.senderUsername, "Smoke Guest", "sender name the host saw");
    await guestClient.waitFor("send_message_ack");
    ok("guest's message reached the host, under the guest's display name");

    const end = await request("DELETE", `/workspaces/${workspaceId}`, { cookie: hostCookie });
    expectEqual(end.status, 204, "end workspace status");
    ok("host ended the workspace");

    for (const client of [hostClient, guestClient]) {
        const frame = await client.waitFor("workspace_ended");
        expectEqual(frame, { type: "workspace_ended", workspaceId, reason: "ended" }, `${client.name}'s ended event`);
    }
    ok("both clients got workspace_ended");

    expectEqual(await guestClient.waitForClose(), CLOSE_WORKSPACE_ENDED, "guest close code");
    await Bun.sleep(200);
    if (!hostClient.isOpen) fail("host socket was closed, but the host still has an account");
    ok("guest socket closed with 4410, host socket stayed open");

    const gone = { status: "gone", message: "This huddle has ended or never existed." };
    const oldLink = await request("GET", `/invites/${token}`);
    expectEqual({ status: oldLink.status, body: oldLink.body }, { status: 404, body: gone }, "old invite link");
    const neverExisted = await request("GET", `/invites/${crypto.randomUUID()}`);
    expectEqual(
        { status: neverExisted.status, body: neverExisted.body },
        { status: oldLink.status, body: oldLink.body },
        "a link that never existed vs an ended one",
    );
    ok("the old link shows the ended screen's answer, identical to a link that never existed");

    expectEqual((await request("GET", "/auth/me", { cookie: guestCookie })).status, 401, "guest session after end");
    expectEqual((await request("GET", "/auth/me", { cookie: hostCookie })).status, 200, "host session after end");
    ok("guest's session is gone, host is still signed in");

    process.env.DATABASE_URL = databaseUrl;
    process.env.JWT_SECRET ??= randomBytes(48).toString("base64");
    const { prisma } = await import("../src/db");
    const leftovers = {
        workspace: await prisma.workspace.count({ where: { id: workspaceId } }),
        channels: await prisma.channel.count({ where: { workspaceId } }),
        messages: await prisma.message.count({ where: { channelId } }),
        members: await prisma.workspaceMember.count({ where: { workspaceId } }),
        invites: await prisma.workspaceInvites.count({ where: { workspaceId } }),
        guests: await prisma.user.count({ where: { displayName: "Smoke Guest", isGuest: true, guestWorkspaceId: workspaceId } }),
    };
    expectEqual(leftovers, { workspace: 0, channels: 0, messages: 0, members: 0, invites: 0, guests: 0 }, "rows left in the database");
    ok("database query returns nothing for the workspace, its channels, messages, members, invites or guest");

    // Remove the host account this run created.
    await prisma.session.deleteMany({ where: { user: { username: `host_${stamp}` } } });
    await prisma.user.deleteMany({ where: { username: `host_${stamp}` } });
    await prisma.$disconnect();
}

let failure: unknown = null;
try {
    await main();
} catch (err) {
    failure = err;
} finally {
    for (const client of clients) client.close();
    server.kill();
}

if (failure) {
    console.error(`\nFAIL  after ${step} checks: ${failure instanceof Error ? failure.message : String(failure)}`);
    // The process is gone now, so its stderr stream ends and can be read in full.
    const stderr = await new Response(server.stderr).text().catch(() => "");
    if (stderr.trim()) console.error(`\nserver stderr:\n${stderr.slice(-2000)}`);
    process.exit(1);
}
console.log(`\nPASS  ${step} checks`);
process.exit(0);
