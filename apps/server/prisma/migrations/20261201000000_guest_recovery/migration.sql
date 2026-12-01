ALTER TABLE "User" ADD COLUMN "guestRecoveryHash" TEXT;
CREATE UNIQUE INDEX "User_guestRecoveryHash_key" ON "User"("guestRecoveryHash");
