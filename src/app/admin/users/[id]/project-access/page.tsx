import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ProjectAccessHeader } from './ProjectAccessHeader';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { project, projectUserPermissions as grants } from '@/libraries/schema/project';
import { lockUsersAdmin, readAdminUser, UserAdminError } from '@/libraries/services/users/admin';

export const dynamic = 'force-dynamic';

export default async function ProjectAccessPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const actorId = (await auth())?.user?.id;
  if (!actorId) redirect('/auth/sign-in');
  const { id } = await params;
  const path = '/admin/users/' + encodeURIComponent(id);
  const target = await readAdminUser(actorId, id).catch(error => {
    if (error instanceof UserAdminError && [403, 404].includes(error.status)) notFound();
    throw error;
  });
  if (!target || target.isDeleted) notFound();
  const [permissions, projects] = await Promise.all([
    db.select({ projectId: grants.projectId, role: grants.role, projectName: project.name })
      .from(grants).leftJoin(project, eq(grants.projectId, project.id))
      .where(eq(grants.userId, id)).orderBy(asc(project.name), asc(project.id)),
    db.select({ id: project.id, name: project.name }).from(project).orderBy(asc(project.name), asc(project.id)),
  ]);
  const { status } = await searchParams;

  async function save(form: FormData) {
    'use server';
    const actor = (await auth())?.user?.id;
    if (!actor) redirect('/auth/sign-in');
    const raw = form.get('project');
    const role = form.get('role');
    const projectId = raw === 'all' ? null : typeof raw === 'string' && /^[1-9]\d{0,9}$/.test(raw) ? Number(raw) : NaN;
    if ((projectId !== null && (!Number.isInteger(projectId) || projectId > 2147483647)) ||
        (role !== 'contributor' && role !== 'editor' && role !== 'remove')) {
      redirect(path + '/project-access?status=invalid');
    }
    try {
      await db.transaction(async tx => {
        await lockUsersAdmin(tx, actor);
        const [account] = await tx.select({ id: User.id }).from(User)
          .where(and(eq(User.id, id), eq(User.isDeleted, false))).for('share');
        if (!account) throw new UserAdminError(404, 'User unavailable.');
        const scope = projectId === null ? isNull(grants.projectId) : eq(grants.projectId, projectId);
        if (role === 'remove') {
          await tx.delete(grants).where(and(eq(grants.userId, id), scope));
          return;
        }
        if (projectId !== null) {
          const [existing] = await tx.select({ id: project.id }).from(project)
            .where(eq(project.id, projectId)).for('share');
          if (!existing) throw new UserAdminError(404, 'Project unavailable.');
        }
        await tx.insert(grants).values({ userId: id, projectId, role }).onConflictDoUpdate({
          target: projectId === null ? grants.userId : [grants.userId, grants.projectId],
          targetWhere: projectId === null ? sql`${grants.projectId} is null` : sql`${grants.projectId} is not null`,
          set: { role },
        });
      });
    } catch {
      redirect(path + '/project-access?status=failed');
    }
    redirect(path + '/project-access?status=saved');
  }

  return <div className="space-y-3">
    <ProjectAccessHeader userHref={path} />
    <section className="admin-editor-panel space-y-3 rounded-md border p-3 text-sm">
      <h2 className="font-semibold">{target.name || target.email}</h2>
      <p className="text-muted-foreground">A Project-specific grant takes precedence over All Projects. Both roles can read through supported Project routes. Editors can also update Project names and descriptions through the Project API.</p>
      {status === 'saved' && <p role="status">Project grant saved.</p>}
      {(status === 'failed' || status === 'invalid') && <p role="alert">Unable to save the Project grant. Check the User, Project and role.</p>}
      <form action={save} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">Scope<select name="project" className="h-8 rounded-md border bg-background px-2">
          <option value="all">All Projects</option>
          {projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label className="grid gap-1">Role<select name="role" className="h-8 rounded-md border bg-background px-2">
          <option value="contributor">Contributor</option><option value="editor">Editor</option>
        </select></label>
        <Button type="submit" size="sm">Save grant</Button>
      </form>
      {permissions.length ? <ul className="divide-y rounded-md border">{permissions.map(item => (
        <li key={item.projectId ?? 'all'} className="flex flex-wrap items-center justify-between gap-2 p-2">
          <span>{item.projectName ?? 'All Projects'} · <span className="capitalize">{item.role === 'blocked' ? 'Blocked by Project Owner' : item.role}</span></span>
          <form action={save}>
            <input type="hidden" name="project" value={item.projectId ?? 'all'} />
            <Button type="submit" name="role" value="remove" variant="outline" size="sm">Remove grant</Button>
          </form>
        </li>
      ))}</ul> : <p className="text-muted-foreground">No Project grants.</p>}
    </section>
  </div>;
}
