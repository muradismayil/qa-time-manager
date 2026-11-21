-- CreateEnum
CREATE TYPE "ProjectType" AS ENUM ('WEB', 'MOBILE');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('CRITICAL', 'MAJOR', 'AVERAGE', 'MINOR', 'ENHANCEMENT');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('POSITIVE', 'NEGATIVE', 'BOUNDARY', 'EDGE', 'UI', 'USABILITY', 'COMPATIBILITY', 'PERFORMANCE', 'SECURITY', 'OTHER');

-- CreateEnum
CREATE TYPE "ItemStatus" AS ENUM ('NOT_RUN', 'PASS', 'FAIL', 'BLOCKED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ChecklistType" AS ENUM ('FUNCTIONAL', 'GUI');

-- CreateEnum
CREATE TYPE "BugStatus" AS ENUM ('DRAFT', 'READY', 'REPORTED');

-- CreateEnum
CREATE TYPE "TimeEntryKind" AS ENUM ('TESTING', 'BUG_REPORTING');

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "ProjectType" NOT NULL,
    "version" TEXT NOT NULL,
    "os" TEXT NOT NULL,
    "browser" TEXT,
    "device" TEXT,
    "deadline" DATE NOT NULL,
    "timeBudgetMinutes" INTEGER NOT NULL,
    "bugReservePercent" INTEGER NOT NULL DEFAULT 20,
    "previousVersionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Module" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "functionalDescription" TEXT,
    "guiDescription" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "plannedMinutes" INTEGER,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Module_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChecklistItem" (
    "id" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "checklistType" "ChecklistType" NOT NULL,
    "text" TEXT NOT NULL,
    "expectedResult" TEXT,
    "severity" "Severity" NOT NULL DEFAULT 'AVERAGE',
    "category" "Category" NOT NULL,
    "status" "ItemStatus" NOT NULL DEFAULT 'NOT_RUN',
    "comment" TEXT,
    "actualResult" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeEntry" (
    "id" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "kind" "TimeEntryKind" NOT NULL DEFAULT 'TESTING',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "bugReportId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TimeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BugReport" (
    "id" TEXT NOT NULL,
    "checklistItemId" TEXT NOT NULL,
    "environment" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "steps" TEXT NOT NULL,
    "expected" TEXT NOT NULL,
    "actual" TEXT NOT NULL,
    "severity" "Severity" NOT NULL,
    "status" "BugStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BugReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Project_name_version_key" ON "Project"("name", "version");

-- CreateIndex
CREATE UNIQUE INDEX "Module_projectId_name_key" ON "Module"("projectId", "name");

-- CreateIndex
CREATE INDEX "ChecklistItem_moduleId_checklistType_idx" ON "ChecklistItem"("moduleId", "checklistType");

-- CreateIndex
CREATE INDEX "TimeEntry_moduleId_idx" ON "TimeEntry"("moduleId");

-- CreateIndex
CREATE UNIQUE INDEX "BugReport_checklistItemId_key" ON "BugReport"("checklistItemId");

-- CreateIndex
CREATE INDEX "BugReport_status_idx" ON "BugReport"("status");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_previousVersionId_fkey" FOREIGN KEY ("previousVersionId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Module" ADD CONSTRAINT "Module_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistItem" ADD CONSTRAINT "ChecklistItem_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_bugReportId_fkey" FOREIGN KEY ("bugReportId") REFERENCES "BugReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BugReport" ADD CONSTRAINT "BugReport_checklistItemId_fkey" FOREIGN KEY ("checklistItemId") REFERENCES "ChecklistItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
