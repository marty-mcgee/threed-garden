---
name: manage-threed-learn-guides
description: Create, update, and verify saved ThreeD App Learn Guides through the Learn back end. Use when the Developer asks to add a Learn Guide to the App, edit a saved Guide, or return its saved ID and reader link.
---

# Manage ThreeD Learn Guides

Read [ThreeD Learn](../../../developers/THREED_LEARN.md) for ownership, visibility, and the API contract. Use the [Learn image requirements](../../../developers/LEARN_ART_IMAGE_REQUIREMENT.md) when preparing visual instructions.

## Save the Guide

1. Confirm the Guide title, stable slug, approved App/database target, and any requested publication state. For an editorial draft, use Active on, Published off, and Public off. Keep repository source links distinct from reader links. In the saved Markdown, use App paths for App resources and served image URLs for screenshots. The Guide page supplies its own title heading.
2. Look up the exact slug before creating. Use an existing authenticated Super Admin context to call the editorial endpoints in `src/app/api/learn/guides/route.ts`. Use the same App origin for writes. For a new record send `POST /api/learn/guides`. For a requested update, read the current record and send `PUT` with its ID and revision. A duplicate slug or stale revision calls for a fresh read and comparison before any further write.
3. For an explicitly authorized back-end save, resolve the named owner to exactly one active, non-deleted Super Admin. Use the existing Learn service to create the approved Guide or update the specified revision. It checks the actor and writes ownership, attribution and Category assignments in its transaction. If the slug already exists, compare its owner and content before acting. Observe the repository live-system boundaries and the tool approval decision.
4. Read back the saved ID, slug, content and visibility in the target App. After an ambiguous response, look up the exact slug before retrying. Verify the reader returns that Guide at the exact URL with the intended access, signed in for a private draft or signed out for a public Guide. A successful page-shell response alone does not verify the Guide. Share the reader URL after that check passes. If the record is missing or reader access cannot be verified, report the observed status and link to the repository source if available.

For a failed save, identify the operation and database error in the same context as the failure. An unauthenticated shell response establishes only that request’s access. Compare a confirmed missing table or column against the checked-in Learn prerequisites for the affected database. For an authorized back-end verification, report the owner-scoped reader result and the guest API status separately from any signed-in browser check.
