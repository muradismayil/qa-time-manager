-- Category = test design technique, Functional items only.
-- 1) Category becomes optional.
ALTER TABLE "ChecklistItem" ALTER COLUMN "category" DROP NOT NULL;

-- 2) Data: GUI items have no category; Functional items with a category that
--    is not a test design technique become "No category" (NULL).
UPDATE "ChecklistItem"
SET "category" = NULL
WHERE "checklistType" = 'GUI'
   OR "category"::text NOT IN ('POSITIVE', 'NEGATIVE', 'BOUNDARY', 'EDGE');

-- 3) Shrink the enum to the four techniques.
CREATE TYPE "Category_new" AS ENUM ('POSITIVE', 'NEGATIVE', 'BOUNDARY', 'EDGE');
ALTER TABLE "ChecklistItem" ALTER COLUMN "category" TYPE "Category_new" USING ("category"::text::"Category_new");
ALTER TYPE "Category" RENAME TO "Category_old";
ALTER TYPE "Category_new" RENAME TO "Category";
DROP TYPE "Category_old";
