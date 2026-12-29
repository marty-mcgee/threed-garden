Start with a private copy of a saved Project or bring selected Design objects into another plan.

![Use as template dialog with a new Project name, Cancel and Create private Project](/learn/workflows/reuse-projects-and-design-assemblies.png)

*Dashboard on localhost with Test. The source name is masked for privacy.*

## Reuse a whole Project

1. Save your latest edits. In [Admin Projects](/admin/projects), edit a Project you own and choose **Management > Project actions > Use as template**.
2. Give the new Project a distinct name. Check the source before selecting **Create private Project**.
3. Check the copied location, description, estimate and assigned assets. The original keeps its collaborators. Share the copy separately when ready.

If the response is lost, use **Retry creation** without closing the editor. The App checks the same request so a retry can reopen the copy.

## Reuse part of a Design

1. Use **Select Objects** to highlight the pieces you need. Leave placed Models out of the selection.
2. Choose **Export assembly** and check the counts. A selected wall or roof includes its openings. Selecting only a window brings its wall along without the other openings.
3. In the destination Design, choose **Import JSON**, select the file and keep **Merge architectural content**. Check the preview before choosing **Import**.
4. The new objects have fresh IDs and retain their coordinates in metres. Check the added Levels. One **Undo** removes the import. Use **Save Project** to retain it.
