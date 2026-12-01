# Huddle

Temporary group chat. Name a huddle, choose how long it lasts, and share an invite link. Guests can join with just a display name. When the huddle ends, its channels and messages are permanently deleted.

[Open Huddle](https://chatonhuddle.vercel.app)

![Huddle’s blue landing page with the room-name field and Create button](./docs/readme-hero.png)

I built this to learn WebSockets. The rest of the app exists so that socket has somewhere real to live.

## How a huddle works

1. **Create a huddle.** The host signs in or creates an account. The web form starts at 24 hours and also offers 1 hour, 7 days, or no automatic expiry.
2. **Share the invite.** Copy the link and send it to the group. Each guest picks a display name unique within the workspace. People with accounts can join with those instead. An invite lasts up to seven days and stops working when the workspace ends.
3. **Chat in channels.** Everyone starts with access to `#general`. The client loads message history over HTTP and receives new messages over WebSocket. The sidebar shows connection status, and the client reconnects after a dropped connection.
4. **End the huddle.** The owner can end it early from the workspace sidebar. Ending or expiry deletes its data and ends its guests’ sessions. Old and unknown invite links show the same ended screen.

The chat dashboard supports light and dark themes, a mobile channel drawer, and keyboard navigation. The room form and chat controls respect the system’s reduced-motion setting.

## Stack

| Layer | Choice |
| --- | --- |
| Runtime | Bun + TypeScript |
| API | Express 5 |
| Realtime | `ws` on the same HTTP server |
| Database | PostgreSQL via Prisma |
| Frontend | React 19, Tailwind CSS v4, Motion |
| Local infra | Docker Compose (Postgres, Redis, optional API image) |

## Quick start

You need [Bun](https://bun.sh) and Docker (for Postgres).

```bash
git clone https://github.com/shubhook/huddle.git
cd huddle
bun install
cp apps/server/.env.example apps/server/.env
# set JWT_SECRET to 32+ random characters: openssl rand -base64 48
docker compose up postgres -d
bun run db:generate
bun run db:migrate
bun run dev
```

Open [http://localhost:3008](http://localhost:3008). The API is [http://localhost:3000](http://localhost:3000).

Full env, Compose, GitHub OAuth, and the smoke check live in the [setup guide](./docs/setup.md).

## Repo layout

```text
apps/server        HTTP API + WebSocket
apps/web           React client (hash routes, port 3008)
packages/protocol  socket frame schemas shared by the API and the client
docs/              setup and how each piece works
```

## Documentation

- [Setup](./docs/setup.md)
- [Deploy](./docs/deploy.md)
- [Architecture](./docs/architecture.md)
- [Auth and sessions](./docs/auth.md)
- [Workspaces and channels](./docs/workspaces.md)
- [Temporary workspaces](./docs/temporary.md)
- [Realtime](./docs/realtime.md)
- [Web client](./docs/web.md)
- [HTTP and WebSocket API](./docs/api.md)
- [Security](./docs/security.md)

Package notes: [`apps/server`](./apps/server/README.md), [`apps/web`](./apps/web/README.md).
