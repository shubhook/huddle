-- Additive. Existing workspaces get NULL, which means they never expire.

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "expiresAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Workspace_expiresAt_idx" ON "Workspace"("expiresAt");

