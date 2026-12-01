import axios from "axios"

/** Unset BUN_PUBLIC_* vars are not inlined, so a bare read throws in the browser. */
function readApiUrlFromEnv(): string | undefined {
  try {
    return process.env.BUN_PUBLIC_API_URL;
  } catch {
    return undefined;
  }
}

/** API origin. Trailing slash stripped so WS and path joins stay correct. */
export const API_URL = (
  readApiUrlFromEnv() ?? "http://localhost:3000"
).replace(/\/$/, "");

axios.defaults.withCredentials = true;

/** Prefer server `message` from an Axios error response; otherwise fallback. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (
    axios.isAxiosError(error) &&
    typeof error.response?.data?.message === "string"
  ) {
    return error.response.data.message;
  }
  return fallback;
}

/** True when the server refused the session, as opposed to being unreachable or failing. */
export function isUnauthorized(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

/** Full-page redirect URL for GitHub OAuth (server sets state cookie + redirects). */
export function getGithubAuthUrl(): string {
    return `${API_URL}/auth/github`;
}

export function startGithubLogin(): void {
    window.location.href = getGithubAuthUrl();
}

export async function signin(email: string, password: string) {
    const res = await axios.post(`${API_URL}/auth/signin`, {
        email: email,
        password: password
    }, { withCredentials: true })

    return res.data;
}

export async function signup(username: string, email: string, password: string) {
    const res = await axios.post(`${API_URL}/auth/signup`, {
        username: username,
        email: email,
        password: password
    }, { withCredentials: true })

    return res.data;
}

export interface WorkspaceSummary {
    id: string;
    name: string;
    role: string;
    /** When the workspace ends for good. Null means never. */
    expiresAt: string | null;
}

/** How long a new workspace lives. The server accepts exactly these. */
export type WorkspaceLifetime = "1h" | "24h" | "7d" | "never";

export const WORKSPACE_LIFETIMES: { value: WorkspaceLifetime; label: string }[] = [
    { value: "1h", label: "1 hour" },
    { value: "24h", label: "24 hours" },
    { value: "7d", label: "7 days" },
    { value: "never", label: "Never" },
];

export async function listWorkspaces(): Promise<WorkspaceSummary[]> {
    const res = await axios.get(`${API_URL}/workspaces`, { withCredentials: true });
    return res.data.workspaces;
}

export async function createWorkspace(
    name: string,
    expiresIn: WorkspaceLifetime,
): Promise<{ workspaceId: string; expiresAt: string | null }> {
    const res = await axios.post(
      `${API_URL}/workspaces`,
      { name, expiresIn },
      { withCredentials: true }
    );
    return res.data;
}

export async function createInvite(workspaceId: string): Promise<{ token: string }> {
    const res = await axios.post(
      `${API_URL}/workspaces/${workspaceId}/invite`,
      {},
      { withCredentials: true }
    );
    return res.data;
}

/** What an invite link opens, or "gone" for every link that no longer works. */
export type InvitePreview =
    | { kind: "open"; workspaceId: string; workspaceName: string; expiresAt: string | null }
    | { kind: "gone" };

/** True for the server's one answer to a dead link: ended, revoked, expired or unknown. */
export function isGone(error: unknown): boolean {
    return (
        axios.isAxiosError(error) &&
        error.response?.status === 404 &&
        (error.response.data as { status?: unknown } | undefined)?.status === "gone"
    );
}

/** The server's machine-readable error code, such as "name_taken", when it sent one. */
export function apiErrorCode(error: unknown): string | undefined {
    if (!axios.isAxiosError(error)) return undefined;
    const code = (error.response?.data as { code?: unknown } | undefined)?.code;
    return typeof code === "string" ? code : undefined;
}

/** Needs no session. */
export async function getInvitePreview(token: string): Promise<InvitePreview> {
    try {
        const res = await axios.get(`${API_URL}/invites/${encodeURIComponent(token)}`);
        return { kind: "open", ...res.data };
    } catch (error) {
        if (isGone(error)) return { kind: "gone" };
        throw error;
    }
}

/** Joins with only a display name. The server sets the session cookie. */
export async function joinAsGuest(token: string, displayName: string): Promise<{ workspaceId: string; recoveryCode: string }> {
    const res = await axios.post(
      `${API_URL}/invites/${encodeURIComponent(token)}/guest`,
      { displayName },
      { withCredentials: true },
    );
    return res.data;
}

export async function recoverGuest(code: string) {
    const response = await axios.post<{ workspaceId: string }>(
      `${API_URL}/guest/recover`, { code }, { withCredentials: true },
    );
    return response.data;
}

export async function replaceGuestCode() {
    const response = await axios.post<{ recoveryCode: string }>(
      `${API_URL}/guest/recovery-code`, {}, { withCredentials: true },
    );
    return response.data.recoveryCode;
}

export async function joinWorkspace(inviteCode: string): Promise<{ workspaceId: string }> {
    const token = inviteCode.split("/").filter(Boolean).pop() ?? inviteCode;
    const res = await axios.post(
      `${API_URL}/workspaces/join/${token}`,
      {},
      { withCredentials: true }
    );
    return res.data;
}

export interface Channel {
    id: string;
    name: string;
    workspaceId: string;
}

export async function createChannel(
    workspaceId: string,
    name: string,
): Promise<Channel> {
    const res = await axios.post(
      `${API_URL}/workspaces/${workspaceId}/channels`,
      { name },
      { withCredentials: true },
    );
    return res.data.data;
}

export interface ChannelMember {
    id: string;
    username: string;
    avatarId: string | null;
    isGuest?: boolean;
    /** Workspace role: "owner", "admin" or "member". */
    role: string;
}

export interface ChannelDetails {
    id: string;
    name: string;
    workspaceId: string;
    createdAt: string;
    members: ChannelMember[];
}

export async function getChannelDetails(channelId: string): Promise<ChannelDetails> {
    const res = await axios.get(`${API_URL}/channels/${channelId}`, { withCredentials: true });
    return res.data.data;
}

/** Owner only. Deletes the workspace and everything in it for good. Members get workspace_ended. */
export async function endWorkspace(workspaceId: string): Promise<void> {
    await axios.delete(`${API_URL}/workspaces/${workspaceId}`, { withCredentials: true });
}

/** Ends the channel for good. Owners and admins only. Members get a channel_deleted frame over the socket. */
export async function deleteChannel(channelId: string): Promise<void> {
    await axios.delete(`${API_URL}/channels/${channelId}`, { withCredentials: true });
}

/** Pass the same clientMessageId when retrying, and the server returns the saved message instead of a copy. */
export async function sendMessage(channelId: string, content: string, clientMessageId?: string) {
    const res = await axios.post(
      `${API_URL}/channels/${channelId}/messages`,
      { content, clientMessageId },
      { withCredentials: true }
    );
    return res.data;
  }

/** Moves the read marker forward. The server ignores a message older than the current one. */
export async function markChannelRead(channelId: string, messageId: string): Promise<void> {
    await axios.put(
      `${API_URL}/channels/${channelId}/read`,
      { messageId },
      { withCredentials: true }
    );
}

  export interface WorkspaceDetails {
    general: {
      id: string;
      name: string;
      createdAt: string;
      /** When the workspace ends for good. Null means never. */
      expiresAt: string | null;
    };
    channels: {
      id: string;
      name: string;
      workspaceId: string;
    }[];
    members: {
      id: string;
      userId: string;
      workspaceId: string;
      role: string;
    }[];
    /** Channels with messages from others after the caller's read marker. */
    unreadChannelIds: string[];
  }
  
  export interface CurrentUser {
    id: string;
    /** For a guest, the display name they picked. */
    username: string;
    /** Null for guests. */
    email: string | null;
    /** Joined one workspace by link, with no account. Absent in user records cached before guests existed. */
    isGuest?: boolean;
    /** Changes on each upload. Null when the user has no picture. */
    avatarId: string | null;
}

export async function getCurrentUser(): Promise<CurrentUser> {
    const res = await axios.get(`${API_URL}/auth/me`, { withCredentials: true });
    return res.data.user;
}

export async function logout(): Promise<void> {
    await axios.post(`${API_URL}/auth/logout`, {}, { withCredentials: true });
}

export interface ChannelMessage {
    id: string;
    content: string;
    senderId: string;
    channelId: string;
    createdAt: string;
    clientMessageId: string | null;
    sender: { username: string; avatarId: string | null };
}

export interface MessagePage {
    /** Newest first for the latest page and `before`, oldest first for `after`. */
    messages: ChannelMessage[];
    /** True when another page exists in the same direction. */
    hasMore: boolean;
}

/** The newest page, or the page older (`before`) or newer (`after`) than a message id. */
export async function getMessages(
    channelId: string,
    page: { before?: string; after?: string } = {},
): Promise<MessagePage> {
    const res = await axios.get(
      `${API_URL}/channels/${channelId}/messages`,
      { params: page, withCredentials: true }
    );
    return { messages: res.data.batchMessage, hasMore: res.data.hasMore };
}

export async function getWorkspace(workspaceId: string): Promise<WorkspaceDetails> {
    const res = await axios.get(
      `${API_URL}/workspaces/${workspaceId}`,
      { withCredentials: true }
    );
    return res.data.workspaceDetails;
  }

/** Where a user's picture is served. The avatar id makes the URL change on every upload. */
export function avatarUrl(userId: string, avatarId: string | null | undefined): string | undefined {
    if (!avatarId) return undefined;
    return `${API_URL}/users/${userId}/avatar?v=${encodeURIComponent(avatarId)}`;
}

export async function uploadAvatar(image: Blob): Promise<{ avatarId: string }> {
    const res = await axios.put(`${API_URL}/users/me/avatar`, image, {
        withCredentials: true,
        headers: { "Content-Type": image.type },
    });
    return res.data;
}

export async function removeAvatar(): Promise<void> {
    await axios.delete(`${API_URL}/users/me/avatar`, { withCredentials: true });
}
