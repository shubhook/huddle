import { useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/app/Avatar";
import { ChannelHeader } from "@/components/app/ChannelHeader";
import { ChannelSidebar } from "@/components/app/ChannelSidebar";
import { ChatLayout } from "@/components/app/ChatLayout";
import { Composer } from "@/components/app/Composer";
import { InviteDialog, NewChannelDialog } from "@/components/app/Dialogs";
import { EmptyChannel } from "@/components/app/EmptyChannel";
import { MessageFeed, type FeedItem } from "@/components/app/MessageFeed";
import { ProfileView } from "@/components/app/ProfileView";
import { useTheme } from "@/components/app/useTheme";

// The real chat components with made-up data. Nothing here touches the
// network; sends flip from "Sending" to "Delivered" on a short timer.

const ME = "sam";

interface DemoChannel {
  id: string;
  name: string;
  topic: string;
  items: FeedItem[];
}

/** Today (or `daysBack` days ago) at a wall-clock time, as ISO. */
function at(hours: number, minutes: number, daysBack = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - daysBack);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

function seedChannels(): DemoChannel[] {
  return [
    {
      id: "general",
      name: "general",
      topic: "Everything about the trip.",
      items: [
        {
          kind: "system",
          id: "g0",
          createdAt: at(18, 1, 1),
          body: (
            <>
              <b>ana</b> joined from an invite link
            </>
          ),
        },
        {
          kind: "message",
          id: "g1",
          sender: "maya",
          tone: 2,
          createdAt: at(18, 4, 1),
          text: "flights are booked! we land friday at 10",
        },
        {
          kind: "message",
          id: "g2",
          sender: "ravi",
          tone: 3,
          createdAt: at(14, 58),
          text: "nice. who is sorting out where we stay?",
        },
        {
          kind: "message",
          id: "g3",
          sender: "ana",
          tone: 4,
          createdAt: at(15, 1),
          text: "on it. three options in #stays tonight",
        },
        {
          kind: "message",
          id: "g4",
          sender: ME,
          tone: 1,
          createdAt: at(15, 2),
          text: "i'll make a list of places to eat on saturday",
          delivery: "delivered",
        },
      ],
    },
    {
      id: "stays",
      name: "stays",
      topic: "Where we sleep.",
      items: [
        {
          kind: "message",
          id: "s1",
          sender: "ana",
          tone: 4,
          createdAt: at(14, 41),
          text: "the one with the rooftop is still free for those dates",
        },
      ],
    },
    {
      id: "food",
      name: "food",
      topic: "Where we eat.",
      items: [],
    },
    {
      id: "random",
      name: "random",
      topic: "Everything else.",
      items: [
        {
          kind: "message",
          id: "r1",
          sender: "ravi",
          tone: 3,
          createdAt: at(16, 20, 1),
          text: "does anyone have a spare charger",
        },
      ],
    },
  ];
}

export function LiveDemo() {
  const [theme, setTheme] = useTheme(false);
  const [channels, setChannels] = useState(seedChannels);
  const [activeId, setActiveId] = useState("general");
  // Seeded so the landing page shows what an unread channel looks like.
  const [unread, setUnread] = useState<ReadonlySet<string>>(new Set(["stays"]));
  const [view, setView] = useState<"chat" | "profile">("chat");
  const [dialog, setDialog] = useState<"channel" | "invite" | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const active = channels.find((channel) => channel.id === activeId) ?? channels[0]!;

  const updateItems = (channelId: string, update: (items: FeedItem[]) => FeedItem[]) =>
    setChannels((current) =>
      current.map((channel) =>
        channel.id === channelId ? { ...channel, items: update(channel.items) } : channel,
      ),
    );

  const send = (text: string) => {
    const id = `sent-${nextId.current++}`;
    const channelId = active.id;
    updateItems(channelId, (items) => [
      ...items,
      {
        kind: "message",
        id,
        sender: ME,
        tone: 1,
        createdAt: new Date().toISOString(),
        text,
        delivery: "sending",
      },
    ]);
    timers.current.push(
      setTimeout(() => {
        updateItems(channelId, (items) =>
          items.map((item) =>
            item.id === id && item.kind === "message" ? { ...item, delivery: "delivered" } : item,
          ),
        );
      }, 650),
    );
  };

  const select = (id: string) => {
    setActiveId(id);
    setUnread((current) => new Set([...current].filter((channelId) => channelId !== id)));
    setView("chat");
    setDrawerOpen(false);
  };

  const openDialog = (next: "channel" | "invite") => {
    setDrawerOpen(false);
    setDialog(next);
  };

  return (
    <ChatLayout
      theme={theme}
      embed
      drawerOpen={drawerOpen}
      onCloseDrawer={() => setDrawerOpen(false)}
      sidebar={
        <ChannelSidebar
          workspaceName="Lisbon trip"
          endsLabel="Ends in 3 days"
          channels={channels.map((channel) => ({
            id: channel.id,
            name: channel.name,
            unread: unread.has(channel.id),
          }))}
          activeId={view === "chat" ? active.id : undefined}
          username={ME}
          presence="online"
          statusLabel="Connected"
          onSelect={select}
          onInvite={() => openDialog("invite")}
          onNewChannel={() => openDialog("channel")}
          onProfile={() => {
            setView("profile");
            setDrawerOpen(false);
          }}
        />
      }
      overlay={
        dialog === "channel" ? (
          <NewChannelDialog
            workspaceName="Lisbon trip"
            onClose={() => setDialog(null)}
            onCreate={(name) => {
              if (!channels.some((channel) => channel.id === name)) {
                setChannels((current) => [...current, { id: name, name, topic: "", items: [] }]);
              }
              select(name);
              return true;
            }}
          />
        ) : dialog === "invite" ? (
          <InviteDialog
            workspaceName="Lisbon trip"
            url="https://huddle.app/join/lx-7Kq2x"
            onClose={() => setDialog(null)}
          />
        ) : null
      }
    >
      {view === "profile" ? (
        <>
          <ChannelHeader title="Profile" isChannel={false} onMenu={() => setDrawerOpen(true)} />
          <ProfileView
            username={ME}
            email="sam@example.com"
            theme={theme}
            onThemeChange={setTheme}
            workspaceName="Lisbon trip"
            role="owner"
            channelCount={channels.length}
          />
        </>
      ) : (
        <>
          <ChannelHeader
            title={active.name}
            topic={active.topic}
            onMenu={() => setDrawerOpen(true)}
            actions={
              <span className="faces" title="Members">
                <span className="faces__stack">
                  <Avatar name="maya" tone={2} />
                  <Avatar name="ravi" tone={3} />
                  <Avatar name="ana" tone={4} />
                </span>
                6
              </span>
            }
          />
          <MessageFeed
            items={active.items}
            scrollKey={active.id}
            empty={
              <EmptyChannel
                channelName={active.name}
                onInvite={() => openDialog("invite")}
                onSayHello={() => composerRef.current?.focus()}
                onNewChannel={() => openDialog("channel")}
              />
            }
          />
          <Composer channelName={active.name} onSend={send} textareaRef={composerRef} />
        </>
      )}
    </ChatLayout>
  );
}
