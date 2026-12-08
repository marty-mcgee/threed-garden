import { NextRequest, NextResponse } from 'next/server';

import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { project } from '@/libraries/schema/project';
import { createProjectCreationSlug, installProjectModules } from '@/libraries/services/project/install-project-modules';
import { getProjectTemplate } from '@/libraries/services/project/project-templates';

const MAX_PROJECT_NAME_LENGTH = 120;
const MAX_PROJECT_DESCRIPTION_LENGTH = 2_000;

function boundedText(value: unknown, maximumLength: number): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  if (!normalized || normalized.length > maximumLength) return null;
  return normalized;
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: 'Invalid request body' }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const allowedKeys = new Set(['name', 'description', 'isPublic', 'templateKey']);
    if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
      return NextResponse.json({ success: false, error: 'Unexpected request field' }, { status: 400 });
    }

    const name = boundedText(input.name, MAX_PROJECT_NAME_LENGTH);
    const description = input.description === undefined || input.description === ''
      ? ''
      : boundedText(input.description, MAX_PROJECT_DESCRIPTION_LENGTH);
    const template = getProjectTemplate(input.templateKey);
    if (!name) {
      return NextResponse.json({ success: false, error: 'Project name is required and must not exceed 120 characters' }, { status: 400 });
    }
    if (description === null) {
      return NextResponse.json({ success: false, error: 'Project description must not exceed 2,000 characters' }, { status: 400 });
    }
    if (!template) {
      return NextResponse.json({ success: false, error: 'Unknown Project template' }, { status: 400 });
    }
    if (typeof input.isPublic !== 'boolean') {
      return NextResponse.json({ success: false, error: 'Project visibility is required' }, { status: 400 });
    }

    const userId = session.user.id;
    const isPublic = input.isPublic;
    const created = await db.transaction(async (tx) => {
      const [createdProject] = await tx.insert(project).values({
        userId,
        name,
        description: description || null,
        slug: createProjectCreationSlug(name),
        isActive: true,
        isPublic,
        metadata: { projectTemplateKey: template.key },
      }).returning();

      const moduleIds = await installProjectModules(tx, {
        projectId: createdProject.id,
        projectName: createdProject.name,
        userId,
        isPublic,
        modules: template.modules,
        names: { threed: `${name} ThreeD`, traffic: `${name} Traffic`, multimedia: `${name} Music` },
        description: `Created from the ${template.name} Project template.`,
        metadata: { projectTemplateKey: template.key },
      });

      return { project: createdProject, templateKey: template.key, moduleIds };
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error('Project template creation failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    return NextResponse.json({ success: false, error: 'Failed to create Project from template' }, { status: 500 });
  }
}
