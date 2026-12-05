/*
  Warnings:

  - Made the column `company` on table `Customer` required. This step will fail if there are existing NULL values in that column.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Customer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "industry" TEXT,
    "stage" TEXT NOT NULL DEFAULT '接触',
    "title" TEXT,
    "channel" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "tags" TEXT NOT NULL DEFAULT '[]',
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Customer_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Customer" ("channel", "company", "createdAt", "id", "name", "note", "ownerId", "status", "tags", "title", "updatedAt") SELECT "channel", "company", "createdAt", "id", "name", "note", "ownerId", "status", "tags", "title", "updatedAt" FROM "Customer";
DROP TABLE "Customer";
ALTER TABLE "new_Customer" RENAME TO "Customer";
CREATE INDEX "Customer_ownerId_updatedAt_idx" ON "Customer"("ownerId", "updatedAt");
CREATE UNIQUE INDEX "Customer_ownerId_company_key" ON "Customer"("ownerId", "company");
CREATE TABLE "new_CustomerProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "background" TEXT,
    "decisionRole" TEXT,
    "budgetHint" TEXT,
    "concerns" TEXT NOT NULL DEFAULT '[]',
    "intents" TEXT NOT NULL DEFAULT '[]',
    "cooperation" TEXT,
    "rawDoc" TEXT,
    CONSTRAINT "CustomerProfile_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CustomerProfile_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CustomerProfile" ("background", "budgetHint", "concerns", "customerId", "decisionRole", "id", "ownerId", "rawDoc") SELECT "background", "budgetHint", "concerns", "customerId", "decisionRole", "id", "ownerId", "rawDoc" FROM "CustomerProfile";
DROP TABLE "CustomerProfile";
ALTER TABLE "new_CustomerProfile" RENAME TO "CustomerProfile";
CREATE UNIQUE INDEX "CustomerProfile_customerId_key" ON "CustomerProfile"("customerId");
CREATE INDEX "CustomerProfile_ownerId_idx" ON "CustomerProfile"("ownerId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
