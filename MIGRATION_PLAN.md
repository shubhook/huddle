# Huddle migration plan: temporary workspaces and channels

Status: Phase 0 (recon) done. Waiting for approval before any code change.
Branch: `feat/disposable-chat-rooms`. Nothing is committed or pushed.

Goal: keep today's workspaces, channels, messages, auth and WebSocket chat. Make workspaces and channels end for good, either when the owner ends them or when a workspace reaches its expiry time. Let people join by link, with or without an account.

## 1. What exists today (only what this change touches)

### Models and delete rules

The rules below come from the migration SQL, not only `schema.prisma`. No foreign key on the workspace side cascades today.

| Foreign key | On delete today |
| --- | --- |
| `Channel.workspaceId` to `Workspace` | RESTRICT |
| `WorkspaceMember.workspaceId` to `Workspace` | RESTRICT |
| `WorkspaceInvites.workspaceId` to `Workspace` | RESTRICT |
| `DirectMessage.workspaceId` to `Workspace` | RESTRICT |
| `ChannelMember.channelId` to `Channel` | RESTRICT |
| `Message.channelId` to `Channel` | RESTRICT |
| `ChannelMember.lastReadMessageId` to `Message` | SET NULL |
| `WorkspaceMember.userId`, `ChannelMember.userId`, `Message.senderId`, `DirectMessage.senderId/receiverId` to `User` | RESTRICT |
| `Session.userId`, `UserAvatar.userId` to `User` | CASCADE |

`Workspace` has no expiry. `WorkspaceInvites` already exists: `token` is a `crypto.randomUUID()` (122 random bits), unique, 7-day `expiresAt`, created by owners only, max 25 active per workspace, revocable.

### Routes and services

- `POST /workspaces` (`workspace.controller.ts` `createWorkspace`): creates the workspace, an `owner` membership, `#general` and its membership in one transaction, then publishes `channels_joined`.
- No route deletes a workspace.
- `DELETE /channels/:id` (`channel.controller.ts` `deleteChannel`, owner or admin): one transaction deletes the channel's messages, then its memberships, then the channel, then publishes `channel_deleted` to the member ids. This is already a hard delete, done by hand because nothing cascades.
- `POST /workspaces/:id/invite`, `GET /workspaces/:id/invites`, `DELETE /workspaces/:id/invites/:inviteId`: owner only.
- `POST /workspaces/join/:token`: needs a signed-in user. Unknown token gives 404 "Invite not found", expired gives 410 "Invite has expired", already a member gives 409. Joining adds the user to every channel.
- Role rule: `requireWorkspaceRole`. Roles in code are `owner`, `admin`, `member`, but nothing ever assigns `admin`. There is no channel creator field.
- Auth: `requireAuth` reads the `jwt_token` cookie and checks the `Session` row. Signup needs username (globally unique, case-insensitive), email (unique, required) and password. GitHub sign-in creates a user with a generated username.

### WebSocket

- Upgrade checks Origin, then the cookie and `Session` row (`socket/index.ts`).
- At connect, each socket subscribes to every channel the user is in (`subscribed` frame). Broadcasts go per channel through `deliverToChannel`, over the Redis bus when configured (`socket/bus.ts`, `socket/state.ts`).
- Existing frames: `channel_deleted` (sent to member ids, even if not subscribed), `channels_added`, `removed_from_channel`. Close code 4401 means "session over, sign in again".
- There is no workspace-level event.

### Web

- `App.tsx` routes `#/`, `#/signin`, `#/signup`, `#/join/<token>`, `#/app/<workspaceId>`, `#/workspace/create`.
- `JoinPage.tsx` needs a session. Signed-out visitors are sent to sign in, and the token is kept in sessionStorage.
- `WorkspaceSetupPage.tsx` asks for a name only, then shows an invite link.
- `DashboardPage.tsx` handles socket frames (`channel_deleted` drops the channel and shows a notice), invite dialog, delete-channel dialog. "Is this my message" compares `sender === user.username` (line 785).
- If `#/app/<id>` is not in the user's workspace list, `App.tsx` silently redirects to the first workspace.
- `lib/cache.ts` keeps workspace snapshots in localStorage.

### Baseline (from the first recon)

Server and web `tsc --noEmit` clean, web build OK, `bun test` 2 pass and 1 fail. The failure is `realtime.test.ts`, which needs Postgres.

### The "Disconnected" pill bug

`DashboardPage.tsx` line 508 calls `connectSocket()` before `onStatusChange(setStatus)`. `connectSocket()` emits `connecting` synchronously, the listener misses it, and the state stays at its initial `disconnected` ("Offline") until the socket opens. React StrictMode runs the effect twice (connect, cleanup with disconnect, connect), so the miss happens again on the second mount.

## 2. Decisions

Picked as the simplest option. Change any of them before I start.

1. Joiners without an account join as guests. A guest is a `User` row with `isGuest = true`, no email, no password, a generated hidden `username` (`guest_<10 random chars>`), and the display name they typed. The guest gets an ordinary `Session` and `jwt_token` cookie, so `requireAuth`, channel access checks, the socket upgrade and message sending all work unchanged. Signed-in users still join with their account through the existing endpoint. No existing auth changes.
2. A guest belongs to exactly one workspace (`guestWorkspaceId`). Ending that workspace deletes the guest user, and their session and avatar go with it through the existing cascades.
3. Guest display names: trimmed, NFC-normalised, control characters removed, 1 to 32 characters. Unique per workspace, case-insensitive, among guests (enforced by a unique index) and against the usernames of current members (checked in the join transaction). The same name can exist in another workspace.
4. Guests cannot create workspaces, join a second workspace, or upload avatars. A guest browser that opens a link to a different workspace sees "You are a guest in another huddle" with a "Leave and join this one" button that signs the guest out first.
5. A guest session has the normal 7-day token lifetime. Ending the workspace (by the owner or the sweep) deletes the guest and the session with it, so it never outlives the workspace. After 7 days a guest in a "never" workspace cannot get back in, and the join screen says so. (Changed during unit 9: capping the session at the workspace expiry made the guest's socket close with "sign in again" just before the sweep sent the ended event.)
6. Wherever the server sends a user's name (message frames, history, channel details, members, `/auth/me`), it sends `displayName ?? username`, so the client needs no new field for names. The client switches its "is this mine" check from username to sender id, because a guest and a registered member could share a visible name.
7. Endpoints use `DELETE` like the existing channel delete: `DELETE /workspaces/:id` ends a workspace. `DELETE /channels/:id` stays as the channel end. The UI calls both actions "End".
8. Ending a workspace is owner only. Ending a channel keeps today's rule (owner or admin). Since nothing assigns `admin`, that is the owner in practice. No channel creator column.
9. The API default for `expiresIn` on `POST /workspaces` is `never`, so existing clients and scripts behave as today. The web form preselects 24 hours. Choices: 1 hour, 24 hours, 7 days, never. Changing the expiry after creation is out of scope.
10. An invite cannot outlive its workspace. Its `expiresAt` is the earlier of 7 days and the workspace's expiry.
11. Every unusable invite (unknown, revoked, expired, or its workspace ended) returns the same `404 { status: "gone" }` body and shows the same screen: "This huddle has ended or never existed." Today's 410 for expired invites becomes that 404.
12. `#/app/<workspaceId>` for a workspace the user is not in shows the same screen with a "Go to your workspaces" button, instead of a silent redirect. `#/app` with no id still redirects as today.
13. Between a workspace's expiry time and the next sweep (at most `WORKSPACE_SWEEP_INTERVAL_MS`, default 60 s), chat keeps working. Invite preview and join already treat an expired workspace as gone. The sweep does the delete and the broadcast.
14. Channel invite links: an invite may carry an optional `channelId`. Joining still adds the user to the whole workspace and every channel (today's behaviour); the client then opens that channel. This is the last unit and can be dropped.
15. New close code 4410 means "your workspace ended". Guests' sockets get it after the `workspace_ended` frame. The client shows the ended screen and does not reconnect. Registered users' sockets stay open because they may be in other workspaces.

## 3. Schema additions

Four migrations, generated with `prisma migrate diff` and checked by hand. Each one is marked for production safety, because the container runs `prisma migrate deploy` on every boot.

### M1 `add_workspace_expiry` (additive, safe)

```prisma
model Workspace {
  // existing fields unchanged
  /// When the sweep ends this workspace. Null means never.
  expiresAt DateTime?

  @@index([expiresAt])
}
```

SQL: `ALTER TABLE "Workspace" ADD COLUMN "expiresAt" TIMESTAMP(3);` plus `CREATE INDEX`. Existing rows get NULL, which means no expiry, so the sweep never touches them. No data change.

### M2 `cascade_workspace_children` (keeps all data, changes delete behaviour, flagged)

Drops and re-adds six foreign keys with `ON DELETE CASCADE`:
`Channel.workspaceId`, `WorkspaceMember.workspaceId`, `WorkspaceInvites.workspaceId`, `DirectMessage.workspaceId`, `ChannelMember.channelId`, `Message.channelId`.

Flags:
- It deletes no rows. It changes what a future `DELETE FROM "Workspace"` or `"Channel"` does: today such a delete fails, after this it removes everything under it. That is the point of the change, but it also means a stray manual `DELETE` in the Supabase console would now succeed and wipe a workspace.
- Re-adding a foreign key checks every existing row and holds a lock on both tables while it does. The tables are small today. To keep the lock short I will write each as `ADD CONSTRAINT ... NOT VALID` followed by `VALIDATE CONSTRAINT`, which Postgres runs with a weaker lock.
- If a row is already orphaned (it should not be, RESTRICT prevented that), `VALIDATE` fails and the container does not start. I will check the local copy first, and the plan includes a read-only orphan query you can run against production before deploying.

### M3 `add_guest_users` (additive plus one loosened constraint, flagged)

```prisma
model User {
  // existing fields unchanged
  email            String?   @unique   // was String. Guests have no email
  isGuest          Boolean   @default(false)
  /// The one workspace a guest belongs to. Ending it deletes the guest in the same transaction.
  guestWorkspaceId String?
  /// The name a guest typed. Registered users keep using username.
  displayName      String?
  /// Lowercased, NFC display name, for per-workspace uniqueness among guests.
  guestNameKey     String?

  guestWorkspace   Workspace? @relation("WorkspaceGuests", fields: [guestWorkspaceId], references: [id], onDelete: SetNull)

  @@unique([guestWorkspaceId, guestNameKey])
}
```

Flags:
- `ALTER COLUMN "email" DROP NOT NULL` loosens a constraint and deletes nothing. Going back would need every row to have an email. Prisma's type for `email` becomes `string | null`, so `getCurrentUser`, `ProfileView` and the GitHub identity code need small type fixes.
- `guestWorkspaceId` uses SET NULL, not CASCADE. The end-workspace code deletes guest users itself after the workspace delete, in the same transaction (section 4). SET NULL is a fallback so a guest can never block a workspace delete, and the sweep removes any guest left with a NULL workspace.
- Existing rows get `isGuest = false` and NULLs. Postgres treats NULLs as distinct, so the new unique index cannot clash with existing users.

### M4 `add_channel_invites` (additive, safe)

`WorkspaceInvites.channelId String?`, foreign key to `Channel` with `ON DELETE CASCADE`, plus an index. Existing invites get NULL and work as today.

### Not added

No `endedAt` and no soft-delete flag anywhere. Ending deletes rows.

## 4. Delete paths

Both live in a new `services/end.service.ts`. The manual endpoints and the sweep call the same functions.

`endWorkspace(workspaceId, reason)`, one transaction:
1. `SELECT ... FROM "Workspace" WHERE id = $1 FOR UPDATE`. If there is no row, return `false` and do nothing else. A second, concurrent end waits here, then finds nothing, so ending is idempotent and safe to run in parallel.
2. Read the member user ids, channel ids and guest user ids, for the broadcast.
3. `DELETE FROM "Workspace" WHERE id = $1`. With M2 this cascades to channels, messages, channel memberships, workspace memberships, invites and DMs. Read markers pointing at deleted messages are set to NULL by the existing rule, and those rows are deleted anyway.
4. `DELETE FROM "User" WHERE "isGuest" AND "guestWorkspaceId" IS NULL AND id IN (...)`. Sessions and avatars cascade. Guests' messages and memberships are already gone, so the RESTRICT rules on `User` do not block this. If anything still referenced a guest, the transaction rolls back and nothing is deleted.
5. After commit, publish `workspace_ended` on the bus.

Concurrent writes during an end: a join or a message insert needs a lock on the workspace or channel row that conflicts with `FOR UPDATE`. It waits, then fails with a foreign key error (P2003). The join returns `404 gone`, and `message.service.ts` maps P2003 to `channel_not_found` instead of a 500.

`endChannel(channelId)`: `DELETE FROM "Channel"` (cascades messages, memberships, channel invites), then the existing `channel_deleted` publish. It replaces the hand-written three-step delete in `deleteChannel`.

Orphan check (test and a read-only production query): after an end, every row in `Channel`, `ChannelMember`, `Message`, `WorkspaceMember`, `WorkspaceInvites`, `DirectMessage`, `Session`, `UserAvatar` and guest `User` that pointed at the workspace, its channels or its guests returns zero rows.

## 5. API endpoints

| Method and path | Auth | Change |
| --- | --- | --- |
| `POST /workspaces` | signed in, not guest | Accepts `expiresIn: "1h" \| "24h" \| "7d" \| "never"` (default `never`). Returns `expiresAt` |
| `GET /workspaces`, `GET /workspaces/:id` | member | Include `expiresAt` |
| `DELETE /workspaces/:id` | owner | New. `endWorkspace(id, "ended")`. 204, or 404 if already gone. Rate limit 20 per hour per user |
| `DELETE /channels/:id` | owner or admin | Same route, now calls `endChannel` |
| `POST /workspaces/:id/invite` | owner | Accepts optional `channelId` (must belong to the workspace). Expiry capped at the workspace's |
| `GET /workspaces/:id/invites`, `DELETE /workspaces/:id/invites/:inviteId` | owner | Unchanged |
| `GET /invites/:token` | none | New. `200 { workspaceName, channelName, expiresAt }` or `404 { status: "gone" }`. 60 per minute per IP |
| `POST /workspaces/join/:token` | signed in, not guest | Same route. Unusable invite now returns `404 { status: "gone" }`. Response adds `channelId` |
| `POST /invites/:token/guest` | none | New. Body `{ displayName }`. Creates the guest, its memberships and session in one transaction, sets the cookie. `201 { workspaceId, channelId }`. `409 name_taken`, `400 invalid_name`, `404 gone`. 10 per hour per IP |
| `GET /auth/me` | signed in | Adds `isGuest`, `displayName`. `email` may be null |
| Guest blocks | | `POST /workspaces`, `POST /workspaces/join/:token`, avatar upload return 403 for guests |

Writes still go through `rejectCrossSiteWrites`, so only `CLIENT_ORIGIN` pages can call the new POST and DELETE routes from a browser.

## 6. WebSocket events

Added to `packages/protocol` (the existing shared Zod unions, used by both server and client):

- Server frame `workspace_ended { workspaceId, reason: "ended" | "expired" }`.
- Close code `CLOSE_WORKSPACE_ENDED = 4410`.
- Bus event `{ kind: "workspace_ended", workspaceId, reason, userIds, channelIds, guestUserIds }`.

Delivery on every process: unsubscribe all sockets from the channel ids, send `workspace_ended` to every open socket of the member user ids, then close guest sockets with 4410. The frame is sent before the close on the same socket, so it arrives first.

Unchanged: `channel_deleted` is the channel-ended event and already reaches all members.

## 7. UI changes

- Workspace create (`WorkspaceSetupPage.tsx`): an "Ends after" select (1 hour, 24 hours, 7 days, Never), preselected to 24 hours.
- Workspace header: "Ends in 3 h" when `expiresAt` is set.
- Owner menu: "End workspace" with a confirm dialog: "This permanently deletes the workspace, every channel and every message for everyone. It cannot be undone or recovered, including by you." Uses the existing `Dialogs.tsx` styles.
- Channel delete dialog: renamed "End channel", with the same permanent wording.
- Ended screen (`pages/HuddleEndedPage.tsx`): "This huddle has ended or never existed." Shown for `workspace_ended` on the open workspace, for close 4410, for any `404 gone` invite, and for `#/app/<id>` not in the user's list. Button: "Go to your workspaces" for signed-in users, "Back to Huddle" otherwise. A `workspace_ended` for a workspace that is not open removes it from the list and clears its cache entry.
- Join page (`JoinPage.tsx`): fetches `GET /invites/:token` first and shows the workspace name. Signed in: "Join as <name>". Signed out: "Join as a guest" (display name field) or "Sign in to join with your account". Guest in another workspace: the message from decision 4.
- Channel end while viewing it: the existing notice, reworded to "#name has ended."
- Guest UI: "Guest" label next to guest names in member lists, no avatar upload, no create-workspace entry, logout warns that a guest cannot come back.
- "Is this my message" uses the sender id (decision 6).
- No new UI libraries.

## 8. Sweep job

`jobs/workspace-sweep.ts`, started from `startMaintenance`, every `WORKSPACE_SWEEP_INTERVAL_MS` (default 60000):
1. `SELECT id FROM "Workspace" WHERE "expiresAt" <= now() ORDER BY "expiresAt" LIMIT 50`.
2. `endWorkspace(id, "expired")` for each. Same function as a manual end, so the same row lock makes parallel sweeps (several processes, or a sweep racing a manual end) safe. The loser gets `false` and broadcasts nothing.
3. Delete orphaned guests: `isGuest AND guestWorkspaceId IS NULL`.
4. Errors are logged per workspace, and the next tick retries.

New env var in `apps/server/.env.example`: `WORKSPACE_SWEEP_INTERVAL_MS`.

## 9. Units (one commit each)

After every unit: `tsc --noEmit` for server, web and protocol, `bun run build` for web, `bun test` for the server (and web where tests exist). I report the real output.

1. `chore: pin typescript and add typecheck script`. Root devDependency `typescript` (approved), root `typecheck` script. Commits this plan.
2. `fix(web): status pill misses the connecting state`. Subscribe before connect, `onStatusChange` emits the current value on subscribe. Test with a stub `WebSocket` in `apps/web/src/lib/ws.test.ts`, including the StrictMode connect, disconnect, connect sequence.
3. `chore(server): local test database`. Start Docker, `docker compose up -d postgres`, migrate, get `realtime.test.ts` passing as the baseline. No code change unless a test helper is needed.
4. `feat(server): workspace expiry` (M1). `expiresIn` on create, `expiresAt` in responses. Tests.
5. `feat(server): cascade deletes under workspaces and channels` (M2). Migration test: apply the old migrations, insert sample data, apply M2, check that every row is still there and that `expiresAt` is NULL.
6. `feat(server): end workspace and end channel` (`end.service.ts`, `DELETE /workspaces/:id`, `deleteChannel` refactor, P2003 mapping). Tests: owner only, orphan check, other workspaces untouched, idempotent, two parallel ends.
7. `feat(server): workspace_ended over the socket` (protocol frame, close code, bus event, delivery). Tests with real sockets: members get the frame, registered sockets stay open but stop receiving the channels.
8. `feat(server): uniform gone responses and invite preview` (`GET /invites/:token`, 404 body, invite expiry cap). Tests for unknown, revoked, expired, ended: identical body and status.
9. `feat(server): guest join` (M3, `POST /invites/:token/guest`, guest blocks, display names in responses). Tests: name rules, per-workspace uniqueness, same name in another workspace allowed, guest blocks, guest deleted on end, guest socket closed with 4410.
10. `feat(server): sweep expired workspaces`. Tests: expired ended, future and never untouched, parallel sweeps end each workspace once, orphan guests removed.
11. `feat(web): expiry on create and in the header`.
12. `feat(web): end workspace and end channel dialogs`.
13. `feat(web): ended screen and old links` (ended screen, `workspace_ended`, 4410, join preview, `#/app/<unknown>`).
14. `feat(web): guest join and guest UI` (includes the sender id fix).
15. ~~`feat: channel invite links` (M4)~~. Dropped (you left it to me): joining already adds people to every channel, so a channel link would only pick the first channel shown, at the cost of another migration.
16. `chore: smoke test script and docs`. `apps/server/scripts/smoke.ts`: sign up an owner, create a workspace with 1h expiry, create an invite, join one guest, open two sockets, chat, end as owner, check both got `workspace_ended`, the guest socket closed with 4410, and `GET /invites/:token` returns 404 gone. Updates `docs/api.md`, `docs/realtime.md`, `docs/workspaces.md`, `docs/web.md`, `README.md`, `.env.example`.

The ended screen in the browser is checked by hand. The smoke script checks the API side.

## 10. Files I plan to touch

Root: `package.json`, `bun.lock` (typescript only), `MIGRATION_PLAN.md`.

Protocol: `packages/protocol/src/index.ts`.

Server:
- `apps/server/prisma/schema.prisma`, four new folders under `apps/server/prisma/migrations/`.
- New: `src/services/end.service.ts`, `src/services/guest.service.ts`, `src/controllers/invite.controller.ts`, `src/routes/invite.routes.ts`, `src/jobs/workspace-sweep.ts`, `src/types/guest.schema.ts`, `scripts/smoke.ts`, and tests next to them (`end.service.test.ts`, `guest.test.ts`, `invites.test.ts`, `workspace-sweep.test.ts`, `migrations.test.ts`, `workspace-ended.test.ts`).
- Changed: `src/controllers/workspace.controller.ts`, `src/controllers/channel.controller.ts`, `src/controllers/auth.controller.ts` (`/auth/me` fields), `src/controllers/user.controller.ts` (guest block), `src/controllers/dm.controller.ts` (sender name), `src/routes/workspace.routes.ts`, `src/routes/index.ts`, `src/services/message.service.ts`, `src/services/github-identity.ts` (nullable email type), `src/types/request.schema.ts`, `src/socket/bus.ts`, `src/socket/index.ts`, `src/socket/state.ts`, `src/socket/maintenance.ts`, `src/utils/env.ts`, `.env.example`, `src/socket/realtime.test.ts` (only if a helper is shared).

Web:
- New: `src/pages/HuddleEndedPage.tsx`, `src/lib/ws.test.ts`.
- Changed: `src/App.tsx`, `src/lib/api.ts`, `src/lib/ws.ts`, `src/lib/cache.ts`, `src/lib/hashRoute.ts`, `src/pages/DashboardPage.tsx`, `src/pages/JoinPage.tsx`, `src/pages/WorkspaceSetupPage.tsx`, `src/components/app/Dialogs.tsx`, `src/components/app/ChannelHeader.tsx`, `src/components/app/ChannelSidebar.tsx`, `src/components/app/ChannelDetails.tsx`, `src/components/app/ProfileView.tsx`, `src/components/app/WorkspaceRail.tsx`, `src/types/index.ts`, possibly `src/components/app/app.css`.

Docs: `README.md`, `docs/api.md`, `docs/realtime.md`, `docs/workspaces.md`, `docs/web.md`.

Not touched: signup, signin, GitHub OAuth, sessions, avatars (apart from the guest block), DMs (apart from the sender name), `vercel.json`, the web build.

## 11. Tests

| Spec item | Test |
| --- | --- |
| Existing data survives the migrations | `migrations.test.ts`: old migrations, seed rows, new migrations, same row counts, `expiresAt` NULL, old invite still joins |
| End workspace leaves nothing | `end.service.test.ts`: orphan query over every table returns zero rows; a second workspace is untouched |
| Only the owner can end | member gets 403, owner 204 |
| End is idempotent and safe in parallel | two `endWorkspace` calls at once: one returns true, one false, one broadcast |
| End channel | channel's messages and memberships gone, other channels untouched |
| Realtime ended event | `workspace-ended.test.ts`: two sockets get `workspace_ended`; guest socket closes with 4410 |
| Old links do not reveal existence | `invites.test.ts`: unknown, revoked, expired, ended give identical status and body |
| Guest join | `guest.test.ts`: name limits, control characters, case-insensitive uniqueness per workspace, blocks |
| Sweep | `workspace-sweep.test.ts`: expired ended, never and future untouched, parallel sweeps |
| Status pill | `ws.test.ts` |
| Existing behaviour | `realtime.test.ts`, `bus.test.ts` keep passing |

Tests run against a local Docker Postgres only (approved), bound to 127.0.0.1.

## 12. Risks

1. Production migrations on boot. M1 and M4 are additive. M2 changes delete behaviour on six foreign keys and briefly locks those tables. M3 drops `NOT NULL` on `User.email`. None of them deletes or rewrites existing rows. Before deploying M2, run the read-only orphan query in section 4 against production. If it returns rows, `VALIDATE CONSTRAINT` fails and the container will not start.
2. Supabase backups and point-in-time recovery keep deleted rows until they age out, so "ended" means gone from the live database, not from backups. Write-ahead log copies age out the same way.
3. After M2, a manual `DELETE` of a workspace or channel row in the Supabase console succeeds and cascades. Today it fails.
4. Ending a workspace also deletes messages written by registered users in it. That is the requirement, but the confirm dialog has to make it clear.
5. Guests are real `User` rows. Without limits someone could create many. The per-IP limit (10 per hour) and the sweep keep this bounded, and every guest is deleted when its workspace ends. A workspace set to "never" keeps its guests until the owner ends it.
6. Guests depend on the same cross-site `SameSite=None` cookie as registered users. Browsers that block third-party cookies (Safari by default) already have that problem with today's sign-in, so this adds no new failure, but guests will hit it too.
7. A guest who clears cookies, signs out, or outlives the session cannot get back in under the same name until that name is free, because the old guest row still holds it.
8. Up to one sweep interval (60 s) of chat after expiry. Documented in decision 13.
9. Name confusion: a registered user can later join with a username equal to a guest's name. The "Guest" label and the sender id fix prevent mix-ups in the client, but the two names look the same.
10. With several API processes, delivery relies on the Redis bus, as all realtime events already do. With Redis down, other processes miss `workspace_ended`. The existing membership recheck (every 60 s) drops their subscriptions, and the user's next request gets 403, so data never leaks, but those clients would not see the ended screen until they reload.

## 13. Progress log

| Unit | Commit | Result |
| --- | --- | --- |
| 1 pin typescript | `e4c89c7` | typecheck clean |
| 2 status pill | `16a2ddf` | 4 web tests |
| 3 local test DB | `38bbcfc` | realtime suite passes; fixed a Bun-only teardown hang |
| 4 workspace expiry (M1) | `07ae728` | adds `src/app.ts` and a test harness |
| 5 cascades (M2) | `8b0dc01` | migration safety test passes |
| 6 end workspace and channel | `94224d3` | orphan, permission and race tests |
| 7 workspace_ended | `30ad6f6` | real-socket tests |
| 8 gone responses, preview | `dbfe693` | identical 404 for every dead link |
| 9 guest join (M3) | `2237e6e` | 17 guest tests |
| 10 sweep | `5b1bf58` | parallel and race tests |
| 11 web expiry | `431e4ab` | |
| 12 web end dialogs | `9eebb69` | |
| 13 web ended screen | `735ef16` | 4410 client test |
| 14 web guest UI | `2e8e6d1` | |
| 15 channel invites | dropped | see unit list |
| 16 smoke test and docs | this commit | `bun run smoke`: 14 checks pass |
