-- DropForeignKey
ALTER TABLE "branches" DROP CONSTRAINT "branches_hospital_id_fkey";

-- DropForeignKey
ALTER TABLE "departments" DROP CONSTRAINT "departments_branch_id_hospital_id_fkey";

-- DropForeignKey
ALTER TABLE "employees" DROP CONSTRAINT "employees_branch_id_hospital_id_fkey";

-- DropForeignKey
ALTER TABLE "employees" DROP CONSTRAINT "employees_department_id_branch_id_fkey";

-- DropIndex
DROP INDEX "departments_branch_id_code_key";

-- DropIndex
DROP INDEX "departments_branch_id_name_key";

-- DropIndex
DROP INDEX "departments_hospital_id_idx";

-- DropIndex
DROP INDEX "departments_id_branch_id_key";

-- DropIndex
DROP INDEX "employees_branch_id_hospital_id_idx";

-- DropIndex
DROP INDEX "employees_department_id_branch_id_idx";

-- AlterTable
ALTER TABLE "departments" DROP COLUMN "branch_id";

-- AlterTable
ALTER TABLE "employees" DROP COLUMN "branch_id";

-- DropTable
DROP TABLE "branches";

-- CreateIndex
CREATE UNIQUE INDEX "departments_hospital_id_name_key" ON "departments"("hospital_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "departments_hospital_id_code_key" ON "departments"("hospital_id", "code");

-- CreateIndex
CREATE INDEX "employees_department_id_hospital_id_idx" ON "employees"("department_id", "hospital_id");

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_department_id_hospital_id_fkey" FOREIGN KEY ("department_id", "hospital_id") REFERENCES "departments"("id", "hospital_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Remove the branch permissions from the catalogue and from every role.
DELETE FROM "role_permissions"
WHERE "permission_id" IN (SELECT "id" FROM "permissions" WHERE "key" IN ('branches:read', 'branches:write'));

DELETE FROM "permissions" WHERE "key" IN ('branches:read', 'branches:write');
