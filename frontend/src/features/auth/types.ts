export interface Membership {
  hospital: { id: number; name: string; code: string };
  roles: string[];
  permissions: string[];
}

export interface CurrentUser {
  id: number;
  email: string;
  fullName: string;
  lastLoginAt: string | null;
  memberships: Membership[];
}

export interface LoginState {
  error?: string;
  email?: string;
}
