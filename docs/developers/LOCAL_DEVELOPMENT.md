# Local Development

## Setup

Use Node.js 24.x and the npm version declared by `packageManager` in `package.json` (currently 11.6.2). `.nvmrc` selects Node 24; `package-lock.json` is the dependency lockfile and must be committed with dependency changes. Use `npm ci` for clean local installations and CI. CI explicitly installs the declared npm version before `npm ci`, then checks that installation leaves the committed lockfile unchanged. Use `npm install` with the same npm version only when intentionally changing dependencies and review the resulting lockfile delta. Different npm versions can rewrite lockfile metadata even when installation succeeds.

Install dependencies from the repository root.

```sh
npm ci
```

Create an untracked `.env.local` in the app root. Set these runtime values for your installation.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Connection string for the database the running ThreeD App uses. |
| `NEXTAUTH_URL` | App origin. Use `http://localhost:4444` for the default local server. |
| `NEXTAUTH_SECRET` | A secret generated for this installation to protect authentication sessions. |
| `THREED_INSTALL_ADMIN_EMAIL` | The verified email eligible for first Super Admin setup at `/app/install`. Set only while initializing this installation. |

For Neon connections, replace `sslmode=require` with `sslmode=verify-full` in `DATABASE_URL` and, if used, `THREED_BOOTSTRAP_DATABASE_URL`. Keep any other URL parameters, such as `channel_binding=require`. This makes certificate and hostname verification explicit and clears the node-postgres SSL-mode warning. Restart the local App after changing `.env.local`. [Neon connection guidance](https://neon.com/docs/guides/fly)

For a new database, complete [Fresh Developer Database](#fresh-developer-database) before starting the App. With an initialized ThreeD database, you can start the App as soon as the runtime settings are in place.

```sh
npm run dev
```

Open [localhost:4444](http://localhost:4444). To create your first local User or enable verified signup, follow [Public Signup Protection](#public-signup-protection). On a fresh installation, open `/app/install` to create or sign in to a verified account and finish [First Super Admin Setup](SUPER_ADMIN_BOOTSTRAP.md#set-up-the-first-super-admin). Optional content has its own setup through the [Learn starter guides](THREED_LEARN.md#guide-setup), [Multimedia seed import](#multimedia-seed-import), and [Traffic module import](#traffic-module-import).

`npm start` is a shortcut for the same development server. `npm run build` creates a production build and exits. Run `npm run next:start` to serve it. Production builds use Turbopack worker threads on supported Node versions to avoid opening loopback TCP ports for compiler workers. Next.js falls back to child processes on Node versions affected by its worker-thread teardown warning.

## Fresh developer database

1. Create a separate PostgreSQL database for this installation with an empty `public` schema. In Neon, select the intended development project, branch, and database in **Connect**. Turn off **Connection pooling** to copy the direct connection string.
2. Set the two database variables in `.env.local`. Both must refer to the same new development database.

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | The App's runtime connection string. A direct URL works for a simple local setup. A pooled URL can be used for the running App. |
   | `THREED_BOOTSTRAP_DATABASE_URL` | The direct connection string for the one-time schema install. If `DATABASE_URL` is already a direct URL for this database, copy the same value here. |

   A typical local `.env.local` uses the same value twice.

   ```dotenv
   DATABASE_URL=<direct-development-database-url>
   THREED_BOOTSTRAP_DATABASE_URL=<direct-development-database-url>
   ```

3. Install the schema from the repository root with **`npm run db:bootstrap`**. When you keep the target in `.env.local`, use Node to load that file and run the script entry point directly.

   ```sh
   node --env-file=.env.local --import tsx src/libraries/scripts/bootstrap-fresh-database.mts
   ```

   When the target is already set in the shell or CI process, run the npm command directly.

   ```sh
   npm run db:bootstrap
   ```

   Plain `npm run db:bootstrap` reads `THREED_BOOTSTRAP_DATABASE_URL` from the process environment. It needs the explicit bootstrap target because an existing `DATABASE_URL` could point to a shared or production database. With `--env-file`, Node gives a previously exported variable precedence, so confirm that any exported bootstrap target points to your new database.
4. Wait for `Created the ThreeD schema and Album association cleanup. ThreeD App DB installed successfully.` You can then remove the one-time `THREED_BOOTSTRAP_DATABASE_URL` setting and run the App with `DATABASE_URL`.

The bootstrap generates the schema from the checkout's Drizzle definitions, installs it and the Album association cleanup triggers in one transaction, and refuses a database with existing objects in `public`. Users and starter content are created separately. Use [Database Schema Commands](#database-schema-commands) for work on an existing database.

`npm run validate -- drizzle-workflow` exercises the same bootstrap in in-memory PostgreSQL without development credentials.

## Database schema commands

For a fresh installation, use [Fresh Developer Database](#fresh-developer-database). The `db:migrate` script prints development guidance. For schema work on an existing database, run the native Drizzle Kit commands from the repository root.

```bash
npm run db:generate
npm run db:push
```

Both use the installed Drizzle Kit CLI and the central `src/libraries/schema/index.ts`, which exports the authoritative ThreeD schema at `src/libraries/schema/threed/index.ts`.

`db:generate` selects [src/libraries/drizzle/drizzle.generate.config.ts](../../src/libraries/drizzle/drizzle.generate.config.ts). It needs no database credentials or connection and writes SQL/snapshots under the existing ignored `drizzle/` directory. It compares the current schema with the latest local snapshot; a fresh checkout without snapshots generates an initial baseline. In this checkout, the existing v0.22.25 baseline produced `drizzle/0001_threed_simulation_results.sql`, containing only the v0.22.27 result table, constraints and indexes. Generation does not apply SQL.

`db:push` selects [src/libraries/drizzle/drizzle.config.ts](../../src/libraries/drizzle/drizzle.config.ts), which reuses the same schema settings and loads `.env.local`, then `.env` as a fallback. An already supplied process `DATABASE_URL` takes precedence. Push prints its proposed SQL and requires native strict confirmation. It compares the **whole current Drizzle schema** with the connected database; it does not replay files from `db:generate`. No SQL Editor or third-party application is required. The database is selected by `DATABASE_URL`, not by the Git branch. See the official [generate](https://orm.drizzle.team/docs/drizzle-kit-generate) and [push](https://orm.drizzle.team/docs/drizzle-kit-push) references.

`npm run db:studio` explicitly selects the same live configuration as `db:push`. Moving the configurations under `src/libraries/drizzle/` does not change the root-relative schema, generated-output or environment-file paths. Studio connects to the configured database and is not an offline validation command.

Before a push, verify the intended Neon project, branch and database behind `DATABASE_URL`, then review every proposed statement. The User confirmed that this checkout and Vercel Production use the same Neon `DATABASE_URL`; a local `db:push` therefore changes the live database. Verify the actual connection before accepting any proposal. The seed script's `--confirm-development` flag does not establish branch isolation. For v0.22.4, [the release handoff](../releases/v0.22.4.md) records the shared-database comparison. The Scenario table already exists; the broader Drizzle proposal remains unaccepted. Apply schema changes only when that specific change and target have been authorized.

Older databases may have `idx_project_threed_markers_typed_runtime` as a standalone unique index. The current schema declares a unique constraint with that same name so PostgreSQL can create the group placement foreign key during bootstrap. For an existing database upgrade, review attaching the existing index with `ALTER TABLE public.project_threed_markers ADD CONSTRAINT idx_project_threed_markers_typed_runtime UNIQUE USING INDEX idx_project_threed_markers_typed_runtime` before approving any push that proposes changing it. The attachment preserves the index used by the existing foreign key.

Subsequent evidence, October 5: the Developer supplied successful v0.22.27 and v0.22.28 native pushes. The earlier unaccepted-proposal status above is historical. The pushes included Results/Assembly schema creation, Scenario-link removal and other App-schema reconciliation. See the [v0.22.28 handoff](../plans/v0.22.28-release-handoff.md) for exact evidence and limits. Generation remains a local snapshot comparison; push remains a whole-App live comparison. The agent did not execute or independently inspect those live pushes.

October 5, 2026: the Developer requested this native npm workflow for v0.22.27, replacing the earlier manual SQL Editor recommendation. The agent validated actual offline generation, matching result SQL, shared config/connection precedence, TypeScript, 64-task CI and a guarded npm build (135 pages). No live push or database comparison was executed. The generated files remain locally ignored under the existing repository policy; retain snapshots for incremental generation. Do not use the historical initial baseline through a migration runner against an existing database; `db:migrate` remains the existing informational script.

## Multimedia seed import

`npm run multimedia:import -- --user-id=<existing-user-id> --file src/libraries/data/multimedia/seed-data.json` validates the JSON and previews album/track counts without opening a database connection. Add `--commit` only after confirming the target user and database; the standalone write path loads `.env.local` before opening the shared database client. The importer creates missing albums and tracks by owner-scoped natural keys and skips existing matches on rerun. This checkout's database is also used by Vercel Production, so a committed import writes live data.

## Traffic module import

`npm run traffic:import -- --user-id=<existing-user-id>` validates `src/libraries/data/traffic/seed-data.json` and previews its module and Project-assignment counts without opening a database connection. An optional `--file <path>` selects another version-1 JSON file. Add `--commit` to create missing Traffic modules and their explicitly listed `projectIds` in one database transaction. Every requested Project must belong to the target user. Existing modules and assignments are preserved on rerun; an existing slug owned by another user causes the import to fail. The included seed creates the private, active `ThreeD Traffic` module with no Project assignments. The checkout's database is shared with Vercel Production, so `--commit` writes live data.

## Public Signup Protection

Public signup requires a Cloudflare Turnstile widget and an Upstash Redis REST database. Configure these App server environment variables before deployment. Use keys and a Redis database for the environment you are deploying.

| Variable | Value |
| --- | --- |
| `TURNSTILE_SITE_KEY` | Site key for the Turnstile widget. The signup page sends this public key to the browser. |
| `TURNSTILE_SECRET_KEY` | Server-side secret for the same widget. |
| `TURNSTILE_HOSTNAME` | The signup hostname authorized in the Cloudflare widget. For production, use `threedgarden.com`. Omit the scheme and port. |
| `UPSTASH_REDIS_REST_URL` | The HTTPS origin for the Upstash Redis REST endpoint. |
| `UPSTASH_REDIS_REST_TOKEN` | Server-side REST token with permission to update counters and claim challenge tokens. |

The signup API allows 20 requests per client address every 10 minutes and five verified attempts per normalized email every hour. These limits apply across App instances and return HTTP 429 with `Retry-After`. The API trusts Vercel's forwarded client address only in a Vercel deployment. Requests without a trusted client address share a limit. Redis keys contain keyed digests. Each successful Turnstile token can be claimed once.

Incomplete provider settings or provider failures keep public account creation closed. Existing sign-in and authorized Super Admin account creation use their existing workflows.

For isolated development on loopback, leave the five provider variables unset and set `THREED_SIGNUP_ALLOW_UNPROTECTED_LOCAL=1`. This setting applies only to the Next.js development server outside Vercel. Run `npm run validate -- signup` for offline checks with mocked providers. To exercise the real widget locally or on a preview, use a development Turnstile widget configured for that environment’s hostname.

In Vercel Firewall, scope a rate-limit rule to `POST /api/auth/register` on the production hostname. The App limits also run inside the API. Use the [Firewall documentation](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) to configure and review the edge rule.

### Email Ownership Verification

ThreeD can require an emailed code before creating a new public account. Create a verified sender domain in [Resend](https://resend.com/docs/dashboard/domains/introduction) and use an API key with Sending Access scoped to that domain. Keep the existing Turnstile and Upstash configuration enabled.

| Variable | Value |
| --- | --- |
| `RESEND_API_KEY` | Server-side Resend sending key. |
| `THREED_SIGNUP_FROM_EMAIL` | Verified sender, such as `ThreeD Garden <signup@example.com>`. |
| `THREED_SIGNUP_REQUIRE_EMAIL_VERIFICATION` | Set to `1` after verifying email delivery in a development or preview environment. |

The app sends a 15-minute code after the visitor completes Turnstile. The visitor enters the code, their name, and a new password in the signup form. Code consumption and account creation share one database transaction. Sign-in for existing users and account creation by Super Admins use their existing paths. The feature uses the existing Auth schema.

An unset rollout flag keeps the current Turnstile signup flow. With the flag enabled, missing mail configuration closes public signup. In the preview environment, send a code to a mailbox you control and verify account creation before enabling the flag in Production.

### Signup Abuse Checks

Run `npm run validate -- signup` for the bounded offline traffic fixture. It checks both rate limits, recovery in the next window, and legitimate signup requests continuing from a separate source. Turnstile, Redis and mail delivery are simulated. The verification and account writes use an in-memory PostgreSQL database.

In Production, use Vercel Firewall traffic and Function logs for `POST /api/auth/register` to observe real demand and distinguish edge rate limits from application responses. Begin with a scoped rate-limit rule in Log mode, then review legitimate traffic before enforcing an edge limit. Track 429 responses, 5xx responses, and signup latency. Use an isolated preview with a separate database, Redis instance, and mail credentials for traffic replays. [Vercel rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)

## Browser Captures

Use Node 24 and the repository's npm version. Install the Playwright browser explicitly, then run the server-free recording smoke test:

```powershell
npm ci
npx playwright install chromium
npm run test:browser
```

GitHub Actions runs the smoke test on Ubuntu when a pull request to `main` or a push to `main` changes Playwright tests, configuration, conversion scripts, or dependency inputs. You can also launch **Playwright smoke** from the Actions tab. The workflow exports the fixture through `capture:convert` and checks that both the H.264 MP4 and WebP poster retain the 640 × 360 capture size. After the checks pass, the workflow uploads four files to the `playwright-smoke` artifact. The source PNG and WebM and the converted MP4 and WebP are kept for seven days. Browser replay archives and other generated test files stay in the runner's workspace. [Workflow](../../.github/workflows/playwright-smoke.yml)

### Measure Scene graphics performance

With the local App running, use a public Project to measure Scene readiness and idle frame intervals. The benchmark opens one guest browser, blocks write requests, and checks hardware acceleration before opening the Project. It reports the Canvas backend, tracked graphics memory, resource counts, and buffer size. Use Reduced Graphics first for large scenes.

```sh
npx playwright install firefox
node --import tsx tests/playwright/scene-benchmark.ts edge 21 low
node --import tsx tests/playwright/scene-benchmark.ts firefox 8 low
```

Project 21 is the Soccer Scene and Project 8 is the Farm Demo. Edge uses the installed browser. Set `THREED_CAPTURE_HEADED=1` if your browser exposes hardware acceleration only in a visible window. Compare measurements with the same browser, Project, and graphics setting. Review the private Starter workflow separately using its signed-in owner.

### Export demo recordings

Install FFmpeg and FFprobe for export. The converter checks `THREED_FFMPEG_PATH` and `THREED_FFPROBE_PATH` in the command environment first, then looks for the executables in the ignored `reference/capture-tools/` folder, and finally searches `PATH`. For a local Windows setup, place `ffmpeg.exe` and `ffprobe.exe` directly in that folder. Linux and macOS use `ffmpeg` and `ffprobe` without the `.exe` extension. The FFmpeg build must support H.264 via `libx264` and WebP via `libwebp`. Playwright uses its own separately installed recording helper.

With the local App running, use `npx playwright test --project=first-project` to check the public Home and Learn pages, guest signup navigation, and private ThreeD Starter creation at phone and desktop widths. The onboarding test uses a mock session and Project creation response, then checks the Scene destination. The graphics recovery test disables WebGPU and WebGL in the test browser and checks that the walkthrough opens in a new tab and that the original Project switches to 2D. The video recovery test simulates a video file delivery failure and checks that the poster stays visible and Retry requests a fresh playback response. Use the same loopback URL and browser options as the demo commands below.

To verify export locally, run `npm run capture:convert -- "<folder>"` after the smoke test. Use the folder under `test-results/playwright/` that contains `capture.webm` and `02-scene.png`. The exporter verifies both files before saving `demo.mp4` and `poster.webp`.

In the local development App, a signed-in Super Admin can open **Scene → Multimedia → Playwright** and select **Record Now**. Project 20 offers **Design to 3D**. Project 21 offers the sequential and simultaneous **Soccer Run + Kick** demos. The recorder opens a separate guest browser, runs one demo at a time, and reports its local video and poster folder. Publishing these files to Multimedia or Learn remains a separate step.

With the local App already running, capture the public Project 20 walkthrough:

```powershell
npm run capture:demo
```

The command opens `http://localhost:4444/dashboard/scene?projectId=20&view=design` in a fresh guest session, waits for the Scene, and records the Design-to-3D switch. Each run creates a directory under `reference/captures/` containing `capture.webm`, `01-design.png`, `02-scene.png`, `demo.mp4`, and `poster.webp`. The terminal reports the render backend and MP4 dimensions and duration. A capture failure preserves any files already recorded.

To build and record a private starter Soccer Scenario, run `npm run capture:starter-scenario` with the local App running and Microsoft Edge installed. Sign in in the dedicated Edge window. The recorder creates a ThreeD Starter Project with Flat Grass, one Character, and one movable ball, then saves the Run to the Ball and Kick the Ball Simulations in order. After both saved results pass verification, it exports an MP4 and WebP poster under `reference/captures/`.

Set `THREED_CAPTURE_STARTER_SCENARIO_ID` to replay an existing private starter Scenario with the same account.

Set `THREED_CAPTURE_BASE_URL` for a different loopback HTTP address. Public demo commands use Playwright's full Chromium in headless mode. Set `THREED_CAPTURE_BROWSER=edge` to use installed Edge or `THREED_CAPTURE_HEADED=1` to see the browser during recording. Play the export to check the first and final views before adding it to documentation.

To capture the public Project 21 **Soccer Run + Kick** Scenario from the running local App:

```powershell
npm run capture:scenario
```

The command opens the Project in a fresh guest browser context and blocks HTTP writes. It runs the saved Scenario once, verifies all six results in order, then exports an MP4 and WebP poster. Each run has its own `reference/captures/project-21-soccer-run-and-kick-*` folder. On a failure, check the terminal output and any screenshots or raw WebM in that folder. The browser smoke suite also checks the Scenario's completion assertions using a server-free fixture.

If Chromium stalls while loading the Scene on Windows, use installed Edge for the capture. The Project 21 milestone replay completed with headless Edge and WebGPU.

```powershell
$env:THREED_CAPTURE_BROWSER = 'edge'
npm run capture:scenario
```

To try offline replay, first record both public guest sessions from a running local production-mode build into a fresh ignored directory. A Next.js development server uses a debug WebSocket for hydration, and the HTTP archive covers only the captured request and response traffic. Keep the archives local because they contain the browser's recorded responses and resource URLs.

```powershell
$env:THREED_CAPTURE_RECORD_HAR = 'reference/captures/demo-archive-01'
npm run capture:demo
npm run capture:scenario
Remove-Item Env:THREED_CAPTURE_RECORD_HAR
```

The browser demo must pass before its archive appears in the output directory. If one recording fails, rerun that demo with the same archive directory after correcting the failure. An existing successful archive is preserved.

Replay with the same App base URL and browser settings used for recording. Playwright loads the captured App and assets from the archives, blocks unmatched requests, and runs the original demo checks and exports.

```powershell
$env:THREED_CAPTURE_REPLAY_HAR = 'reference/captures/demo-archive-01'
npm run capture:demo
npm run capture:scenario
Remove-Item Env:THREED_CAPTURE_REPLAY_HAR
```

Refresh the archives when the App or Project changes. Offline playback verifies the captured App revision and the demo workflow. Use a run against the current App to verify a new build.

To regenerate the MP4 and poster from the source captures:

```powershell
npm run capture:convert -- "reference/captures/<run-directory>"
```

See the [ThreeD video capture skill](../agents/skills/capture-example-video-output/SKILL.md) for documentation review and publication.

## Validation

Use the repository's narrow-first ladder:

```bash
git diff --check
npm run typecheck
```

Run `npm run validate -- assets` when the external animation manifest or production animation files change. Run `npm run build` for routing, bundling, server/client boundary, or release-readiness changes.

Run `npm run validate -- farmbot-crypto` for FarmBot credential/configuration work. For read-only MQTT work, also run `npm run validate -- threed-mqtt`, `npm run validate -- farmbot-worker`, and `npm run validate -- farmbot-mqtt-persistence` as applicable. Local FarmBot credentials require server-only `FARMBOT_CREDENTIAL_KEY_VERSION` and matching `FARMBOT_CREDENTIAL_KEY_V<n>` configuration. Never commit key values or JWTs.

Run `npm run validate -- farmbot-command-policy` for Phase 3 semantic intent or lifecycle-policy work. This check is offline and must remain free of database, broker, and hardware access.

The read-only worker runs separately with `npm run farmbot:mqtt-worker`. Its private `THREED_MQTT_*` configuration is documented in [FarmBot Adapter for ThreeD MQTT Services](FARMBOT_MQTT_WORKER.md). Use distinct App-to-worker and worker-to-App signing keys. The old global FarmBot environment-token workflow is not the v0.18.1b integration path.

The complete policy and manual ThreeD checklist are in [Agent Validation](../agents/VALIDATION.md).

## Native input validation and dependency refresh

The App validates runtime input with explicit TypeScript parsers and small shared checks in `src/libraries/utils/input-validation.ts`. Keep validation in the owning domain contract; TypeScript types alone do not validate incoming JSON. Preserve strict request fields, limits, normalization, defaults, revisions and public-response allowlists. Add boundary cases to the native contract checks when changing those rules. Do not add Zod or another validation library. The shadcn generator CLI is no longer installed because it pulls in Zod; existing repository-owned UI components and Radix remain available.

When taking the Zod-removal changes into an existing checkout, stop your own development server before replacing its dependencies. Use Node 24 and npm 11.6.2, then run:

```bash
npm ci
npm run typecheck -- --incremental false
npm run validate -- input-validation shadcn-ui-boundary
npm run validate -- ci
git diff --check
```

`npm ci` recreates `node_modules` from the lockfile and removes the old dependency tree. Review any unexpected package-lock change. Build separately with `npm run build` while the development server is stopped; restart it yourself with `npm run dev` afterward. Keep local configuration/secrets untracked and use your team's approved development environment. No schema push, migration or seed is part of this dependency refresh.

Smoke-check sign-in and validation errors; Super Admin User management; saving/reloading Module icons/colors and Workspace preferences; Learn draft/publishing controls; Album assignments; and Project Multimedia selection/playback/Save/reopen. Check Design selection, Model movement/resizing and Lock/Unlock alongside the existing ThreeD checklist. Offline checks use mocked boundaries and do not establish live persistence or production acceptance.

### Stale Turbopack modules after dependency removal

If a runtime error still names a removed package while the current source and clean installation no longer import it, inspect the generated development chunks before changing App code. Turbopack [persists compiler artifacts between runs](https://nextjs.org/docs/app/api-reference/turbopack). An open browser tab can also retain the previous module graph across dependency changes.

The Developer should stop the local server with Ctrl+C, then run this from the workspace in PowerShell:

```powershell
if (Test-Path -LiteralPath '.next\dev') {
  Rename-Item -LiteralPath '.next\dev' -NewName ('dev-stale-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
}
npm run dev
```

Then hard-reload the affected page with Ctrl+Shift+R. This preserves the old development output for inspection and leaves other `.next` evidence/build directories intact. Do not clear browser local storage or App preferences as part of this recovery. If the current installation already matches the lock and has no removed dependency, another dependency install is unnecessary. Browser recovery remains unverified until the original page loads successfully after the restart/reset.

## Local artifacts and compiler boundaries

Retained `reference/`, `public/home-design/` and `public/assets-archive/` content is excluded from TypeScript checking as well as Git. `next-env.d.ts` is the Next-generated declaration; the redundant tracked `next-dev.d.ts` has been retired and is excluded/ignored. Keep the existing Next generated route-type includes. Root `test-results/` and `playwright-report/` are ignored generated outputs.

Ignoring a directory does not authorize deletion: preserve recovery journals, original assets and local Drizzle snapshots. Active `.next` outputs belong to the Developer server. Review exact artifact paths before cleanup; see the [v0.27.4 proposal](../releases/v0.27.4.md).

Local editor/agent settings (`.claude/`, `.cursor/`, `.vscode/`, `.codex/`, `.mcp.json`, `opencode.json`) are ignored and are not distributed in new checkouts. Configure these locally as needed. Shared `.github/`, `.nvmrc`, `components.json` and `skills-lock.json` remain versioned. Ignoring/untracking local configuration does not remove earlier Git history.
