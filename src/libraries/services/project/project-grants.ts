import { and, eq, getTableName, or, sql } from 'drizzle-orm';
import { User } from '@/libraries/schema/auth';
import { project, projectUserPermissions as grants, projectThreedMarkers } from '@/libraries/schema/project';

/** Dashboard indicator only. Account-wide access and invitations are separate. */
export function directCollaboratorCount(viewer: string) {
  const outer = sql.identifier(getTableName(project));
  return sql<number | null>`case when ${outer}.${sql.identifier(project.userId.name)} = ${viewer} then (
    select count(*)::integer from ${grants}
    where ${grants.projectId} = ${outer}.${sql.identifier(project.id.name)}
      and ${grants.userId} <> ${viewer}
      and ${grants.role} in ('contributor', 'editor')
      and exists (
        select 1 from ${User}
        where ${User.id} = ${sql.identifier(getTableName(grants))}.${sql.identifier(grants.userId.name)}
          and ${User.isActive} = true and ${User.isDeleted} = false
      )
  ) end`;
}

/** An explicit Project grant overrides the account-wide fallback. */
export function hasProjectGrant(userId: string, editorOnly = false) {
  return sql<boolean>`exists (
    select 1 from ${User}
    where ${User.id} = ${userId} and ${User.isActive} = true and ${User.isDeleted} = false
  ) and coalesce((
    select ${grants.role} from ${grants}
    where ${grants.userId} = ${userId}
      and (${grants.projectId} = ${sql.identifier(getTableName(project))}.${sql.identifier(project.id.name)} or ${grants.projectId} is null)
    order by ${grants.projectId} nulls last limit 1
  ) in (${'editor'}, ${editorOnly ? 'editor' : 'contributor'}), false)`;
}

/** Requires the Project and marker tables in scope. Ownership remains on the marker. */
export function canManageProjectModelPlacement(userId: string) {
  return and(eq(projectThreedMarkers.markerType, 'models'), or(
    eq(project.userId, userId),
    hasProjectGrant(userId, true),
    and(eq(projectThreedMarkers.userId, userId), hasProjectGrant(userId)),
  ));
}
