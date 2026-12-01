import { AccountLayout } from "@/components/account/AccountLayout";
import { PressButton } from "@/components/account/PressButton";

interface HuddleEndedPageProps {
  /** Signed-in users with an account go back to their workspaces. Everyone else goes home. */
  hasAccount: boolean;
  onContinue: () => void;
}

/**
 * The one screen for a huddle that is not there: ended by its owner, expired, or a link
 * that never worked. It never says which, so an old link reveals nothing.
 */
export function HuddleEndedPage({ hasAccount, onContinue }: HuddleEndedPageProps) {
  return (
    <AccountLayout
      roomIcon="close"
      title="This huddle has ended or never existed."
      lede="There’s no conversation at this link. Ask the person who invited you for a new one."
    >
      <PressButton type="button" className="btn btn--primary" onClick={onContinue} autoFocus>
        {hasAccount ? "Go to your workspaces" : "Back to Huddle"}
      </PressButton>
    </AccountLayout>
  );
}
