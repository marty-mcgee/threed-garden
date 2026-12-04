# How to set up Soccer Scenarios and Simulations

Start with [Project 21 on localhost](http://localhost:4444/dashboard/scene?projectId=21). Sign in as the Project owner to save Sensors, edit definitions, and capture Results. The example uses **Soccer Field**, **Soccer Ball: Generic 1k**, and the six existing **Run + Kick** Simulations.

A **Simulation** defines one Character's Actions and observations. A **Scenario** runs several saved Simulations in order. In this walkthrough, two shared field counters measure ball entries, and each Character's Simulation explicitly selects both counters.

![Project 21 showing the Soccer Field, the saved Run + Kick sequence, the Physics Sensors overlay, and incomplete field and goal tracking checks.](../../public/learn/screenshots/project-21-goal-tracking-setup.png)

*Project 21 on localhost, December 4, 2026. The Physics Sensors overlay shows that the Project still needs entry counters, and the Scenario guide is waiting for a Sensor Group. [Open the full-size capture](../../public/learn/screenshots/project-21-goal-tracking-setup.png).*

## 1. Create a group and place two goal counters

1. In **Project Assets**, expand **Sensor Tools**. Choose **+ New Sensor Group**, name it something like **Soccer Goals**, and select **Save Group**.
2. Select the stationary **Soccer Field** Model in **Project Assets**. Add a Physics Sensor from **Sensor Tools** or the Model's **DetailsCard**.
3. Name it for the goal it covers, such as **East Goal**. Set its behavior to **Count Entries**, set **Detect** to **Movable balls**, and choose **Soccer Goals** under **Sensor Group**.
4. Use **Place Sensor** to position its box across the goal mouth. Set its width, height, depth, and rotation so a ball rolling through the opening crosses the box. Keep **Bi-directional** for the first test. Select **Save Sensor**.
5. Repeat at the opposite goal with a second name, such as **West Goal**. Open the group in **Sensor Tools** and verify that it lists two distinct Sensors.
6. In the **Scene** menu, choose **Show Sensors** to see the counters and **Show Physics Debug** if you need to inspect the boxes. Roll the ball through each box separately and check that the matching count increases. Move the ball fully outside a box before testing re-entry.

## 2. Configure one Character’s Simulation

1. Open **Admin > ThreeD > Simulations** and edit **Farmer Boy Run + Kick**. If starting from scratch, choose **Add Simulation** and select the Project and its assigned ThreeD module.
2. Confirm that **Run to target** comes before **Kick ball (foot contact)** and that both use **Farmer Boy** and the same placed **Soccer Ball: Generic 1k**.
3. In **Target Sensors**, use **Add observation** and choose **Soccer Goals**. Select **Select both goal counters**. If the group contains more than two eligible counters, clear **All Sensors in this group** and select the two goal counters explicitly.
4. To aim the kick, choose the **Goal Sensor** on **Kick ball** and set **Kick direction** to **Towards** or **Away From**. **Towards East Goal** aims at that Sensor. **Away From East Goal** aims away from it. Choose **Use approach direction** to follow the Character's approach.
5. Keep **Active** enabled and select **Save Changes**. Repeat the Sensor selection for the other five Characters. The same East and West goal counters can be selected in all six Simulations.

## 3. Test a single Simulation

1. Open the Project Scene and choose **Tools > Simulations**. Use **Refresh Simulations** if you edited definitions in another tab.
2. Select **Farmer Boy Run + Kick** and choose **Run Simulation**. Use **Towards** with a clear path to the chosen Sensor for the first run.
3. Confirm that both Actions complete. Then watch **Physics Sensors** until the ball reaches the intended box. The ball may enter after the Simulation finishes.
4. Open the saved Result and review the Action outcomes and any Sensor observations collected during the run. Use the **Physics Sensors** counter to verify an entry that occurred after the Result's observation window closed.

For an **Away From** check, start with the ball outside both boxes and choose the Sensor on the opposite side from the intended travel direction. Set up a clear path from the ball to the other goal if you want to test an opposite-goal entry. A successful contact verifies the kick. The goal counter verifies the ball entered the box.

## 4. Check the Scenario and run the sequence

1. In **Admin > ThreeD > Scenarios**, edit **Soccer Run + Kick**. Confirm that the six Simulations appear in the intended order. Set the setup type to **Soccer**, choose **Soccer Field** and **Soccer Goals**, then save the active Scenario.
2. In the Scene, choose **Tools > Scenarios**, open **Soccer Run + Kick**, and expand **Field and goal tracking**.
3. Review **Character Goal Sensors**. Every Character should show both saved Sensor names. Use **Edit Simulation** beside any incomplete entry, save its two selections, and choose **Refresh assignments** in the Scenario.
4. Choose **Open field guide** when the field and all six Character checks are ready. For a verification exercise, leave one Character unassigned first. The guide should remain disabled at five ready Characters and become available after saving the last assignment.
5. Choose **Run Scenario**. Follow the six Simulation outcomes and open their saved Results. Character and ball positions carry forward between runs, so compare the starting positions when you repeat a test.

For a simultaneous test, duplicate the Scenario or open **Soccer Run + Kick (Simultaneously)**. **Run with previous Simulation** joins a Simulation to the group above it. Use a different Character for each Simulation in a simultaneous group.

## Troubleshoot

| What you see | What to check |
| --- | --- |
| The Scenario group has two counters and a Character is still incomplete | Open the Character's Simulation. Select two distinct counters explicitly from the same group. Save, then refresh assignments. |
| No Goal Sensor appears in the Kick action | Check that the goal or field Model is active and that its Sensor is saved as **Count Entries** with **Movable balls**. Reload the Simulation's choices. |
| The kick completes and the count stays at zero | Watch the ball after contact. Check box placement, dimensions, and accepted entry direction. Verify that the ball crosses the active box and was outside it at the start. |
| The field guide is disabled | Check the Field Model, movable ball, Sensor Group, and every Character's two assignments. **Run Scenario** is available separately for testing Actions. |
| A Result fails to save | In **Simulations**, use **Retry result save** to retry saving the same attempt. |

See the [Scenario reference](threed-scenarios.md) and [Simulation reference](threed-simulations.md) for the full controls and Result workflow.
