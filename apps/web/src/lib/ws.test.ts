import { afterEach, beforeAll, expect, test } from "bun:test";

/** Stands in for the browser WebSocket. Tests open and close it by hand. */
class FakeSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: FakeSocket[] = [];

  readyState = FakeSocket.CONNECTING;

  constructor(readonly url: string) {
    super();
    FakeSocket.instances.push(this);
  }

  send(): void {}

  open(): void {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  close(code = 1000): void {
    if (this.readyState === FakeSocket.CLOSED) return;
    this.readyState = FakeSocket.CLOSED;
    const event = new Event("close") as Event & { code: number };
    Object.defineProperty(event, "code", { value: code });
    this.dispatchEvent(event);
  }
}

type WsModule = typeof import("./ws");
let ws: WsModule;

beforeAll(async () => {
  Object.assign(globalThis, { WebSocket: FakeSocket });
  ws = await import("./ws");
});

afterEach(() => {
  ws.disconnectSocket();
  FakeSocket.instances = [];
});

/** What DashboardPage does on mount: listen, then connect. Returns the cleanup. */
function mount(seen: string[]): () => void {
  const unsubscribe = ws.onStatusChange((status) => seen.push(status));
  ws.connectSocket();
  return () => {
    unsubscribe();
    ws.disconnectSocket();
  };
}

test("a listener gets the current status as soon as it subscribes", () => {
  const seen: string[] = [];
  const unsubscribe = ws.onStatusChange((status) => seen.push(status));
  unsubscribe();
  expect(seen).toEqual(["disconnected"]);
});

test("listen-then-connect sees connecting, then connected", () => {
  const seen: string[] = [];
  const cleanup = mount(seen);
  FakeSocket.instances.at(-1)?.open();
  cleanup();
  expect(seen).toEqual(["disconnected", "connecting", "connected"]);
});

test("a StrictMode double mount ends connected, not disconnected", () => {
  const first: string[] = [];
  mount(first)();

  const second: string[] = [];
  const cleanup = mount(second);
  FakeSocket.instances.at(-1)?.open();

  // The first socket was replaced. Its late close must not touch the status.
  FakeSocket.instances[0]?.close();

  expect(second).toEqual(["disconnected", "connecting", "connected"]);
  expect(ws.getConnectionStatus()).toBe("connected");
  cleanup();
});

test("a dropped connection shows connecting while it retries", () => {
  const seen: string[] = [];
  const cleanup = mount(seen);
  FakeSocket.instances.at(-1)?.open();
  FakeSocket.instances.at(-1)?.close(1006);
  expect(seen.at(-1)).toBe("connecting");
  cleanup();
});

test("close code 4410 reports the ended workspace and never reconnects", async () => {
  let closed = 0;
  const stop = ws.onWorkspaceClosed(() => closed++);
  const seen: string[] = [];
  const cleanup = mount(seen);
  FakeSocket.instances.at(-1)?.open();
  const before = FakeSocket.instances.length;

  FakeSocket.instances.at(-1)?.close(4410);
  await Bun.sleep(1200);

  expect(closed).toBe(1);
  expect(seen.at(-1)).toBe("disconnected");
  expect(FakeSocket.instances.length).toBe(before);
  stop();
  cleanup();
});
