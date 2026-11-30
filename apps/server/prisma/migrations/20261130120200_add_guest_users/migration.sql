-- Additive, plus one loosened constraint. Deletes and rewrites no rows.
--  * New columns are NULL or false on every existing user. A constant DEFAULT is a
--    metadata-only change in Postgres 11+, so the table is not rewritten.
--  * email becomes nullable for guests. Existing emails are untouched. Going back to
--    NOT NULL would need every guest row removed first.
--  * The unique index on (guestWorkspaceId, guestNameKey) cannot clash with existing
--    users: both columns are NULL for them, and NULLs are distinct in Postgres.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "displayName" TEXT,
ADD COLUMN     "guestNameKey" TEXT,
ADD COLUMN     "guestWorkspaceId" TEXT,
ADD COLUMN     "isGuest" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "email" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "User_guestWorkspaceId_guestNameKey_key" ON "User"("guestWorkspaceId", "guestNameKey");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_guestWorkspaceId_fkey" FOREIGN KEY ("guestWorkspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

