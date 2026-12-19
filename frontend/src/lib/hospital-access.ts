import { notFound } from "next/navigation";
import { getCurrentUser } from "@/features/auth/current-user";
import type { Membership } from "@/features/auth/types";

export interface HospitalAccess {
  hospitalId: number;
  membership: Membership;
  can: (permission: string) => boolean;
}

// Finds the signed-in user's membership for the hospital in the URL. This only decides what the UI
// shows; the API checks the same permission again on every request.
export async function getHospitalAccess(hospitalIdParam: string): Promise<HospitalAccess> {
  const hospitalId = Number(hospitalIdParam);
  const user = await getCurrentUser();
  const membership = user.memberships.find((m) => m.hospital.id === hospitalId);
  if (!Number.isInteger(hospitalId) || !membership) {
    notFound();
  }
  return {
    hospitalId,
    membership,
    can: (permission) => membership.permissions.includes(permission),
  };
}
