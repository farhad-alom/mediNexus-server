import { Role } from "@prisma/client";

export const PERMISSIONS = {
  APPOINTMENT_BOOK_OWN: "appointment:book_own",
  APPOINTMENT_BOOK_ANY: "appointment:book_any",
  APPOINTMENT_CANCEL_OWN: "appointment:cancel_own",
  QUEUE_CHECK_IN: "queue:check_in",
  QUEUE_MANAGE_OWN: "queue:manage_own",
  DOCTOR_MARK_UNAVAILABLE: "doctor:mark_unavailable",
  REPORT_CREATE_UPDATE: "report:create_update",
  REPORT_APPROVE: "report:approve",
  REPORT_VIEW_OWN: "report:view_own",
  REPORT_VIEW_FOR_APPROVAL: "report:view_for_approval",
  REPORT_VIEW_ALL: "report:view_all",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  [Role.PATIENT]: [
    PERMISSIONS.APPOINTMENT_BOOK_OWN,
    PERMISSIONS.APPOINTMENT_CANCEL_OWN,
    PERMISSIONS.REPORT_VIEW_OWN,
  ],
  [Role.RECEPTIONIST]: [
    PERMISSIONS.APPOINTMENT_BOOK_ANY,
    PERMISSIONS.QUEUE_CHECK_IN,
    PERMISSIONS.DOCTOR_MARK_UNAVAILABLE,
  ],
  [Role.DOCTOR]: [
    PERMISSIONS.QUEUE_MANAGE_OWN,
    PERMISSIONS.REPORT_APPROVE,
    PERMISSIONS.REPORT_VIEW_FOR_APPROVAL,
  ],
  [Role.LAB_STAFF]: [
    PERMISSIONS.REPORT_CREATE_UPDATE,
    PERMISSIONS.REPORT_VIEW_ALL,
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
