-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PersonalityProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "contactId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "traits" TEXT NOT NULL DEFAULT '{}',
    "languageHabits" TEXT NOT NULL DEFAULT '{}',
    "evidence" TEXT NOT NULL DEFAULT '[]',
    "confidence" REAL NOT NULL DEFAULT 0,
    "model" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PersonalityProfile_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PersonalityProfile_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PersonalityProfile_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_PersonalityProfile" ("confidence", "createdAt", "customerId", "evidence", "id", "languageHabits", "model", "ownerId", "traits", "version") SELECT "confidence", "createdAt", "customerId", "evidence", "id", "languageHabits", "model", "ownerId", "traits", "version" FROM "PersonalityProfile";
DROP TABLE "PersonalityProfile";
ALTER TABLE "new_PersonalityProfile" RENAME TO "PersonalityProfile";
CREATE INDEX "PersonalityProfile_ownerId_customerId_version_idx" ON "PersonalityProfile"("ownerId", "customerId", "version");
CREATE INDEX "PersonalityProfile_ownerId_customerId_contactId_idx" ON "PersonalityProfile"("ownerId", "customerId", "contactId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
