-- CreateEnum (idempotent)
DO $$ BEGIN
  CREATE TYPE "DeskSessionStage" AS ENUM ('PENDING_2FA_SETUP', 'PENDING_2FA_VERIFY', 'VERIFIED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- AlterTable User (2FA TOTP columns)
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "totpSecretEnc" TEXT,
  ADD COLUMN IF NOT EXISTS "totpEnabledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "totpLastStep" INTEGER;

-- CreateTable StaffTotpBackupCode
CREATE TABLE IF NOT EXISTS "StaffTotpBackupCode" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StaffTotpBackupCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable DeskSession
CREATE TABLE IF NOT EXISTS "DeskSession" (
  "id" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "stage" "DeskSessionStage" NOT NULL DEFAULT 'PENDING_2FA_VERIFY',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "ipHash" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DeskSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable StaffAuthLockout
CREATE TABLE IF NOT EXISTS "StaffAuthLockout" (
  "id" TEXT NOT NULL,
  "keyHash" TEXT NOT NULL,
  "failures" INTEGER NOT NULL DEFAULT 0,
  "lockedUntil" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "StaffAuthLockout_pkey" PRIMARY KEY ("id")
);

-- CreateTable StaffAuditLog
CREATE TABLE IF NOT EXISTS "StaffAuditLog" (
  "id" TEXT NOT NULL,
  "actorId" TEXT,
  "action" TEXT NOT NULL,
  "targetId" TEXT,
  "ipHash" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StaffAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "StaffTotpBackupCode_userId_usedAt_idx" ON "StaffTotpBackupCode"("userId", "usedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "DeskSession_tokenHash_key" ON "DeskSession"("tokenHash");
CREATE INDEX IF NOT EXISTS "DeskSession_userId_revokedAt_idx" ON "DeskSession"("userId", "revokedAt");
CREATE INDEX IF NOT EXISTS "DeskSession_expiresAt_idx" ON "DeskSession"("expiresAt");
CREATE UNIQUE INDEX IF NOT EXISTS "StaffAuthLockout_keyHash_key" ON "StaffAuthLockout"("keyHash");
CREATE INDEX IF NOT EXISTS "StaffAuditLog_actorId_createdAt_idx" ON "StaffAuditLog"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "StaffAuditLog_action_createdAt_idx" ON "StaffAuditLog"("action", "createdAt");

-- AddForeignKey (idempotent)
DO $$ BEGIN
  ALTER TABLE "StaffTotpBackupCode" ADD CONSTRAINT "StaffTotpBackupCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "DeskSession" ADD CONSTRAINT "DeskSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "StaffAuditLog" ADD CONSTRAINT "StaffAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
