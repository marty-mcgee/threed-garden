---
name: capture-example-video-output
description: Record and verify a short video of a real ThreeD App workflow for Learn, user documentation, or a local example requested by the Developer.
---

# Capture Example Video Output

Capture one task from an actual App view and deliver a playable local video. Use the requested workflow, browser, and output location. For a Learn example without a specified workflow, start with an available reader journey on the Developer's local App.

1. Identify what the viewer should learn, the starting state, and the visible result. Check the exact control names and target URL before recording. Follow the [Learn visual authoring requirement](../../../developers/LEARN_ART_IMAGE_REQUIREMENT.md).
2. Use the running local App and a recorder available for the chosen browser or window. Prefer capturing the App tab or its viewport. If using a screen region, verify what it contains before starting and keep unrelated windows, account details, and notifications outside it. Use an available read-only example for the first application unless an editable demonstration is requested and the environment permits it.
3. Record the minimum actions with enough time to read the labels and see the outcome. Keep system audio and microphone off unless requested. Stop the recording when the result is visible. A mocked fixture can test recording mechanics, but label fixture video as such.
4. Save a purpose-named MP4 or WebM where requested. Use an ignored `reference/captures/` path for review drafts. For inclusion in Learn, use the established public asset path and provide adjacent written steps or a transcript. Caption spoken instructions.
5. Play the saved video. Verify the opening state, the action, the final state, legibility, and the absence of unintended content. Report the local file, playback evidence, source route, and any limitation. Finish the capture and leave the Developer's server and unrelated sessions as found.

For registered Project demos linked to Multimedia, use the [ThreeD Playwright recording and publishing skill](../threed-playwright-media-publishing/SKILL.md) to continue from the verified capture through the Project refresh. Use this capture workflow on its own for local examples and preview-only requests.

Follow [AGENTS.md](../../../../AGENTS.md) for App writes, server control, sharing, publication, and release boundaries.
