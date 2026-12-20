---
name: threed-release-and-test-sync
description: Prepare the next ThreeD Garden patch from Main with the ThreeD App Release skill, then guide synchronization and verification of the separate TEST installation. Use for release handoffs across the development and TEST localhost instances.
---

# ThreeD Release and TEST Sync

Use the development checkout for preparing the release. Use the TEST checkout for installing the published commit and verifying it on a different App origin.

| Role | Current workspace | App origin |
| --- | --- | --- |
| Main development | `E:/Sites/threedgarden/threed-garden` | `http://localhost:4444` |
| TEST developer | `C:/Users/Marty/Sites/threed-design` | `http://localhost:7777` |

These are Marty's current locations. If the TEST developer uses another machine, path, or port, substitute their values. Confirm the repository, remote, branch, and origin before operating in either checkout. Follow the checked-out [repository instructions](../../../AGENTS.md).

## Prepare the Patch on Main

1. Check Main's branch, HEAD, package and lockfile versions, working changes, and existing release draft. Resolve the next patch under the [ThreeD App Release skill](../prepare-threed-app-version/SKILL.md). Resume a prepared patch when appropriate. Use its release validation, final isolated `npm ci`, and handoff.
2. Identify the release commit by full SHA once it is on GitHub Main. Check the commit subject and `package.json` version against the handoff. A local draft, version bump, or commit that exists only on the developer's machine is insufficient for TEST sync. If publication is pending, finish the local handoff and report what TEST can prepare.
3. Keep Git writes and deployment within the release skill's approval boundary. Naming a TEST installation or asking for a release preparation does not authorize a push, deployment, or modification of that checkout.

## Sync the TEST Checkout

- Inspect `git status --short --branch`, `git diff`, the checked-out SHA, and the remote. Preserve local edits. If they are only custom port changes, show the developer the diff and use the launch command below going forward. Have the developer preserve or explicitly discard the reviewed edits before updating. If the checkout has other edits or diverged commits, resolve with the owner or use a clean separate clone. Preserve environment files and TEST data.
- Once the intended commit is published on Main and the TEST checkout is ready, the TEST developer can run the commands below. Use the verified full SHA. Run each stage only after the preceding stage succeeds.

  ```powershell
  Set-Location 'C:/Users/Marty/Sites/threed-design'
  $releaseCommit = 'PASTE_FULL_RELEASE_SHA_HERE'
  if ($releaseCommit -notmatch '^[0-9a-f]{40}$') { throw 'Enter the full release SHA.' }
  $testBranch = git branch --show-current
  if ($LASTEXITCODE -ne 0 -or $testBranch -ne 'main') { throw 'Open the TEST checkout on main.' }
  $testChanges = git status --porcelain
  if ($LASTEXITCODE -ne 0 -or $testChanges) { throw 'Review and preserve TEST changes before syncing.' }
  git fetch origin
  if ($LASTEXITCODE -ne 0) { throw 'Could not fetch origin.' }
  git merge-base --is-ancestor $releaseCommit origin/main
  if ($LASTEXITCODE -ne 0) { throw 'The release is not verified on origin/main.' }
  git merge-base --is-ancestor HEAD $releaseCommit
  if ($LASTEXITCODE -ne 0) { throw 'TEST cannot fast-forward to this commit.' }
  git merge --ff-only $releaseCommit
  if ($LASTEXITCODE -ne 0 -or (git rev-parse HEAD) -ne $releaseCommit) { throw 'TEST did not reach the intended release.' }
  npm ci
  if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
  ```

  If TEST is already ahead of the requested SHA, confirm which revision should run. If a shallow checkout lacks the history to verify ancestry, fetch more history from the verified remote and retry. Before syncing, inspect the target commit's `.nvmrc` and `packageManager` for the required Node and npm versions. Codex may perform Git writes in TEST only when the operator explicitly authorizes the named operation and target. The developer manages the active dependency install and starts or restarts the App.

## Verify TEST

- Keep TEST's `DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, and provider settings local to TEST. The auth URL should match its origin, including the port. Use a separate browser profile for TEST sign-in. Follow release-specific schema prerequisites against the TEST database only. Use [fresh database bootstrap](../../../docs/developers/LOCAL_DEVELOPMENT.md#fresh-developer-database) for an empty database.
- Launch TEST from its own root with the chosen port. This supports port 7777 without a `package.json` change.

  ```powershell
  node node_modules/next/dist/bin/next dev --port 7777
  ```

- Verify TEST's running version, the release-specific change, and any authorized signed-in workflow. For First Super Admin setup on a fresh TEST database, use the [browser installer](../../../docs/developers/SUPER_ADMIN_BOOTSTRAP.md#set-up-the-first-super-admin) and verify `/app/install` closes after setup. Report the target version, Main SHA, TEST SHA and URL, completed checks, and the first pending gate. Report production deployment independently of localhost results.
