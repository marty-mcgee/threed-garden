---
name: threed-playwright-media-publishing
description: Record and verify ThreeD Project demos with Playwright, refresh linked Project Multimedia with rollback copies, and publish new Media or update Learn Guides when requested.
---

# ThreeD Playwright Recordings to Multimedia, Learn Guides, and Project Relationships

Use this skill to record ThreeD Project demos and keep their Project Multimedia current. Follow the [repository working instructions](../../../../AGENTS.md).

- When asked to run or refresh a registered Project demo using this skill, verify the new capture and refresh its existing Media in the linked Project and Album. For a request covering all of a Project's demos, verify and refresh each demo independently. Use the approved App environment and retain the saved visibility.
- When asked for a local capture, preview, or export only, deliver verified local files. For contractor pilots and similar Project reviews, use the [Project Review Package](../capture-example-video-output/SKILL.md#project-review-package).
- If a demo has no confirmed Media destination, deliver the verified capture and resolve the destination before uploading or creating records. Publish new content and change visibility only as requested.

## Capture and review

1. Confirm the Project ID, title, owner, and permitted view. Use a signed-out context for public Project demos when the workflow supports it. Resolve ownership through authorized App data. A public listing alone does not identify a Project owner.
2. Record one clear workflow on the running App. Check the starting view, the real controls, and the visible outcome. Use the existing Playwright guest capture setup that blocks HTTP writes. Keep unrelated UI, account details, and credentials out of the recording. Keep replay archives local.
3. Use the [Browser Captures commands](../../../developers/LOCAL_DEVELOPMENT.md#browser-captures) and [capture skill](../capture-example-video-output/SKILL.md). Reuse the existing exporter for the H.264 MP4 and WebP poster. Check codec, dimensions, and duration, and review the opening, the action, and the ending. Record the Project ID, source route, renderer, verified outcome, and SHA-256 of the files selected for publication.

## Original Walkthrough Projects

Use these saved examples when the request refers to the original Playwright demos. Confirm the current records and assignments by ID before refreshing content.

| Project | Demo | Capture | Saved Media |
| --- | --- | --- | --- |
| #20 · Inglenook Home Design v003 | Design to 3D | `npm run capture:demo` | #25 |
| #21 · ThreeD Physics: Soccer Simulations + Scenarios | Soccer Run + Kick · Scenario #6 | `npm run capture:scenario` with the default scenario | #26 |
| #21 · ThreeD Physics: Soccer Simulations + Scenarios | Soccer Run + Kick (Simultaneously) · Scenario #7 | `npm run capture:scenario` with `THREED_CAPTURE_SOCCER_SCENARIO=simultaneous` | #35 |

These demos share Album #29. Each Soccer capture must verify successful results for all six Simulations in its configured sequence or groups. Check for direct links to the previous file, including in Learn Guide #20 (`project-video-walkthroughs`) where applicable. See the [original walkthrough baseline](../../../releases/v0.43.2.md#learn-video-walkthrough-follow-up) and the [simultaneous demo publication](../../../releases/v0.43.7.md).

## Publish approved captures

- Use the owned [Multimedia upload and verification route](../../../../src/app/api/multimedia/files/route.ts) and [Media CRUD](../../../../src/app/api/multimedia/media/route.ts). Save a video as a Media record. Assign it to the intended Album only when the workflow calls for it. Preserve Album order and primary Media. Public video delivery through this App requires active public Media in a published public Album with the same owner. Verify the effective visibility through the [file access contract](../../../../src/libraries/services/multimedia/file-access.ts).
- Relate the exact Media ID to its source Project using the existing [Project Reference Media route](../../../../src/app/api/project/reference-media/route.ts) and `multimedia_media_projects` pair. In the Scene, use **Project Assets → Multimedia → Reference Media → Add Media**. If the requested association is managed through an active Project Multimedia Module, use the existing Admin `project_assets` assignment for `multimedia_media`. Both paths feed the same owner-scoped Reference Media view. Verify the requested Project/Media pair and avoid redundant assignments. Public Album or Guide access is independent of Scene Reference Media visibility.
- Use the [Learn Guide skill](../manage-threed-learn-guides/SKILL.md) for authorized saved Guide edits. Keep the existing Guide ID, slug, visibility, Category assignments, and unrelated Markdown. Use the [documented poster and Media-ID playback format](../../../developers/THREED_LEARN.md#video-walkthroughs), with adjacent written steps. Check direct-file links separately and use actual capture imagery. Use the [Learn image requirements](../../../developers/LEARN_ART_IMAGE_REQUIREMENT.md) when adding or refreshing visuals.

## Refresh and roll back

1. Read back the existing Media and confirm its owner, exact Project and Album assignments, and any direct backlinks or affected Guide revision. Match the exact demo identity so captures in a shared Album update the correct Media. If the selected files and all affected references already match, verify playback and report the existing state without a new archive or upload. Otherwise, before replacing the files, archive the previous Media as a private, inactive record under the same owner with no Album or Project assignment. Preserve the original storage object and save a rollback receipt with the old fields, archive ID, original file and checksum, and any affected Album cover or Guide Markdown. Verify that the backup can be read by its owner before switching the active reference.
2. Upload the verified capture to a unique owned file key and check the stored bytes. Point the existing active Media ID at the new file so the Project and Album both resolve to the refresh. Preserve visibility, approval state, associations, ordering, and primary status. Refresh an existing poster and direct links when they reference superseded files for this demo and are part of the authorized refresh. Preserve shared Album artwork unless it is the approved poster for this exact demo. Use revision checks for Guide edits. Keep agreed changes consistent across records, using a transaction where the supported persistence path permits it. If completion is uncertain, re-read the exact records and resume from the verified state before retrying. Reuse the existing archive and upload on a retry of the same refresh.
3. For an authorized rollback, compare current state with the receipt first. Restore the archived file reference and changed fields on the original Media ID, and restore the affected Album cover and Guide links while preserving later unrelated edits. Verify the restored bytes against the archive checksums.

## Verify and report

Read back the saved Media, Project assignment, Album entry, and any affected Guide. Confirm the same Media ID serves the new capture in Project Reference Media and in the Album, and check the intended signed-in or signed-out playback. Verify direct MP4 delivery against the selected export checksum. When a Guide is affected, verify inline playback in the saved reader separately. Report the outcome for each demo with the Project, Media and Album IDs, verified URLs, archive IDs or receipt, and any pending verification. Call out when a capture remains local. Use mocked boundaries to test workflow code.
