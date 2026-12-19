// JSON returned by Express. Dates and decimal amounts stay as strings across the API.
export interface NamedRecord {
  id: number;
  name: string;
  code: string;
}

export interface Hospital extends NamedRecord {
  active: boolean;
  timezone: string;
  email: string | null;
  phone: string | null;
  address: string | null;
}

export interface Department extends NamedRecord {
  active: boolean;
  description: string | null;
}

export interface Permission {
  key: string;
  description: string;
}

export interface Role {
  id: number;
  key: string;
  name: string;
  description: string | null;
  active: boolean;
  isSystem: boolean;
  permissions: string[];
  memberCount: number;
}

export interface Employee {
  id: number;
  fullName: string;
  employeeCode: string;
  designation: string;
  active: boolean;
}

export interface Staff extends Employee {
  joinedOn: string;
  department: NamedRecord | null;
  login: { userId: number; email: string; active: boolean } | null;
  roles: Pick<Role, "id" | "key" | "name">[];
}

export interface Doctor {
  id: number;
  active: boolean;
  employee: Employee;
  registrationNumber: string;
  specialization: string;
  qualification: string | null;
  consultationFee: string;
  departments: (NamedRecord & { isPrimary: boolean })[];
}

export interface AuditEvent {
  id: number;
  action: string;
  resourceType: string;
  resourceId: string;
  actorUser: { id: number; fullName: string; email: string } | null;
  occurredAt: string;
  details: Record<string, unknown> | null;
}

export type Panel = "departments" | "roles" | "staff" | "doctors";
export type Resource = Panel | "hospitals";
export interface Choice {
  active?: boolean;
  id: number;
  label: string;
}
