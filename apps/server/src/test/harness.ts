import type { Server } from "http";

// Set before any module that reads env is imported. Everything else is loaded lazily below.
process.env.JWT_SECRET ??= "test-jwt-secret-at-least-32-characters-long";
process.env.DATABASE_URL ??= "postgresql://huddle:huddle@127.0.0.1:5432/huddle";
process.env.REDIS_URL = "";
process.env.RATE_LIMIT_DISABLED = "true";
process.env.WS_HEARTBEAT_MS = "600000";
process.env.WS_MEMBERSHIP_RECHECK_MS = "600000";

export const ORIGIN = "http://localhost:3008";

const { prisma } = await import("../db");
const { createServer } = await import("../app");
const { startSession } = await import("../services/session.service");

export { prisma };

export interface TestServer {
    baseUrl: string;
    wsUrl: string;
    stop: () => Promise<void>;
}

/** The real app on a random local port. */
export async function startServer(): Promise<TestServer> {
    const server: Server = createServer();
    await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
            server.off("error", reject);
            resolve();
        });
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server has no port");

    return {
        baseUrl: `http://127.0.0.1:${address.port}`,
        wsUrl: `ws://127.0.0.1:${address.port}`,
        stop: () =>
            new Promise<void>((resolve, reject) => {
                // Under Bun, upgraded sockets count as open connections and close() would wait on them.
                server.closeAllConnections();
                server.close((err) =>
                    err && (err as NodeJS.ErrnoException).code !== "ERR_SERVER_NOT_RUNNING" ? reject(err) : resolve(),
                );
            }),
    };
}

export interface TestUser {
    id: string;
    username: string;
    cookie: string;
    token: string;
}

/** Ids of rows the tests created, removed by cleanup(). */
const created = { users: new Set<string>(), workspaces: new Set<string>() };

export function trackWorkspace(id: string) {
    created.workspaces.add(id);
}

export function trackUser(id: string) {
    created.users.add(id);
}

/** A registered user with a live session, as signup would leave it. */
export async function makeUser(): Promise<TestUser> {
    const stamp = crypto.randomUUID().slice(0, 8);
    const user = await prisma.user.create({
        data: { username: `t_${stamp}`, email: `${stamp}@huddle.test` },
    });
    created.users.add(user.id);
    const token = await startSession(user.id);
    return { id: user.id, username: user.username, token, cookie: `jwt_token=${token}` };
}

export interface CallOptions {
    method?: string;
    body?: unknown;
    cookie?: string;
}

export interface CallResult<T> {
    status: number;
    body: T;
    setCookie: string | null;
}

/** One request from a browser on the allowed origin. */
export async function call<T = Record<string, unknown>>(
    server: TestServer,
    path: string,
    options: CallOptions = {},
): Promise<CallResult<T>> {
    const headers: Record<string, string> = { Origin: ORIGIN };
    if (options.cookie) headers.Cookie = options.cookie;
    if (options.body !== undefined) headers["Content-Type"] = "application/json";

    const res = await fetch(`${server.baseUrl}${path}`, {
        method: options.method ?? "GET",
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await res.text();
    return {
        status: res.status,
        body: (text ? JSON.parse(text) : {}) as T,
        setCookie: res.headers.get("set-cookie"),
    };
}

/**
 * Deletes what the tests made. Workspaces go child tables first, so this works with
 * or without the cascade migration.
 */
export async function cleanup() {
    const workspaceIds = [...created.workspaces];
    if (workspaceIds.length > 0) {
        const channels = await prisma.channel.findMany({ where: { workspaceId: { in: workspaceIds } }, select: { id: true } });
        const channelIds = channels.map((channel) => channel.id);
        await prisma.channelMember.deleteMany({ where: { channelId: { in: channelIds } } });
        await prisma.message.deleteMany({ where: { channelId: { in: channelIds } } });
        await prisma.channel.deleteMany({ where: { id: { in: channelIds } } });
        await prisma.workspaceInvites.deleteMany({ where: { workspaceId: { in: workspaceIds } } });
        await prisma.directMessage.deleteMany({ where: { workspaceId: { in: workspaceIds } } });
        await prisma.workspaceMember.deleteMany({ where: { workspaceId: { in: workspaceIds } } });
        await prisma.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
    }
    const userIds = [...created.users];
    if (userIds.length > 0) {
        await prisma.channelMember.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.message.deleteMany({ where: { senderId: { in: userIds } } });
        await prisma.workspaceMember.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    created.users.clear();
    created.workspaces.clear();
}

const { serverFrameSchema } = await import("@huddle/protocol");
type ServerFrame = import("@huddle/protocol").ServerFrame;
type ClientFrame = import("@huddle/protocol").ClientFrame;

/** A browser-like socket that records every frame it gets and how it closed. */
export class TestSocket {
    readonly frames: ServerFrame[] = [];
    closed: { code: number } | null = null;
    private readonly ws: WebSocket;
    private readonly opened: Promise<void>;

    constructor(url: string, cookie: string) {
        this.ws = new WebSocket(url, { headers: { Cookie: cookie, Origin: ORIGIN } });
        this.opened = new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error("socket open timed out")), 4000);
            this.ws.addEventListener("open", () => {
                clearTimeout(timer);
                resolve();
            });
        });
        this.ws.addEventListener("message", (event) => {
            const parsed = serverFrameSchema.safeParse(JSON.parse(String(event.data)));
            if (parsed.success) this.frames.push(parsed.data);
        });
        this.ws.addEventListener("close", (event) => {
            this.closed = { code: event.code };
        });
    }

    ready(): Promise<void> {
        return this.opened;
    }

    send(frame: ClientFrame) {
        this.ws.send(JSON.stringify(frame));
    }

    get isOpen(): boolean {
        return this.ws.readyState === WebSocket.OPEN;
    }

    async waitFor<T extends ServerFrame["type"]>(
        type: T,
        match: (frame: Extract<ServerFrame, { type: T }>) => boolean = () => true,
        timeoutMs = 4000,
    ): Promise<Extract<ServerFrame, { type: T }>> {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            const found = this.frames.find(
                (frame): frame is Extract<ServerFrame, { type: T }> =>
                    frame.type === type && match(frame as Extract<ServerFrame, { type: T }>),
            );
            if (found) return found;
            await Bun.sleep(15);
        }
        throw new Error(`timed out waiting for ${type}; saw ${this.frames.map((frame) => frame.type).join(", ") || "nothing"}`);
    }

    async waitForClose(timeoutMs = 4000): Promise<{ code: number }> {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            if (this.closed) return this.closed;
            await Bun.sleep(15);
        }
        throw new Error("timed out waiting for the socket to close");
    }

    close() {
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) this.ws.close();
    }
}

/** Opens a socket as this user and waits for the initial subscription. */
export async function openSocket(server: TestServer, cookie: string): Promise<TestSocket> {
    const socket = new TestSocket(server.wsUrl, cookie);
    await socket.ready();
    await socket.waitFor("subscribed");
    return socket;
}
