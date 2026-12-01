import { Icon } from "@/components/ui/Icon";

interface EmptyChannelProps {
  channelName: string;
  onInvite?: () => void;
  onSayHello?: () => void;
  onNewChannel?: () => void;
}

export function EmptyChannel({
  channelName,
  onInvite,
  onSayHello,
  onNewChannel,
}: EmptyChannelProps) {
  return (
    <section className="empty" aria-label="Empty channel">
      <div className="empty__icon" aria-hidden>#</div>
      <h2>Welcome to #{channelName}</h2>
      <p>Your channel is ready for its first message.</p>
      <div className="empty__cards">
        <button type="button" className="empty__card empty__card--primary" onClick={onSayHello}>
          <Icon name="edit" /> Write a message
        </button>
        {onInvite && (
          <button type="button" className="empty__card" onClick={onInvite}>
            <Icon name="userPlus" /> Invite people
          </button>
        )}
        {onNewChannel && (
          <button type="button" className="empty__card" onClick={onNewChannel}>
            <Icon name="plus" /> New channel
          </button>
        )}
      </div>
    </section>
  );
}
