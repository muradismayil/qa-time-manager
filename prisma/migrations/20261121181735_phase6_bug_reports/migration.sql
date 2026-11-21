-- Phase 6: bug reports
-- AlterTable: new BugReport fields (table is empty when this runs; NOT NULL
-- columns without default are safe).
ALTER TABLE "BugReport" ADD COLUMN     "additionalInfo" TEXT,
ADD COLUMN     "aiSeverityReason" TEXT,
ADD COLUMN     "aiSuggestedSeverity" "Severity",
ADD COLUMN     "manuallyEdited" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "number" INTEGER NOT NULL,
ADD COLUMN     "preconditions" TEXT,
ADD COLUMN     "projectId" TEXT NOT NULL,
ADD COLUMN     "provider" TEXT;

-- Steps become an ordered list of strings (keeps any existing text as one step).
ALTER TABLE "BugReport" ALTER COLUMN "steps" TYPE TEXT[] USING ARRAY["steps"];

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "appUrl" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "BugReport_projectId_number_key" ON "BugReport"("projectId", "number");

-- AddForeignKey
ALTER TABLE "BugReport" ADD CONSTRAINT "BugReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
