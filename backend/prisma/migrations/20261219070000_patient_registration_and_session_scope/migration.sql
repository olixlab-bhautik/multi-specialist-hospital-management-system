-- AlterTable
ALTER TABLE "hospitals" ADD COLUMN     "patient_sequence" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "refresh_sessions" ADD COLUMN     "family_id" UUID NOT NULL DEFAULT gen_random_uuid(),
ADD COLUMN     "rotated_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "patients" (
    "id" SERIAL NOT NULL,
    "hospital_id" INTEGER NOT NULL,
    "patient_number" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "date_of_birth" DATE NOT NULL,
    "phone" TEXT,
    "created_by_user_id" INTEGER NOT NULL,
    "updated_by_user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "patients_hospital_id_created_at_id_idx" ON "patients"("hospital_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "patients_hospital_id_created_by_user_id_created_at_idx" ON "patients"("hospital_id", "created_by_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "patients_id_hospital_id_key" ON "patients"("id", "hospital_id");

-- CreateIndex
CREATE UNIQUE INDEX "patients_hospital_id_patient_number_key" ON "patients"("hospital_id", "patient_number");

-- CreateIndex
CREATE INDEX "refresh_sessions_user_id_family_id_idx" ON "refresh_sessions"("user_id", "family_id");

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospitals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_created_by_user_id_hospital_id_fkey" FOREIGN KEY ("created_by_user_id", "hospital_id") REFERENCES "memberships"("user_id", "hospital_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_updated_by_user_id_hospital_id_fkey" FOREIGN KEY ("updated_by_user_id", "hospital_id") REFERENCES "memberships"("user_id", "hospital_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Add the feature for existing hospital admins. Custom and existing receptionist grants
-- are managed explicitly in the Roles panel.
INSERT INTO "permissions" ("key", "description") VALUES
    ('patients:read', 'View patient registrations'),
    ('patients:write', 'Register patients and edit patient details')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."is_system" AND r."key" = 'hospital_admin'
  AND p."key" IN ('patients:read', 'patients:write')
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
