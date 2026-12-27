import { isCrmStaffRole } from './crm-types';
import { isCrmUuid } from './crm-policy';

export function staffPasswordError(userId: unknown, password: unknown): string {
  if (!isCrmUuid(userId)) return 'Select a valid staff account.';
  if (typeof password !== 'string' || password.length < 10 || password.length > 128 || !password.trim()) {
    return 'New password must contain 10 to 128 characters.';
  }
  return '';
}

export const canChangeStaffPassword = (member: { userId: string; role: string; isEnvironmentOwner?: boolean }, actorId: string) =>
  member.userId !== actorId && !member.isEnvironmentOwner && isCrmStaffRole(member.role);
