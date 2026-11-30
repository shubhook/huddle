-- Deletes no rows. Changes what deleting a Workspace or Channel does: the rows under it
-- (channels, memberships, messages, invites, direct messages) now go with it instead of
-- blocking the delete.
--
-- Each table drops and re-adds its foreign key in one ALTER TABLE statement, so there is
-- never a moment without the constraint, even if a later statement fails. Re-adding the
-- key checks every existing row. An orphaned row (impossible while the old RESTRICT rules
-- held) would fail this migration and stop the container from starting. Check first with
-- the read-only query in MIGRATION_PLAN.md section 4.

ALTER TABLE "WorkspaceMember"
    DROP CONSTRAINT "WorkspaceMember_workspaceId_fkey",
    ADD CONSTRAINT "WorkspaceMember_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Channel"
    DROP CONSTRAINT "Channel_workspaceId_fkey",
    ADD CONSTRAINT "Channel_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ChannelMember"
    DROP CONSTRAINT "ChannelMember_channelId_fkey",
    ADD CONSTRAINT "ChannelMember_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "Channel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Message"
    DROP CONSTRAINT "Message_channelId_fkey",
    ADD CONSTRAINT "Message_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "Channel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DirectMessage"
    DROP CONSTRAINT "DirectMessage_workspaceId_fkey",
    ADD CONSTRAINT "DirectMessage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WorkspaceInvites"
    DROP CONSTRAINT "WorkspaceInvites_workspaceId_fkey",
    ADD CONSTRAINT "WorkspaceInvites_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
