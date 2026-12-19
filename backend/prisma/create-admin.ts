import bcrypt from "bcrypt";
import { z } from "zod";
import { prisma } from "../src/lib/prisma.js";
import { ensureDefaultRoles } from "../src/modules/roles/role.service.js";

// Creates the first hospital admin login (after that, admins add staff through the API).
// The hospital is created too when HOSPITAL_CODE does not exist yet (then HOSPITAL_NAME is required).
// Reads env vars rather than CLI flags so the password does not end up in shell history:
//   ADMIN_EMAIL=… ADMIN_PASSWORD=… ADMIN_NAME=… HOSPITAL_CODE=CCH HOSPITAL_NAME=… npm run db:create-admin
const input = z
  .object({
    ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
    ADMIN_PASSWORD: z
      .string()
      .min(8)
      .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Must be at most 72 bytes"),
    ADMIN_NAME: z.string().trim().min(2).max(150),
    HOSPITAL_CODE: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{2,20}$/),
    HOSPITAL_NAME: z.string().trim().min(2).max(150).optional(),
    HOSPITAL_TIMEZONE: z.string().trim().default("Asia/Kolkata"),
  })
  .parse(process.env);

async function main(): Promise<void> {
  const existingHospital = await prisma.hospital.findUnique({
    where: { code: input.HOSPITAL_CODE },
    select: { id: true },
  });
  if (!existingHospital && !input.HOSPITAL_NAME) {
    throw new Error(`Hospital ${input.HOSPITAL_CODE} not found; set HOSPITAL_NAME to create it`);
  }
  const existing = await prisma.user.findUnique({ where: { email: input.ADMIN_EMAIL } });
  if (existing) {
    throw new Error(`User ${input.ADMIN_EMAIL} already exists`);
  }

  const passwordHash = await bcrypt.hash(input.ADMIN_PASSWORD, 10);
  await prisma.$transaction(async (tx) => {
    const hospital =
      existingHospital ??
      (await tx.hospital.create({
        data: {
          code: input.HOSPITAL_CODE,
          name: input.HOSPITAL_NAME ?? input.HOSPITAL_CODE,
          timezone: input.HOSPITAL_TIMEZONE,
        },
        select: { id: true },
      }));
    await ensureDefaultRoles(tx, hospital.id);
    const admin = await tx.role.findUniqueOrThrow({
      where: { hospitalId_key: { hospitalId: hospital.id, key: "hospital_admin" } },
      select: { id: true },
    });
    const user = await tx.user.create({
      data: { email: input.ADMIN_EMAIL, passwordHash, fullName: input.ADMIN_NAME },
      select: { id: true },
    });
    const membership = await tx.membership.create({
      data: { userId: user.id, hospitalId: hospital.id },
      select: { id: true },
    });
    await tx.membershipRole.create({
      data: { membershipId: membership.id, roleId: admin.id, hospitalId: hospital.id },
    });
  });
  console.log(`Admin ${input.ADMIN_EMAIL} created for hospital ${input.HOSPITAL_CODE}`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
