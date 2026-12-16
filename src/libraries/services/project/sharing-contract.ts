export function projectShareId(value: unknown) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= 2147483647 ? id : null;
}

export function isProjectInvitationId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export const PROJECT_INVITATIONS_PATH = '/admin/projects/invitations';
export const PROJECT_INVITATIONS_SIGN_IN_PATH = '/auth/sign-in?from=admin-project-invitations';

export function projectInvitationPath(id: unknown) {
  return isProjectInvitationId(id) ? `${PROJECT_INVITATIONS_PATH}?invite=${id}#invite-${id}` : PROJECT_INVITATIONS_PATH;
}

export function projectSharePath(projectId: number | string) {
  return `/admin/projects/${projectId}/share`;
}

export const PROJECT_SUPPORT_MINUTES = 30;
export const PROJECT_INVITATION_DAYS = 7;

export function projectShareRoleLabel(role: 'support' | 'contributor' | 'editor') {
  if (role === 'support') return 'Temporary Support';
  return role === 'editor' ? 'Editor' : 'Contributor';
}
