export interface PatientActor {
  userId: number;
  fullName: string;
  staffId: number | null;
  employeeCode: string | null;
}

export interface Patient {
  id: number;
  patientNumber: string;
  fullName: string;
  dateOfBirth: string;
  phone: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: PatientActor;
  updatedBy: PatientActor;
  timezone: string;
}
