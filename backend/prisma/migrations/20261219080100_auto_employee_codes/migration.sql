ALTER TABLE "hospitals" ADD COLUMN "employee_sequence" INTEGER NOT NULL DEFAULT 0;

-- Continue the usual numeric employee codes without altering existing staff records.
WITH sequences AS (
  SELECT "hospital_id", MAX(SUBSTRING("employee_code" FROM 5)::INTEGER) AS last_code
  FROM "employees"
  WHERE "employee_code" ~ '^EMP-[0-9]{1,9}$'
  GROUP BY "hospital_id"
)
UPDATE "hospitals" AS hospital
SET "employee_sequence" = sequences.last_code
FROM sequences
WHERE hospital."id" = sequences."hospital_id";
