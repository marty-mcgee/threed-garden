---
name: threed-playwright-media-publishing
description: Record and verify ThreeD Project demos with Playwright and, when requested, save or refresh their Multimedia records, Project relationships, and Learn Guide playback with rollback copies.
---

# ThreeD Playwright Recordings to Multimedia, Learn Guides, and Project Relationships

Use this skill to turn Playwright recordings of real ThreeD Projects into local review files or durable App content. A capture-only request ends with verified local files. Apply only the requested App changes and visibility in the approved environment. See the [repository working instructions](../../../../AGENTS.md).

## Capture and review

1. Confirm the Project ID, title, owner, and permitted view. Use a signed-out context for public Project demos when the workflow supports it. Resolve ownership through authorized App data. A public listing alone does not identify a Project owner.
2. Record one clear workflow on the running App. Check the starting view, the real controls, and the visible outcome. Use the existing Playwright guest capture setup that blocks HTTP writes. Keep unrelated UI, account details, and credentials out of the recording. Keep replay archives local.
3. Use the [Browser Captures commands](../../../developers/LOCAL_DEVELOPMENT.md#browser-captures) and [capture skill](../capture-example-video-output/SKILL.md). Reuse the existing exporter for the H.264 MP4 and WebP poster. Check codec, dimensions, and duration, and review the opening, the action, and the ending. Record the Project ID, source route, renderer, verified outcome, and SHA-256 of the files selected for publication.

## Original Walkthrough Projects

Use these saved examples when the request refers to the original Playwright demos. Confirm the live records by ID before publishing or refreshing content.

| Project | Capture command | Saved video |
| --- | --- | --- |
| #20 · Inglenook Home Design v003 | `npm run capture:demo` | Media #25 · Design to 3D |
| #21 · ThreeD Physics: Soccer Simulations + Scenarios | `npm run capture:scenario` | Media #26 · Soccer Run + Kick |

Album #29 and Learn Guide #20 use those Media IDs. The Guide slug is `project-video-walkthroughs`. Preserve their Project links and Album order when adding more demos. The Soccer capture verifies all six Simulations in order. See the [recorded walkthrough baseline](../../../releases/v0.43.2.md#learn-video-walkthrough-follow-up).

## Publish approved captures

- Use the owned [Multimedia upload and verification route](../../../../src/app/api/multimedia/files/route.ts) and [Media CRUD](../../../../src/app/api/multimedia/media/route.ts). Save a video as a Media record. Assign it to the intended Album only when the workflow calls for it. Preserve Album order and primary Media. Public video delivery through this App requires active public Media in a published public Album with the same owner. Verify the effective visibility through the [file access contract](../../../../src/libraries/services/multimedia/file-access.ts).
- Relate the exact Media ID to its source Project using the existing [Project Reference Media route](../../../../src/app/api/project/reference-media/route.ts) and `multimedia_media_projects` pair. In the Scene, use **Project Assets → Multimedia → Reference Media → Add Media**. If the requested association is managed through an active Project Multimedia Module, use the existing Admin `project_assets` assignment for `multimedia_media`. Both paths feed the same owner-scoped Reference Media view. Verify the requested Project/Media pair and avoid redundant assignments. Public Album or Guide access is independent of Scene Reference Media visibility.
- Use the [Learn Guide skill](../manage-threed-learn-guides/SKILL.md) for authorized saved Guide edits. Keep the existing Guide ID, slug, visibility, Category assignments, and unrelated Markdown. Use the [documented poster and Media-ID playback format](../../../developers/THREED_LEARN.md#video-walkthroughs), with adjacent written steps. Check direct-file links separately and use actual capture imagery. Use the [Learn image requirements](../../../developers/LEARN_ART_IMAGE_REQUIREMENT.md) when adding or refreshing visuals.

## Refresh and roll back

1. Before changing an existing Media record, read back its saved state and verify owner, Project, Album, direct backlinks, and the current Guide revision if relevant. Archive the previous Media as an owner-owned, private, inactive record without a public Album or Project assignment. Preserve the original storage object and save a rollback receipt with the old fields, archive ID, original file and checksum, and any affected Album cover or Guide Markdown. Verify that the backup can be read by its owner before switching the active reference.
2. Upload the new capture to a unique owned file key and verify the stored bytes. Point the existing active Media ID at the new file. Preserve associations, approval state, ordering, and primary status. Update direct links that point at the old file as part of the same authorized refresh. Use revision checks for Guide edits. Keep agreed changes consistent across records, using a transaction where the supported persistence path permits it. If completion is uncertain, re-read the exact records and resume from the verified state before retrying. Reuse the existing archive and upload on a retry of the same refresh.
3. For an authorized rollback, compare current state with the receipt first. Restore the archived file reference and changed fields on the original Media ID, and restore the affected Album cover and Guide links while preserving later unrelated edits. Verify the restored bytes against the archive checksums.

## Verify and report

Read back the saved Media, Project relationship, and any affected Album or Guide. Verify the owner’s Project Reference Media view and the intended signed-in or signed-out visibility. For public content, check direct MP4 delivery and browser playback in the saved Learn reader separately. A direct download can work while the deployed inline playback route is unavailable. Report the exact verified URLs, Media-to-Project IDs, archive IDs or receipt, and any pending deployment or verification. Use mocked boundaries to test workflow code.
