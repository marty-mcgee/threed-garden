# App Settings: global and personal

From the Dashboard or Admin header, open your avatar menu and select **My Account**. The account page opens on your Projects. Choose **Scenarios**, **Simulations**, **Simulation Results** or **Learn Guides** to browse that collection. Each total counts records owned by your account, including private work. Select a name to reopen it. Lists show up to 20 records at a time, newest first.

Admins and Super Admins can choose **Personal Preferences** for the existing account theme and navigation settings. Select **Save Changes** to apply your choices.

Open **Admin > Settings > App Settings** (`/admin/settings`). Global Module appearance is shared across users; personal controls retain their account/browser scope.

### A) Global Module settings

![Shared Module appearance, account preferences and browser-local Settings are shown as three distinct scopes.](../../public/learn/illustrations/app-settings.svg)

*Conceptual illustration: Check who a setting affects and which Save control retains it.*

The current App defines 44 configurable appearance identities, including Learn and the Dashboard/Admin surfaces.

Module colors and Lucide icons are shared by every user. Only active, non-deleted **Super Admin** accounts can save them through **Save Module appearance**; other Users can view the saved appearance. A collapsible tree groups controls under Users, Projects, ThreeD, Multimedia, Traffic, Learn, Dashboard and Admin. Nested groups and individual Modules start closed; expand a Module to edit its color and icon. Unsaved indicators remain visible on collapsed parent groups, and Save actions stay outside the tree. Connected Admin headers, navigation identities and fixed record icons use these settings; status indicators and individual Layer colors stay independent.

To change a Module, expand **Module colors and icons**, its group and the Module itself. Choose a color and icon, review the preview, then select **Save Module appearance**. Sidebar creation links keep their Plus icons and ordinary navigation styling; green creation buttons on Admin pages are separate from Module appearance.

| Group | Configurable Modules |
| --- | --- |
| Users | Users |
| Projects | Projects |
| ThreeD | ThreeD, Models, Model Files, Model Categories, Textures, Model Builder, Assembly Groups, Animations, Animation Slots, Animation Categories, Designs, Characters, Plants, Beds, Plantings, Scenarios, Simulations, Simulation Results, Layers, Tasks, Waterings, Harvests, FarmBots |
| Multimedia | Multimedia, Albums, Tracks, Lyrics, Media, Links, Speech |
| Traffic | Traffic, CHP-CAD Incidents, CHP Cases, CHP Centers, Caltrans Closures, Caltrans Districts, Caltrans CCTV, CalFire Incidents, Bay Area 511 |
| Learn | Learn |
| Dashboard | Dashboard surface |
| Admin | Admin surface |

Global controls offer **Save Module appearance**, **Discard**, **Restore defaults** and **Reload**. Defaults remain a draft until saved. Conflicting saves are rejected and failed drafts remain available. Other sessions receive saved styles when the App reloads.

The header's **Dashboard | Admin | Learn** buttons use the saved icon shapes, but inherit their neutral gray/foreground text color for consistent appearance. Header colors are controlled by `text-muted-foreground`, `hover:text-foreground` and active `text-foreground` in `src/components/layout/WorkspaceSurfaceNav.tsx`; Module colors still apply elsewhere. Dashboard defaults to **Radio** and Admin to **Settings**, both in the muted color. Existing saved Module settings are preserved when these surface controls are introduced.

**Learn** defaults to the green **BookOpen** icon. Its saved identity appears in the Admin sidebar, App navigation menu, Home and Dashboard Learn links, and Learn page introduction. Open **Learn > Learn ThreeD** from Admin or **Learn ThreeD** from the App menu. The guides at `/learn` remain public; Learn does not need a Project assignment and remains available alongside Projects and Settings when optional content navigation is hidden.

### B) Personal settings and sidebar behavior

| Scope | Settings and behavior |
| --- | --- |
| Account-saved | Theme; ThreeD, Multimedia and Traffic navigation visibility; Weather, Garden Analytics, CHP Live, CHP Historical, Caltrans, Bay Area 511 and CalFire Dashboard link visibility. |
| Browser-local | Scene panel, Project Header and button colors/opacity; Model PNG export width/height defaults. These are not global or guaranteed account-isolated settings. |
| Account-keyed in this browser | Admin sidebar expansion and Settings disclosures, with optional storage fallback and cross-tab synchronization. |
| Existing navigation behavior | Labels/order, active-route highlighting, mobile/collapsed navigation and personal visibility filtering remain. Hiding navigation does not revoke access, delete data or stop services. |

Settings remembers expanded sections for each signed-in user in this browser and synchronizes them across tabs. **Scene Appearance** and **HTML & SEO: Meta Tags** start closed. Collapsing a section retains its edits.

## Save and retry

Check the pending sections above **Save Changes**. Header, metadata and Module appearance are App-wide. Workspace changes follow your account. Scene appearance applies in this browser. Super Admins can also save Header and metadata or Module appearance separately inside each section.

If a later section fails, read the error first. The feedback below lists what already saved. Fix the remaining issue and choose **Save Changes** again. Confirmed sections are skipped unless you edit them again.

If the Header save response is lost, the App checks the stored revision and values once. Keep the draft open if the result remains uncertain. If the stored settings differ, copy your edits before reloading. Saved overrides can be disabled. Select **Enable App-wide overrides** and save to apply them.

Under **Model Preview Images**, set Width and Height from 64 to 2048 pixels, then choose **Save preview defaults**. Those PNG export defaults are saved only in this browser.

## Personal control details

| Control | Effect after Save Changes |
| --- | --- |
| Theme: Dark / Light | Applies the chosen appearance through the App's theme provider. |
| Theme: Follow device | Follows your device's light/dark preference. |
| Theme: Use browser preference | Uses the browser's existing theme choice instead of applying an account theme. |
| Module Navigation | Shows or hides ThreeD, Multimedia and Traffic in the Admin sidebar, Dashboard menu and Dashboard Home quick links. |
| Dashboard Menu Links | Shows or hides individual Weather, Analytics and Traffic links in the Dashboard menu. |

**Save Changes** stores account preferences in the database and Scene appearance in this browser. Navigation and appearance update after a successful save. The account preferences load again after a browser reload or sign-in. The header theme button remains available for a temporary browser change; an explicit saved account theme is reapplied on the next account-preference load or Save.

**Discard** restores the last loaded/saved values. **Restore Defaults** prepares a draft with all navigation visible and the browser theme preference; choose Save Changes to keep it. **Refresh** reads the database again and asks before discarding unsaved changes. The status identifies defaults, unsaved changes, loading, saving and saved preferences.

If another window saves first, your outdated save is rejected. Your draft remains visible. Review it, then Refresh and reapply any changes you want to retain. Loading/saving errors are shown explicitly; a failed database read is not treated as a successful load of defaults.

Hidden navigation does not delete data, change Project assignments, block direct URLs or stop services. Projects and Settings remain reachable even with every optional module hidden. The old polling, cron-job, API-documentation and integration switches are not exposed because they did not control supported execution paths. This page does not configure credentials, deployments or physical devices.

### Users and roles

Open **Admin > Users > All Users** (`/admin/users`). An active, non-deleted **Super Admin** can view accounts, search/filter them, and use **Add User**, **Edit** and **Delete User**. Ordinary Admins manage their own content; they cannot manage other accounts. Super Admin authority does not grant ownership of other Users' private content.

- **Add User:** enter name, email and an initial password, then choose **Create User**. The App creates an Admin account; securely share its credentials. No invitation email is sent. Your current Super Admin session stays signed in.
- **Edit:** change name, email or role, then Save Changes. Discard restores saved values. Activity is read-only. Role changes are audited and the last active Super Admin cannot be demoted.
- **Delete User:** type the saved email and choose **Confirm Delete User**. The App retains the record and blocks login/session access. You cannot delete yourself, the last active Super Admin or a User who owns Module content.
- **Deleted Users:** choose this option in the account filter to view retained deleted accounts. Their email addresses stay reserved and their fields are read-only. There is no Restore action.

See [Manage Users](ADMIN_GUIDE.md#manage-users-as-a-super-admin) for the account workflow. New installations have separate [developer prerequisites](../developers/SUPER_ADMIN_BOOTSTRAP.md#users-crud-and-deletion); do not rerun setup scripts already applied to an existing database.

Users styling remains global alongside the other Modules; personal sidebar expansion remains user-scoped.
