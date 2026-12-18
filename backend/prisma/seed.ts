import { prisma } from "../src/lib/prisma.js";
import { ensureDefaultRoles, syncPermissions } from "../src/modules/roles/role.service.js";

// Safe to run any number of times: only missing permissions and roles are inserted.
async function main(): Promise<void> {
  await syncPermissions(prisma);
  console.log("Permissions synced");

  const hospitals = await prisma.hospital.findMany({
    select: { id: true, code: true },
    orderBy: { id: "asc" },
  });

  for (const hospital of hospitals) {
    // One transaction per hospital: either all its missing roles are created, or none.
    const created = await prisma.$transaction((tx) => ensureDefaultRoles(tx, hospital.id));
    console.log(`Hospital ${hospital.code}: ${created} default role(s) created`);
  }
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
