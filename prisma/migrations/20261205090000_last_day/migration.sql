CREATE TABLE "LastDayEntry" (
 "id" TEXT PRIMARY KEY, "learnerId" TEXT NOT NULL REFERENCES "Learner"("id") ON DELETE CASCADE,
 "classId" TEXT NOT NULL REFERENCES "Class"("id") ON DELETE CASCADE,
 "portfolioJson" TEXT NOT NULL DEFAULT '{}', "surveyJson" TEXT NOT NULL DEFAULT '{}',
 "revision" INTEGER NOT NULL DEFAULT 0, "portfolioSubmittedAt" TIMESTAMP(3), "surveySubmittedAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 UNIQUE ("learnerId", "classId")
);
CREATE TABLE "LastDayAsset" (
 "id" TEXT PRIMARY KEY, "learnerId" TEXT NOT NULL REFERENCES "Learner"("id") ON DELETE CASCADE,
 "classId" TEXT NOT NULL REFERENCES "Class"("id") ON DELETE CASCADE,
 "mime" TEXT NOT NULL, "bytes" BYTEA NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "LastDayAsset_learnerId_classId_idx" ON "LastDayAsset"("learnerId", "classId");
CREATE TABLE "LastDaySession" (
 "tokenHash" TEXT PRIMARY KEY, "subjectId" TEXT NOT NULL, "role" TEXT NOT NULL,
 "classId" TEXT, "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "LastDayConfig" ("classId" TEXT PRIMARY KEY REFERENCES "Class"("id") ON DELETE CASCADE, "staffJson" TEXT NOT NULL);
CREATE TABLE "LastDayAccess" (
 "learnerId" TEXT NOT NULL REFERENCES "Learner"("id") ON DELETE CASCADE,
 "classId" TEXT NOT NULL REFERENCES "Class"("id") ON DELETE CASCADE,
 "pin" TEXT NOT NULL, "failedAttempts" INTEGER NOT NULL DEFAULT 0, "lockedUntil" TIMESTAMP(3),
 PRIMARY KEY ("learnerId", "classId")
);
