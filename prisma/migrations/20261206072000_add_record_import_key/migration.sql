-- AlterTable
ALTER TABLE "MeetingRecord" ADD COLUMN "importKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "MeetingRecord_ownerId_importKey_key" ON "MeetingRecord"("ownerId", "importKey");
