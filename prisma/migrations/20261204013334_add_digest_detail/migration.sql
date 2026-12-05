-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CustomerDigest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "rangeStart" DATETIME,
    "rangeEnd" DATETIME,
    "recordIds" TEXT NOT NULL DEFAULT '[]',
    "summary" TEXT NOT NULL,
    "stage" TEXT,
    "nextSteps" TEXT NOT NULL DEFAULT '[]',
    "detail" TEXT NOT NULL DEFAULT '{}',
    "model" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerDigest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CustomerDigest_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CustomerDigest" ("createdAt", "customerId", "id", "model", "nextSteps", "ownerId", "rangeEnd", "rangeStart", "recordIds", "stage", "summary") SELECT "createdAt", "customerId", "id", "model", "nextSteps", "ownerId", "rangeEnd", "rangeStart", "recordIds", "stage", "summary" FROM "CustomerDigest";
DROP TABLE "CustomerDigest";
ALTER TABLE "new_CustomerDigest" RENAME TO "CustomerDigest";
CREATE INDEX "CustomerDigest_ownerId_customerId_idx" ON "CustomerDigest"("ownerId", "customerId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
