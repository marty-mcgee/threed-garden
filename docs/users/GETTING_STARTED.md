# Getting Started

Start at **Learn ThreeD** (`/learn`) for guided tasks, or open **Dashboard** (`/dashboard`) to choose a Project. Public Projects and the Home garden demo let you explore before creating your own work.

## Create your first Project

![Dashboard with Create Project and Learn ThreeD above the Module filter, search field and three Public Project cards.](screenshots/dashboard-public-projects.png)

*Guest Dashboard in the local ThreeD App, v0.48.x development on December 26, 2026. Open a Public Project to explore, or choose Create Project to begin your own work.*

![Create an owned ThreeD Project, make one change, save and reopen to inspect it.](../../public/learn/illustrations/first-project.svg)

*Conceptual illustration: Start with one small change you can save and verify.*

![Home Design selected in Create a Project from a Template. The Reading room sample appears above the empty Project Name and Description fields, with ThreeD Starter selected.](screenshots/home-design-project-start.png)

*Signed-in Dashboard in the local ThreeD App, v0.48.x development on December 26, 2026. Choose Use sample name and description to start with a 4 m by 3 m reading room brief. You can edit the text before creating the Project.*

1. Sign in at `/auth/sign-in`, or choose **Create an account** there if you are new. Then choose **Create Project** on Dashboard. In the Project workspace, you can also use **Select Project → Create New Project** or choose **New Project** from the menu of a Project you own.
2. Choose **Home Design** under **What would you like to do?** to select **ThreeD Starter** and open in Design. Enter a **Project Name** or choose **Use sample name and description** while both fields are empty. The sample gives you a room to plan. You draw the walls yourself. Review the Public Project setting, then select **Create & Open Project**.
3. Open **Tools → Project Tour** for initial guidance. Choose **Design** to show the 2D Design Canvas below the 3D Scene.
4. Choose **Wall** and click two points. Switch to **Select**, right-click the Wall, and choose **Open DetailsCard**. You can also select it under **Project Assets → Architecture**. Change **Height** in the card and check the result in the 3D Scene.
5. Choose **Save ThreeD Project** in the Project menu or use the toolbar Save icon. Wait for **ThreeD Project saved** before leaving.
6. Return to the Dashboard and find your Project under **Recent Projects** or **My Projects**. Check the name before choosing **Resume**. In **Design**, select the Wall under **Project Assets → Architecture** and check its saved height in DetailsCard.

For a reminder while you work, open **Search workspace → First Project checklist**. Learn how to [recover a Project copy](DASHBOARD_GUIDE.md#recover-work-from-a-project-copy) before trying a different layout.

The Home garden demo supports orbit and zoom; it is an illustration, not a saved Project editor. Viewing another person's public Project does not grant permission to change it.

## Choose the right workspace

| Surface | Use it for |
| --- | --- |
| **Dashboard** | Find available Projects and open their workspaces. |
| **ThreeD Project** at `/dashboard/scene` | Draw architecture, place assets, inspect the Scene, run supported interactions and save your Project. |
| **Admin** at `/admin` | Manage your records, reusable assets, Project modules and assignments. |
| **Learn ThreeD** | Follow short workflows and find help. |

Ordinary signed-in Users manage their own content and can access personal Settings. Managing **Users** and saving global Module appearance in **App Settings** require Super Admin access; that role does not make another person's private content yours.

## Understand Project assets

A reusable Model in the **Model Library** is different from an instance already placed in **Project Assets**. **Inspect** previews a Library Model; **Place** adds another instance. Select an existing instance from Project Assets when you want to move or inspect it.

Project assignment matters: enabling a module or marking an asset Active does not add it to every Project. Use the Project's Admin module/asset controls to review assignments when something is missing.

## Continue learning

- [Dashboard guide](DASHBOARD_GUIDE.md): Design, Models, Save and import/export.
- [ThreeD controls](THREED_CONTROLS.md): navigation, Characters and targeted actions.
- [Ground Maps](THREED_GROUND_MAPS.md): align a reference image beneath the Scene.
- [Scenarios](../help/threed-scenarios.md) and [Simulations](../help/threed-simulations.md): plans, Actions and Results.
- [Admin guide](ADMIN_GUIDE.md) and [Settings](SETTINGS.md): manage content and preferences.
