# Unreleased

Account and Billing work moved to the [v0.57.0 candidate](v0.57.0.md).

Building Standards Advisor work moved to the [v0.56.2 candidate](v0.56.2.md).

## Building Standards catalog

See the [v0.56.0 - Building Standards Foundation](v0.56.0.md) release record for migration and acceptance evidence.

Architectural Realism moved to the [v0.55.0 release record](v0.55.0.md).

Guided Project Experiences moved to the [v0.54.0 release record](v0.54.0.md).

First Room Experience moved to the [v0.53.0 release record](v0.53.0.md).

First Project Experience moved to the [v0.52.0 release record](v0.52.0.md).

Save, Recovery & Project Continuity moved to the [v0.51.0 release record](v0.51.0.md).

ThreeD App Visual Refinements moved to the [v0.50.9 release record](v0.50.9.md).

Professional Workflows & Monetization moved to the [v0.49.9 release record](v0.49.9.md).

User Experience & Paid Accounts moved to the [v0.48.9 release record](v0.48.9.md).

## ThreeD App v0.46.x

**Focus — Unify Dashboard and Admin with Shared Components.** When both surfaces present the same data, a change to the shared field, label, help text or layout should reach both. Each surface keeps its permissions, draft handling and explicit Save action.

[v0.46.0 - ThreeD Shared Components](v0.46.0.md) covers the first group of shared controls and their verification. Use [Scene Appearance](v0.46.0.md#reference-implementation) as the reference for future pairs.

### Six-stage roadmap

[v0.46.6 - ThreeD Responsive Shared Components](v0.46.6.md#production-status) shipped all six roadmap stages together. The version numbers below identify the stages.

| Stage | Patch | What to compare |
| --- | --- | --- |
| 1 | [v0.46.1 - ThreeD Terrain and Project Synchronization](v0.46.1.md) | Check height, dimensions and Level Colors in all four views, then preview a newer revision. |
| 2 | [v0.46.2 - ThreeD Shared Asset Library](v0.46.2.md) | Search Models, Plants, Characters and FarmBots in both surfaces. Compare Module assignments with Scene placement. |
| 3 | [v0.46.3 - ThreeD Plant and Planting Components](v0.46.3.md) | Inspect a linked Model, preview maturity, and compare Bed, spacing and quantity behavior. |
| 4 | [v0.46.4 - ThreeD Simulation and Scenario Components](v0.46.4.md) | Compare Actions, progress, Sensor readings, Results and Plant Growth timelines. |
| 5 | [v0.46.5 - ThreeD Architectural Appearance Components](v0.46.5.md) | Compare saved finishes with the editable sides and material samples in Design. |
| 6 | [v0.46.6 - ThreeD Responsive Shared Components](v0.46.6.md#threed-unified-forms-and-data-tables) | Exercise search, filters, paging, help, confirmations, errors, Save or Discard and compact Scene Setup. |

### Acceptance for each pair

- Trace both callers to their existing schema and service. Share the controls for equivalent fields. Keep validation limits, unit conversions and request payloads consistent with each existing operation.
- Compare the same sample record side by side at equal widths in light and dark themes. Check a 320 px viewport, keyboard navigation, accessible labels and focus after closing an overlay.
- Exercise editable and read-only states with mocked requests. Verify draft retention on failure, explicit Save, and reopen in the other surface. Check that unchanged fields survive and locked fields never enter a write.
- Record results in the corresponding patch record when a version is selected. Track local checks, user review and production confirmation separately.
