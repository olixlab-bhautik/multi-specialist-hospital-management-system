// The fixed permission catalogue. Code checks these keys (e.g. requirePermission("departments:write")),
// so hospitals can combine them into roles but never invent new ones.
export const PERMISSIONS = [
  { key: "hospital:read", description: "View hospital profile" },
  { key: "hospital:write", description: "Edit hospital profile" },
  { key: "branches:read", description: "View branches" },
  { key: "branches:write", description: "Create, edit and deactivate branches" },
  { key: "departments:read", description: "View departments" },
  { key: "departments:write", description: "Create, edit and deactivate departments" },
  { key: "roles:read", description: "View roles and permissions" },
  { key: "roles:write", description: "Create, edit and deactivate roles" },
  { key: "staff:read", description: "View staff" },
  { key: "staff:write", description: "Create, edit and deactivate staff and assign roles" },
  { key: "doctors:read", description: "View doctors" },
  { key: "doctors:write", description: "Create, edit and deactivate doctors" },
  { key: "audit:read", description: "View audit events" },
] as const;

// A union of the literal keys above: "hospital:read" | "hospital:write" | ...
export type PermissionKey = (typeof PERMISSIONS)[number]["key"];

export interface RoleTemplate {
  key: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: PermissionKey[];
}

const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSIONS.map((permission) => permission.key);

// Copied into every hospital; each hospital may then edit, add or deactivate roles.
export const DEFAULT_ROLES: RoleTemplate[] = [
  {
    key: "hospital_admin",
    name: "Hospital Admin",
    description: "Full access to this hospital",
    isSystem: true,
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    key: "doctor",
    name: "Doctor",
    description: "Clinical staff",
    isSystem: false,
    permissions: ["branches:read", "departments:read", "doctors:read"],
  },
  {
    key: "nurse",
    name: "Nurse",
    description: "Nursing staff",
    isSystem: false,
    permissions: ["branches:read", "departments:read", "doctors:read"],
  },
  {
    key: "receptionist",
    name: "Receptionist",
    description: "Front desk: registration and bookings",
    isSystem: false,
    permissions: ["branches:read", "departments:read", "doctors:read", "staff:read"],
  },
  {
    key: "accountant",
    name: "Accountant",
    description: "Billing and payments",
    isSystem: false,
    permissions: ["hospital:read", "branches:read", "departments:read"],
  },
];
