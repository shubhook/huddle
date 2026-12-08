import { initials } from "@/components/app/format";
import { LogoMark } from "@/components/ui/LogoMark";
import { Icon } from "@/components/ui/Icon";

interface WorkspaceRailProps {
  workspaces: { id: string; name: string }[];
  activeId?: string;
  profileOpen?: boolean;
  onSelect?: (workspaceId: string) => void;
  onCreate?: () => void;
  onProfile?: () => void;
}

export function WorkspaceRail({
  workspaces,
  activeId,
  profileOpen,
  onSelect,
  onCreate,
  onProfile,
}: WorkspaceRailProps) {
  return (
    <nav className="rail" aria-label="Workspaces">
      <div className="rail__brand"><LogoMark on="blue" /></div>
      {/* Only the list scrolls, so Profile stays on screen however many workspaces there are. */}
      <div className="rail__list">
      {workspaces.map((workspace) => (
        <button
          key={workspace.id}
          type="button"
          className={workspace.id === activeId ? "rail__ws is-active" : "rail__ws"}
          title={workspace.name}
          aria-label={workspace.name}
          aria-current={workspace.id === activeId ? "true" : undefined}
          onClick={() => onSelect?.(workspace.id)}
        >
          {initials(workspace.name)}
        </button>
      ))}
      </div>
      {/* Outside the list, so it does not move when the workspaces arrive. */}
      {onCreate && (
        <button
          type="button"
          className="rail__ws rail__ws--add"
          title="Create a workspace"
          aria-label="Create a workspace"
          onClick={onCreate}
        >
          <Icon name="plus" />
        </button>
      )}
      <button
        type="button"
        className={profileOpen ? "rail__ws rail__ws--icon is-on" : "rail__ws rail__ws--icon"}
        title="Profile"
        aria-label="Profile"
        onClick={onProfile}
      >
        <Icon name="settings" />
      </button>
    </nav>
  );
}
