import { Building2, ClipboardList, ShieldCheck, Stethoscope, UserRoundPlus, Users } from "lucide-react";
import type { Membership } from "@/features/auth/types";

export const panels = [
  { path: "patients", label: "Patients", icon: UserRoundPlus, permission: "patients:read" },
  { path: "departments", label: "Departments", icon: Building2, permission: "departments:read" },
  { path: "staff", label: "Staff", icon: Users, permission: "staff:read" },
  { path: "doctors", label: "Doctors", icon: Stethoscope, permission: "doctors:read" },
  { path: "roles", label: "Roles", icon: ShieldCheck, permission: "roles:read" },
  { path: "audit-events", label: "Audit log", icon: ClipboardList, permission: "audit:read" },
] as const;

export function availablePanels(membership: Membership) {
  return panels.filter(({ permission }) => membership.permissions.includes(permission));
}
