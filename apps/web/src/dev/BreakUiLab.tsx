/**
 * Dev-only lab at #/dev/break-ui. Renders the real chat components with fixture data
 * so worst-case values can be checked without a server. Never loaded in production:
 * frontend.tsx imports it only when NODE_ENV is not "production".
 *
 * URL: #/dev/break-ui?data=demo|worst|empty|one|huge&view=chat|details|profile
 */
import { useEffect, useState } from "react";

import { ChannelDetails } from "@/components/app/ChannelDetails";
import { ChannelHeader } from "@/components/app/ChannelHeader";
import { ChannelSidebar } from "@/components/app/ChannelSidebar";
import { ChatLayout } from "@/components/app/ChatLayout";
import { Composer } from "@/components/app/Composer";
import { EmptyChannel } from "@/components/app/EmptyChannel";
import { MessageFeed, type FeedItem } from "@/components/app/MessageFeed";
import { ProfileView } from "@/components/app/ProfileView";
import { useTheme } from "@/components/app/useTheme";
import { WorkspaceRail } from "@/components/app/WorkspaceRail";
import { formatCount } from "@/components/app/format";
import { Icon } from "@/components/ui/Icon";

import { FIXTURE_LABELS, FIXTURES, type FixtureKey } from "./breakUiFixtures";

type View = "chat" | "details" | "profile";

function readParams(): { data: FixtureKey; view: View } {
  const query = window.location.hash.split("?")[1] ?? "";
  const params = new URLSearchParams(query);
  const data = params.get("data") as FixtureKey;
  const view = params.get("view") as View;
  return {
    data: data in FIXTURES ? data : "demo",
    view: view === "details" || view === "profile" ? view : "chat",
  };
}

function writeParams(next: { data: FixtureKey; view: View }) {
  window.location.hash = `/dev/break-ui?data=${next.data}&view=${next.view}`;
}

export function BreakUiLab() {
  const [params, setParams] = useState(readParams);
  const [theme, setTheme] = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const onHash = () => setParams(readParams());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const fixture = FIXTURES[params.data];
  const channel = fixture.channels[0];
  const items: FeedItem[] = fixture.messages.map((message) => ({
    kind: "message",
    id: message.id,
    sender: message.sender,
    createdAt: message.createdAt,
    text: message.text,
    tone: message.senderId === fixture.me.id ? 1 : undefined,
    avatarUrl: message.avatarUrl,
    delivery: message.delivery,
  }));

  return (
    <>
      <ChatLayout
        key={params.data}
        theme={theme}
        drawerOpen={drawerOpen}
        onCloseDrawer={() => setDrawerOpen(false)}
        rail={
          <WorkspaceRail
            workspaces={fixture.workspaces}
            activeId={fixture.workspaces[0]?.id}
            profileOpen={params.view === "profile"}
            onCreate={() => {}}
            onProfile={() => writeParams({ ...params, view: params.view === "profile" ? "chat" : "profile" })}
          />
        }
        sidebar={
          <ChannelSidebar
            workspaceName={fixture.workspaceName}
            endsLabel={fixture.endsLabel}
            channels={fixture.channels}
            activeId={params.view === "profile" ? undefined : channel?.id}
            username={fixture.me.username}
            avatarUrl={fixture.me.avatarUrl}
            presence="online"
            statusLabel="Connected"
            onInvite={() => {}}
            onNewChannel={() => {}}
            onEndWorkspace={() => {}}
            onProfile={() => writeParams({ ...params, view: "profile" })}
          />
        }
        details={
          params.view === "details" && channel ? (
            <ChannelDetails
              channelName={channel.name}
              details={{
                id: channel.id,
                name: channel.name,
                workspaceId: "w1",
                createdAt: fixture.channelCreatedAt,
                members: fixture.members,
              }}
              userId={fixture.me.id}
              myAvatarUrl={fixture.me.avatarUrl}
              canDelete
              onDelete={() => {}}
              onClose={() => writeParams({ ...params, view: "chat" })}
            />
          ) : undefined
        }
      >
        {params.view === "profile" ? (
          <>
            <ChannelHeader title="Profile" isChannel={false} onMenu={() => setDrawerOpen(true)} />
            <ProfileView
              username={fixture.me.username}
              email={fixture.me.email}
              avatarUrl={fixture.me.avatarUrl}
              onAvatarUpload={async () => {}}
              onAvatarRemove={async () => {}}
              theme={theme}
              onThemeChange={setTheme}
              workspaceName={fixture.workspaceName}
              role={fixture.me.role}
              channelCount={fixture.channels.length}
              onSignOut={() => {}}
            />
          </>
        ) : (
          <>
            <ChannelHeader
              title={channel?.name ?? ""}
              onMenu={() => setDrawerOpen(true)}
              actions={
                <>
                  <span className="faces faces--plain" title="Members in this workspace">
                    <Icon name="users" />
                    {formatCount(fixture.memberCount)}
                  </span>
                  <button
                    type="button"
                    className={params.view === "details" ? "icon-btn is-on" : "icon-btn"}
                    aria-label="Channel details"
                    aria-pressed={params.view === "details"}
                    onClick={() =>
                      writeParams({ ...params, view: params.view === "details" ? "chat" : "details" })
                    }
                  >
                    <Icon name="info" />
                  </button>
                </>
              }
            />
            <MessageFeed
              items={items}
              scrollKey={`${params.data}:${channel?.id}`}
              empty={<EmptyChannel channelName={channel?.name ?? ""} onInvite={() => {}} onNewChannel={() => {}} />}
            />
            {channel && <Composer channelName={channel.name} onSend={() => false} />}
          </>
        )}
      </ChatLayout>

      <div
        role="group"
        aria-label="Fixture data"
        style={{
          position: "fixed",
          left: "50%",
          bottom: 12,
          transform: "translateX(-50%)",
          zIndex: 1000,
          display: "flex",
          gap: 2,
          padding: 3,
          borderRadius: 999,
          background: "#e5e7eb",
          font: "12px system-ui, sans-serif",
          boxShadow: "0 1px 3px rgba(0,0,0,.2)",
          maxWidth: "calc(100vw - 16px)",
          overflowX: "auto",
        }}
      >
        {(Object.keys(FIXTURES) as FixtureKey[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={params.data === key}
            onClick={() => writeParams({ ...params, data: key })}
            style={{
              border: 0,
              borderRadius: 999,
              padding: "5px 10px",
              whiteSpace: "nowrap",
              cursor: "pointer",
              color: "#111827",
              background: params.data === key ? "#fff" : "transparent",
              boxShadow: params.data === key ? "0 1px 2px rgba(0,0,0,.15)" : "none",
            }}
          >
            {FIXTURE_LABELS[key]}
          </button>
        ))}
      </div>
    </>
  );
}
