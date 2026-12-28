# v0.51.x — Save, Recovery & Project Continuity

Completed roadmap following [v0.50.9](../releases/v0.50.9.md). Milestones are review points. See the combined [v0.51.0 release record](../releases/v0.51.0.md).

## What a user should be able to tell

After editing, a user should know what changed, where it was saved, and what to do if confirmation never arrives. A returning owner should be able to reopen the right Project or recover an earlier version without overwriting the original.

Start with App Settings. Marty saw “Failed to fetch” in a temporary capture window and confirmed saving worked in regular Edge. A missing response alone cannot establish whether the server committed a write. Use this case to review feedback without assuming a database failure or a defect in Project Save.

## Review sequence

| Milestone | Focus | Acceptance |
| --- | --- | --- |
| v0.51.0 | Baseline | Record the current App Settings and Project Save states in a desktop and narrow layout. Use fixtures for failed requests. Identify one confusing state and retain examples that already work. |
| v0.51.1 | App Settings | Show which section still needs attention beside Save Changes. A blocked request keeps the draft. A confirmed icon save clears only its own pending state. Distinguish saved but disabled overrides from unsaved edits. |
| v0.51.2 | Partial saves | Simulate success in one section followed by failure in another. A retry skips confirmed sections. Explain which changes are browser-only, personal or installation-wide. |
| v0.51.3 | Project Save | Review one Scene control through editing, saving and completion. Prevent duplicate submission. Only show success for the confirmed revision. Newer edits stay pending. |
| v0.51.4 | Interrupted saves | Exercise offline, lost response after commit, stale revision and expired access separately. Preserve drafts, explain the safe next action and avoid automatic resubmission or destructive reload. |
| v0.51.5 | Leaving the Scene | Check Back, Project switching and navigation while edits are pending. Cancel keeps the current Project and edits. A clean exit after a confirmed save needs no warning. |
| v0.51.6 | Reopen from Dashboard | Distinguish similarly named owned and shared Projects. Reopen a saved fixture and verify its identity, Design changes, estimate and supported view state. Keep manual preview images. |
| v0.51.7 | Version recovery | An owner can identify the source version and recover it into a separate Project. Verify the original remains unchanged and collaborators cannot access owner history. |
| v0.51.8 | Review and handoff | Check that users can tell a saved client review from current Project edits and collaborator comments. Verify access with separate fixture accounts and keep private discussion out of client views. |
| v0.51.9 | Documentation and acceptance | Update affected guides with real App captures. Repeat the complete save, reopen and recovery journey on desktop and mobile. Record remaining gaps before proposing one combined release. |

## First review

At [/admin/settings](../../src/components/admin/settings/SettingsManager.tsx), trace the [Header icon editor](../../src/components/settings/MetaTagsSettings.tsx) through the existing shared Save Changes action. Compare the same view at 1440px and 375px, in both themes, with keyboard navigation. Record the visible message, pending sections, enabled actions and retained values for each case.

1. Change one valid icon color, confirm the save and reopen the saved fixture.
2. Block the request before it reaches the mock server. Check that the draft remains editable.
3. Commit to the fixture but drop the response. Check that the UI avoids claiming either success or failure without evidence. Verify the saved revision independently before any retry.
4. Save the icon successfully and fail a separate Module appearance edit. Check that the user can identify exactly what remains.

Show Marty one before-and-after comparison at a time. Keep the existing UI where it passes. Review each proposed change before repeating it elsewhere.

## Implementation boundaries

- Follow the [App architecture](app-module-architecture.md), [visual review approach](threed-app-visual-refinements.md) and [Admin Blueprint](../agents/skills/apply-threed-admin-page-blueprint/SKILL.md). Keep each editor responsible for its own validation and permissions.
- Preserve explicit [Scene Save](../../src/app/dashboard/scene/SceneWorkspace.tsx), existing transactions, revision checks, Undo, selection and the persistent Canvas. Keep [Project history](../../src/app/dashboard/ProjectHistory.tsx) and [recovery](../../src/app/dashboard/SavedProjectTemplate.tsx) owner-only.
- No new storage, automatic saves, live database tests, billing enforcement or changes to access rules are proposed. Keep release synchronization and Production verification separate.
- Start with the existing meta-tags, workspace-settings and dashboard-project-discovery validation tasks as applicable. Use mocked writes and record browser evidence separately from Developer acceptance. Follow the [Learn Art requirement](../developers/LEARN_ART_IMAGE_REQUIREMENT.md) for guide captures.
