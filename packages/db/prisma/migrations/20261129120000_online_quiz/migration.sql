-- AlterTable
ALTER TABLE "Assessment" ADD COLUMN "questions" JSONB;

-- AlterTable
ALTER TABLE "Mark" ADD COLUMN "answers" JSONB;
