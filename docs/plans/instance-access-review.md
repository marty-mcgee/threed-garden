# Instance activation and User access

January 1, 2027 · ThreeD v0.56.2 · main at 70c51c1b with local Billing work included. Initial findings below describe the pre-integration baseline.

## Implementation checkpoint

### P5 Account review

Open /dashboard/account as the purchasing Test User. With active installation configuration and enforcement unset, check the preview for verified coverage and the UTC end of the overlapping paid periods. The preview grants no permissions. With enforcement enabled, full coverage opens Advisor. Scheduled cancellation retains coverage up to the exclusive end. After expiry an eligible owner can read saved history and review Plans. Missing verification cannot grant editing. A new verified paid period restores access on a fresh request. Do not replay pending edits without explicit retry.

The status display does not initiate cancellations, purchases or reactivation. A disabled installation suppresses the Advisor and Plans actions under enforcement. Account history remains filtered by the authenticated owner and any applicable pre-launch cutoff.

The [server adapter](../../src/libraries/services/building-standards/instance-access.ts) now guards Advisor, Scene and Project research reads, inspection, saves and object link changes. Leave `THREED_RESEARCH_ENFORCEMENT` unset to preserve existing behavior. Only `enabled` enrolls the installation successfully. Other defined values fail closed. Once enrolled, `THREED_BUILDING_STANDARDS` must be `active` for interactive work. `disabled` permits eligible Account history only. Unknown activation denies access.

The Account reader returns saved answers, tags and permitted Project names without current catalog lookups. For owners lacking paid evidence, `THREED_RESEARCH_LAUNCH_UTC` must be a verified, nonfuture UTC instant with milliseconds and trailing Z. Only sessions created strictly before that instant qualify. Verify the timestamp provenance, cutoff and production Billing evidence before enrollment. Test bindings cannot establish production coverage. Admin and public Learn behavior remain unchanged.

### P1 purchase verification

The purchase gate applies even when research enforcement is unset. Only explicit `THREED_BUILDING_STANDARDS=active` permits the existing eligible Test offer. Missing, disabled or unrecognized activation hides the option and rejects add-on submissions. Invalid research rollout configuration also blocks the offer. Purchase availability alone grants no User access.

1. On localhost:4444 in Test mode, use an account without a subscription. With activation unset or disabled, verify Base Plan prices and Get Started remain visible without the add-on.
2. Set activation to active in the installation's server configuration and reload the developer server configuration. Verify the monthly Pro offer totals $40 with the optional add-on selected. Leave a second copy of the form open.
3. Disable activation. Refresh one page and verify the option disappears. Submitting the stale form must never open a combined Checkout or purchase a Base Plan silently.
4. With a prior open combined Checkout, ThreeD blocks resumption and conflicting purchases until expiry. Verify the Base Plan can proceed after expiry. Previously issued hosted URLs may remain payable independently of ThreeD. Before a planned shutdown, reconcile outstanding sessions and let them expire or have an authorized operator expire them in Stripe. ThreeD performs no automatic cancellation. Keep signed payment processing available.

Use the isolated Billing tests for stale submissions if a server restart invalidates the open form. No payment or live subscription change is required for P1.

The isolated policy test runs with `node --import tsx src/libraries/scripts/validate-instance-access.mts`. The separate PGlite experiment below also passed when its simulated decision was replaced with authorizeResearch using injected evidence. It did not exercise the production adapter, live Stripe or a signed-in browser.

## M1 — One saved session

The Advisor currently checks identity and record ownership independently of Billing. I found no installation activation check in the paths below. Applying the current Test-only Billing adapter directly to production would risk denying existing Users access.

The [offline catalog fixture](../../src/libraries/scripts/validate-building-catalog.mts) uses a synthetic User named `editor`. The name conveys no permission. The fixture calls the services directly. Page and action connections below were traced in source.

| Step | Evidence and result |
|---|---|
| Start | The Dashboard Building Standards page checks sign-in and loads Advisor sources. SessionControls sends a draft and optional revision to [saveProgress](../../src/app/dashboard/building-standards/actions.ts). The server gets the actor from auth. |
| Save | [saveResearch](../../src/libraries/services/building-standards/sessions.ts) creates Housing research for that actor with Oregon answers, Energy tag, a HUD resume key and Projects 21 and 22. Each Project must be active and owned. The [session schema](../../src/libraries/schema/building-standards/index.ts) references User directly. Project links do not transfer ownership. |
| Reopen | Dashboard myResearch returns both links, answers, reviewed steps and resume key. The Project research page requests a scoped projection showing only 22. SceneResearch calls loadSceneResearch, which filters sessions to the selected owned Project while preserving all owned links for autosave. Saving the scoped projection could remove the other link. |
| Edit | The update checks actor, session ID and revision. Revision 2 retains the object link. A stale save fails. [Object link changes](../../src/libraries/services/building-standards/object-links.ts) independently verify session revision and Project ownership. |
| Transfer | After 22 changes hands, neither actor sees this session through 22. The original owner still sees the session with 21 and the updated tag. The new Project owner inherits no private research. This tests visibility after transfer, not subscription expiry. |

The [Billing schema](../../src/libraries/schema/billing/index.ts) allows one Billing row per User. Paid periods reference Billing and are scoped by provider account, mode and Module. [Evidence lookup](../../src/libraries/services/billing/standards-access.ts) uses Test bindings. A Stripe account and mode do not establish App Instance identity. No call to this lookup or the [operation policy](../../src/libraries/services/billing/module-access.ts) was found in the traced research paths.

## M2 — Approved Instance activation rules

The [Settings schema](../../src/libraries/schema/settings/index.ts) makes each key unique across its database. Module scope categorizes a setting. User overrides target individuals. Deployment rows hold named snapshots with an active flag and environment. None of these fields alone identifies the installation serving a request. The [appearance service](../../src/libraries/services/settings/module-appearance.ts) allows an active Super Admin to change colors and icons. That permission cannot establish App Owner authority.

The App Owner controls activation through configuration specific to each installation. Resolve it on the server. Never infer activation from host headers, browser preferences, a Stripe account or a User role.

| Event | Proposed behavior |
|---|---|
| Owner enables Building Standards | Resolve current permissions and paid periods on the next request. Grant no automatic paid status. |
| Owner disables it | Block new orders for the add-on, new discussions, imports, inspections and mutations. Preserve data, pending drafts and payment evidence. Permit eligible owners to read saved history through Account only. |
| Setting missing or unreadable | Report temporary unavailability. Prevent new paid operations. Preserve the last stored data and avoid silently treating an outage as cancellation. |
| Owner re-enables it | Recheck current ownership, permissions and paid periods. Never replay queued edits automatically. Reject stale revisions and let the User review the draft. |
| Subscription changes | Recompute individual access only. Leave installation state and all research rows untouched. |

Before rollout, decide how to handle outstanding checkout sessions and ongoing renewals during a planned shutdown. Disabling the feature must never silently initiate a Stripe change. Verify two installations with the same payment mode can have opposite activation states.

## M3 — Building Standards pilot

1. Establish the Owner-controlled installation setting and its scope. An unknown setting must prevent new paid operations and purchases. Keep existing records intact. An administrative role or purchase cannot activate the installation.
2. For an active installation, require verified Plus, Pro or Ultra coverage and overlapping paid add-on coverage for full access. At the exclusive period end, verified history permits read access. Without either, allow reading only of verified pre-launch sessions owned by the User. An outage before local history verification cannot establish read access.
3. Require resource authorization for every operation. Recheck on autosave, retry, copy and direct requests. Preserve pending edits on denial. Read access must avoid live source refresh, Design inspection and changes to associations.

## M4 — Review boundaries

| Surface | Required check before enforcement |
|---|---|
| Dashboard and Scene | Separate saved history from current source loading. Gate the server actions even when an overlay is already open. |
| Project research | Check the page, inspect and updateObjectLink independently. [Saved Design inspection](../../src/libraries/services/threed/design/inspect-saved-design.ts) already checks active Project ownership. |
| Admin | Setup, catalog and GovInfo use [Super Admin authorization](../../src/libraries/services/building-standards/service.ts). Also test GET and POST directly on `/api/building-standards/[resource]`, which calls runCatalog. Keep Owner activation separate from catalog administration. |
| Learn | The [public category](../../src/app/learn/page.tsx) serves public guides. Preserve public education independently of private session access. |
| Plans | Check availability at both offer display and [checkout creation](../../src/libraries/services/billing/checkout.ts). Preserve Base Plan purchases and processing of existing payment evidence. |
| Billing webhook | The [Test invoice path](../../src/app/api/billing/webhook/route.ts) checks the account and linked customer before inserting a period with duplicate protection. Preserve this processing during shutdown. Never use delivery as an activation command. |

## M5 — Retention evidence and remaining checks

The repeatable regression in [validate-building-catalog.mts](../../src/libraries/scripts/validate-building-catalog.mts) now calls authorizeResearch with synthetic installation and Billing inputs and real PGlite ownership queries. It compares all columns in the Project table and six Advisor tables after each of two cycles. Disabled Account history remains readable, Scene history is denied, and pending saves are denied while disabled, unknown, expired or owned by another User. A deliberate retry commits revision 3 once. Project contents and both link tables remain unchanged. After Project transfer neither User can retrieve the session through the transferred Project. The original owner still has the other Project link.

This completes the offline planning review. Production enforcement, actual deployment configuration and signed-in browser acceptance remain separate rollout work.

Run each file with `node --import tsx src/libraries/scripts/<filename>` from the repository root. Node 24.13.0 passed all three offline checks.

- `validate-building-catalog.mts` exercised the session above in PGlite.
- `validate-billing-module-access.mts` checked policy transitions, operation permissions and Billing SQL in memory.
- `validate-stripe-module-access.mts` used synthetic subscription evidence, cancellation and outages.

### Offline simulation

An additional in-memory probe ran immediately after the fixture's revision 2 object link assertion. It compared all columns of 3 Projects, 1 session, 2 Project associations, 1 tag, 4 references, 8 progress rows and 1 object link after each step. All 20 rows matched across both cycles.

To reproduce, read the editor and reader libraries with myResearch at each step. Use a verified Plus period [1, 100), add-on [1, 25) and verified history. Combine a simulated active flag with allowsStandardsOperation and session membership. Repeat this sequence twice.

| Step | Expected owner save decision |
|---|---|
| Active at 24 | Allow |
| Expired at 25 | Deny |
| Billing unavailable at 24 | Deny |
| Disabled at 24 | Deny |
| Unknown at 24 | Deny |
| Active again at 24 | Allow |

The other User could never read the session. The owner retained read permission at each active step. The probe did not decide disabled history behavior. It evaluated permissions and reads only. No actual activation event, rejected mutation, pending autosave or browser was exercised.

### Direct server action probe — enforcement gap reproduced

A second isolated run called the actual Dashboard actions with mocked auth and PGlite. Scene loading for 22 returned both 21 and 22. Anonymous and other-User attempts to load that Scene returned null. Their save attempts and a stale owner save returned errors with all 20 rows unchanged.

For a pending owner edit, the policy allowed saving at 24 and denied it at 25. The current saveProgress action still accepted the same owner's valid revision 2 payload and returned revision 3. loadResearch returned the changed title. A duplicate retry failed. The expiry was synthetic and evaluated separately because the action consumes no Billing evidence. This establishes a missing enforcement step in the local code. It does not demonstrate a production transaction or a cross-User write.

To reproduce in a fresh copy of the fixture at the revision 2 checkpoint, inject the fixture database and switchable auth identity into the Dashboard actions while retaining the real library and session services. Serialize draftSession with title `Pending edit`, tag `Updated` and resume key `summary`. Submit against revision 2 as signed out and reader, then revision 1 as editor. Compare snapshots after each rejection. Evaluate saveProgress permission at the two times above, then submit revision 2 twice as editor and reload. Discard the in-memory database after this branch.

The [autosave component](../../src/app/dashboard/building-standards/SessionControls.tsx) delays existing-session saves by 400 ms. Recheck access when handling the request, including retries and Save as Copy. After enforcement, require the expired submission to leave revision 2 untouched and the draft visibly unsaved. After reactivation, require an explicit authorized retry to advance exactly once.

The [approved pre-launch exception](billing-module-entitlements.md#decisions-before-live-enforcement) requires a separate session check. The current Billing policy alone grants no history access without paid evidence.

### Legacy history and reactivation experiment

The session table stores created_at. The revision guard checks ID, owner and revision and updates updated_at. It does not enforce an immutable creation timestamp. The ordinary save path preserved creation time in the experiment. The library returns updated time only. Use a verified launch boundary and trustworthy server evidence for each owned session. Never use last edit time or give an entire account historical eligibility from a single legacy session.

[My Research](../../src/app/dashboard/building-standards/MyResearch.tsx) computes outstanding tasks with planFor and current sources. For a saved-only reader, omit that computation and current catalog lookups. Show stored answers, tags and saved references with permitted Project links. Recheck ownership before returning any session details.

A separate test-only wrapper evaluated simulated installation state and the real operation policy immediately before dispatch to the Dashboard save action. Two iterations covered a queued edit after disable, an expired edit and copy, a second disabled installation, missing configuration and another User. All twelve attempts stopped before dispatch and the 20 rows matched. After reactivation an explicit authorized retry advanced revision 2 to 3. Duplicate submission failed. Creation time, Projects, Project associations and object links matched the original snapshot. This validates the proposed ordering in isolation. The wrapper exists only in the experiment. The unguarded result describes the baseline before opt-in enforcement.

### Remaining integration checks

Repeat with a pending autosave and direct server requests, then the signed-in UI on localhost:4444 only. Compare snapshots before any intentional edit. Require zero changes, no duplicate records and no inherited access after transfer. Never invoke the draft reconciliation save on a subscription transition because it can remove associations.
