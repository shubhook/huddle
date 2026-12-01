# Temporary workspaces

A huddle does not last. Every workspace can end, either when its owner ends it or when it reaches the expiry picked at creation. Ending deletes the workspace and everything in it from the database. There is no archive, no soft delete, and no way to get it back, including for the owner.

## Lifetime

`POST /workspaces` takes `expiresIn`: `1h`, `24h`, `7d` or `never`. The API default is `never`, so older clients keep working. The web form preselects 24 hours. The choice is stored as `Workspace.expiresAt` (NULL means never) and cannot be changed afterwards.

Workspaces created before this feature have `expiresAt = NULL` and never expire.

## What ending deletes

One function does every end: `endWorkspace()` in `apps/server/src/services/end.service.ts`. The owner's `DELETE /workspaces/:id` and the sweep both call it.

In one transaction it:

1. Locks the workspace row (`SELECT ... FOR UPDATE`). A second end that arrives at the same time waits here, then finds no row and does nothing. That is what makes a manual end, the sweep and several API processes safe to run together.
2. Reads the member, channel and guest ids for the realtime event.
3. Deletes the workspace row. `ON DELETE CASCADE` takes its channels, messages, channel and workspace memberships, read markers, invites and direct messages.
4. Deletes the workspace's guest users, which takes their sessions and avatars.

Registered users keep their accounts and their other workspaces.

Ending a channel (`DELETE /channels/:id`, owner or admin) goes through `endChannel()` the same way and deletes the channel with its messages and memberships.

Supabase backups and point-in-time recovery keep deleted rows until they age out. "Ended" means gone from the live database.

## The sweep

`apps/server/src/jobs/workspace-sweep.ts` runs every `WORKSPACE_SWEEP_INTERVAL_MS` (default 60 s). It ends up to 50 workspaces whose `expiresAt` has passed, through `endWorkspace(id, "expired")`, and removes any guest left without a workspace. A workspace can keep chatting for up to one interval after its expiry. Invite links stop working at the expiry itself.

## Joining by link

Owners create invite links as before (`#/join/<token>`). A link lasts 7 days, or until the workspace expires if that is sooner.

- Signed in: join with your account.
- Signed out: join as a guest with a display name, or sign in first.

A guest is a `User` with `isGuest = true`, no email and no password, and a generated `username` that is never shown. The guest gets an ordinary session cookie, so every route, access check and the socket treat them like any member. Guests belong to exactly one workspace and are deleted when it ends. They cannot create workspaces, join other ones, or upload a photo. On joining, guests receive a private recovery code. On the sign-in page they can use it to open a fresh session as the same guest, even after the invite expires. Profile can issue a replacement code and invalidate the old one. Guest sessions expire after seven days or when the workspace expires, whichever comes first.

Display names are cleaned (NFC, no control or invisible characters, spaces collapsed), 1 to 32 characters, and unique within the workspace ignoring case, both among guests and against members' usernames. The rules live in `@huddle/protocol` so the server and the join form agree.

## Old links

Every link that no longer works gets the same `404 { status: "gone", message }`, whether it was revoked, expired, its workspace ended, or it never existed. The web app shows one screen for all of them: "This huddle has ended or never existed." The same screen appears for `#/app/<id>` when the workspace is not one of yours.

## Realtime

When a workspace ends, every member's open sockets get `workspace_ended { workspaceId, reason }`. The open workspace switches to the ended screen. A workspace in the background just leaves the list. Guests' sockets are then closed with code 4410, and the client does not reconnect. A channel end sends the existing `channel_deleted` frame.

The browser also deletes its cached copy of an ended workspace from localStorage, so no messages stay on the device.

## Migrations

All three migrations for this feature keep existing data:

| Migration | Change |
| --- | --- |
| `20261130120000_add_workspace_expiry` | Adds nullable `Workspace.expiresAt` and an index |
| `20261130120100_cascade_workspace_children` | Six foreign keys under `Workspace` and `Channel` become `ON DELETE CASCADE`. Deletes no rows |
| `20261130120200_add_guest_users` | Guest columns on `User`, `User.email` becomes nullable |

`apps/server/prisma/migrations.test.ts` builds a scratch database from the migrations that existed before, fills it, applies these, and checks that every row survives.

Before deploying the cascade migration, run this read-only check on production. Every count must be 0, or the migration fails and the container does not start:

```sql
SELECT
  (SELECT count(*) FROM "Channel" c WHERE NOT EXISTS (SELECT 1 FROM "Workspace" w WHERE w.id = c."workspaceId")) AS orphan_channels,
  (SELECT count(*) FROM "WorkspaceMember" m WHERE NOT EXISTS (SELECT 1 FROM "Workspace" w WHERE w.id = m."workspaceId")) AS orphan_workspace_members,
  (SELECT count(*) FROM "WorkspaceInvites" i WHERE NOT EXISTS (SELECT 1 FROM "Workspace" w WHERE w.id = i."workspaceId")) AS orphan_invites,
  (SELECT count(*) FROM "DirectMessage" d WHERE NOT EXISTS (SELECT 1 FROM "Workspace" w WHERE w.id = d."workspaceId")) AS orphan_dms,
  (SELECT count(*) FROM "ChannelMember" cm WHERE NOT EXISTS (SELECT 1 FROM "Channel" c WHERE c.id = cm."channelId")) AS orphan_channel_members,
  (SELECT count(*) FROM "Message" m WHERE NOT EXISTS (SELECT 1 FROM "Channel" c WHERE c.id = m."channelId")) AS orphan_messages;
```

## Smoke test

`bun run smoke` (local database only) starts the API, signs up a host, creates a one-hour workspace, joins a guest, chats over two sockets, ends the workspace, and checks the ended events, the 4410 close, the gone link and an empty database.
