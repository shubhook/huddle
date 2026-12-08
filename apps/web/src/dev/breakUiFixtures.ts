/**
 * Dev-only fixtures for the break-ui lab (#/dev/break-ui). Shaped like the data the
 * dashboard hands its components, so a break here is a break in production.
 *
 * Limits these values respect (or probe, where none exists):
 * - username: 3-32 chars, [\w.-] (apps/server/src/types/auth.schema.ts)
 * - guest display name: 1-32 graphemes, any script (packages/protocol MAX_DISPLAY_NAME_LENGTH)
 * - channel name: 1-80 chars, no control chars (apps/server/src/types/request.schema.ts)
 * - workspace name: no limit found on the server or in the setup form
 * - message: 1-4000 chars (packages/protocol MAX_MESSAGE_LENGTH)
 */
import type { ChannelMember } from "@/lib/api";

export type FixtureKey = "demo" | "worst" | "empty" | "one" | "huge";

export interface LabMessage {
  id: string;
  sender: string;
  senderId: string;
  avatarUrl?: string;
  createdAt: string;
  text: string;
  delivery?: "sending" | "delivered" | "failed";
}

export interface LabFixture {
  me: { id: string; username: string; email: string | null; avatarUrl?: string; role: string };
  workspaces: { id: string; name: string }[];
  workspaceName: string;
  endsLabel?: string;
  memberCount: number;
  channels: { id: string; name: string; unread?: boolean; pending?: boolean }[];
  messages: LabMessage[];
  members: ChannelMember[];
  channelCreatedAt: string;
}

const now = Date.now();
const minutesAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

/** A wide 4000x200 image, to check avatars crop instead of stretching. */
const PANORAMA =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="200"><rect width="4000" height="200" fill="#3b82f6"/><rect width="2000" height="200" fill="#f59e0b"/></svg>`,
  );
/** Nothing is served here, so the image fails and the avatar should fall back to initials. */
const BROKEN_AVATAR = "/dev-missing-avatar.png";

const DEMO: LabFixture = {
  me: { id: "u-me", username: "maya", email: "maya@acme.test", role: "owner" },
  workspaces: [
    { id: "w1", name: "Acme" },
    { id: "w2", name: "Design" },
  ],
  workspaceName: "Acme",
  endsLabel: "Ends in 3 h",
  memberCount: 12,
  channels: [
    { id: "c1", name: "general" },
    { id: "c2", name: "design", unread: true },
    { id: "c3", name: "random" },
  ],
  messages: [
    { id: "m1", sender: "ravi", senderId: "u-ravi", createdAt: minutesAgo(30), text: "Morning! Standup in 10?" },
    { id: "m2", sender: "maya", senderId: "u-me", createdAt: minutesAgo(28), text: "Yes, joining now." },
    { id: "m3", sender: "lena", senderId: "u-lena", createdAt: minutesAgo(12), text: "Pushed the new header, have a look." },
  ],
  members: [
    { id: "u-me", username: "maya", avatarId: null, role: "owner" },
    { id: "u-ravi", username: "ravi", avatarId: null, role: "admin" },
    { id: "u-lena", username: "lena", avatarId: null, role: "member" },
  ],
  channelCreatedAt: minutesAgo(60 * 24 * 40),
};

const LONG_URL =
  "https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved&highlight=thread-1284";

const WORST: LabFixture = {
  me: {
    id: "u-me",
    // Longest username the server accepts (32), no spaces.
    username: "bartholomew.fitzgerald-northwind",
    email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
    avatarUrl: PANORAMA,
    role: "owner",
  },
  workspaces: [
    { id: "w1", name: "Northwind Industries Holdings — Platform Infrastructure & Developer Experience" },
    { id: "w2", name: "王秀英的团队" },
    { id: "w3", name: "🦊 Fox den" },
    { id: "w4", name: "Jo" },
    { id: "w5", name: "Q3" },
    { id: "w6", name: "Christopher Alexander Montgomery III" },
    { id: "w7", name: "Benachrichtigungseinstellungen" },
    { id: "w8", name: "نور الهدى" },
    { id: "w9", name: "Ops" },
    { id: "w10", name: "Ólafur" },
    { id: "w11", name: "Đặng Thị Ngọc Hân" },
    { id: "w12", name: "Seán O'Brien" },
    { id: "w13", name: "Archive 2024" },
    { id: "w14", name: "Archive 2025" },
  ],
  // No server limit, so a long pasted name is realistic.
  workspaceName: "Northwind Industries Holdings — Platform Infrastructure & Developer Experience",
  endsLabel: "Ending now",
  memberCount: 1284,
  channels: [
    // 80 characters: the server's limit. A single slug with no spaces.
    { id: "c1", name: "customer-feedback-from-enterprise-onboarding-q3-2025-northwind-holdings-emea-ap" },
    { id: "c2", name: "benachrichtigungseinstellungen", unread: true },
    { id: "c3", name: "a", unread: true },
    { id: "c4", name: "王秀英" },
    { id: "c5", name: "🦊-den", pending: true },
    { id: "c6", name: "نور-الهدى" },
    ...Array.from({ length: 34 }, (_, index) => ({ id: `c-x${index}`, name: `project-${index + 1}` })),
  ],
  messages: [
    {
      id: "w-m1",
      sender: "Aleksandra Wiśniewska-Kowalczyk",
      senderId: "g-ola",
      avatarUrl: BROKEN_AVATAR,
      createdAt: minutesAgo(60 * 24 * 400),
      text: "Here's the doc: " + LONG_URL,
    },
    {
      id: "w-m2",
      sender: "bartholomew.fitzgerald-northwind",
      senderId: "u-me",
      avatarUrl: PANORAMA,
      createdAt: minutesAgo(60 * 26),
      text: "Reach me at bartholomew.fitzgerald@northwind-industries-holdings.example.com — or first.last+billing-notifications@example.com",
    },
    {
      id: "w-m3",
      sender: "J",
      senderId: "g-j",
      createdAt: minutesAgo(60 * 25),
      text: "k",
    },
    {
      id: "w-m4",
      sender: "Đặng Thị Ngọc Hân",
      senderId: "g-han",
      createdAt: minutesAgo(90),
      text: "Line one\nLine two\n\n\nLine five after three blank lines",
    },
    {
      id: "w-m5",
      sender: "🦊 Fox",
      senderId: "g-fox",
      createdAt: minutesAgo(80),
      text: "<script>alert(1)</script> &amp; **bold** IMG_20250914_183022_HDR_portrait_edited_edited.HEIC",
    },
    {
      id: "w-m6",
      sender: "نور الهدى عبد الرحمن",
      senderId: "g-noor",
      createdAt: minutesAgo(70),
      text: "مرحبا بالجميع، الاجتماع الساعة 3",
    },
    {
      id: "w-m7",
      sender: "王秀英",
      senderId: "g-wang",
      createdAt: minutesAgo(60),
      text: "好的，我们明天再讨论这个问题。".repeat(12),
    },
    {
      id: "w-m8",
      sender: "Christopher Alexander Montgomery III",
      senderId: "g-chris",
      createdAt: minutesAgo(40),
      // The server's 4000-character limit, pasted as one wall of text.
      text: ("Benachrichtigungseinstellungen sind wichtig. " + "We need to revisit the onboarding flow before the Q3 launch. ").repeat(38).slice(0, 4000),
    },
    {
      id: "w-m9",
      sender: "👩🏽‍💻 Priya",
      senderId: "g-priya",
      createdAt: minutesAgo(5),
      text: "👍",
    },
    {
      id: "w-m10",
      sender: "bartholomew.fitzgerald-northwind",
      senderId: "u-me",
      avatarUrl: PANORAMA,
      createdAt: minutesAgo(1),
      text: "Sending this with a long unbroken token: 9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
      delivery: "failed",
    },
  ],
  members: [
    { id: "u-me", username: "bartholomew.fitzgerald-northwind", avatarId: null, role: "owner" },
    { id: "g-ola", username: "Aleksandra Wiśniewska-Kowalczyk", avatarId: null, role: "member", isGuest: true },
    { id: "g-chris", username: "Christopher Alexander Montgomery III", avatarId: null, role: "admin" },
    { id: "g-j", username: "J", avatarId: null, role: "member", isGuest: true },
    { id: "g-fox", username: "🦊 Fox", avatarId: null, role: "member", isGuest: true },
    { id: "g-noor", username: "نور الهدى عبد الرحمن", avatarId: null, role: "member", isGuest: true },
    { id: "g-wang", username: "王秀英", avatarId: null, role: "member", isGuest: true },
    { id: "g-han", username: "Đặng Thị Ngọc Hân", avatarId: null, role: "member", isGuest: true },
    { id: "g-priya", username: "👩🏽‍💻 Priya", avatarId: null, role: "member", isGuest: true },
    { id: "g-sam", username: "Seán O'Brien-Ó Súilleabháin", avatarId: null, role: "member", isGuest: true },
  ],
  channelCreatedAt: "1970-01-01T00:00:00.000Z",
};

const EMPTY: LabFixture = {
  ...DEMO,
  workspaces: [{ id: "w1", name: "Acme" }],
  memberCount: 0,
  channels: [{ id: "c1", name: "general" }],
  messages: [],
  members: [],
};

const ONE: LabFixture = {
  ...DEMO,
  workspaces: [{ id: "w1", name: "Acme" }],
  endsLabel: "Ends in 1 day",
  memberCount: 1,
  channels: [{ id: "c1", name: "general" }],
  messages: [DEMO.messages[1]!],
  members: [DEMO.members[0]!],
};

const HUGE_NAMES = ["ravi", "lena", "Aleksandra Wiśniewska-Kowalczyk", "Jo", "王秀英", "maya"];
const HUGE: LabFixture = {
  ...DEMO,
  memberCount: 1284,
  channels: Array.from({ length: 200 }, (_, index) => ({ id: `c${index}`, name: `channel-${index + 1}` })),
  messages: Array.from({ length: 1000 }, (_, index) => {
    const sender = HUGE_NAMES[index % HUGE_NAMES.length]!;
    return {
      id: `h${index}`,
      sender,
      senderId: sender === "maya" ? "u-me" : `u-${sender}`,
      createdAt: minutesAgo((1000 - index) * 7),
      text: `Message ${index + 1}: ${index % 3 === 0 ? "a short one" : "a slightly longer message to vary the row height across the list"}`,
    };
  }),
  members: Array.from({ length: 1284 }, (_, index) => ({
    id: index === 0 ? "u-me" : `m${index}`,
    username: index === 0 ? "maya" : `member.${index}`,
    avatarId: null,
    role: index === 0 ? "owner" : "member",
  })),
};

export const FIXTURES: Record<FixtureKey, LabFixture> = {
  demo: DEMO,
  worst: WORST,
  empty: EMPTY,
  one: ONE,
  huge: HUGE,
};

export const FIXTURE_LABELS: Record<FixtureKey, string> = {
  demo: "Demo",
  worst: "Worst case",
  empty: "Empty",
  one: "One",
  huge: "1,000 rows",
};
