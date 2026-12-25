# Unreleased

## ThreeD App v0.46.x

**Focus — Unify Dashboard and Admin with Shared Components.** When both surfaces present the same data, a change to the shared field, label, help text or layout should reach both. Each surface keeps its permissions, draft handling and explicit Save action.

[v0.46.0 - ThreeD Shared Components](v0.46.0.md) covers the first group of shared controls and their verification. Use [Scene Appearance](v0.46.0.md#reference-implementation) as the reference for future pairs.

### Acceptance for each pair

- Trace both callers to their existing schema and service. Share the controls for equivalent fields. Keep validation limits, unit conversions and request payloads consistent with each existing operation.
- Compare the same sample record side by side at equal widths in light and dark themes. Check a 320 px viewport, keyboard navigation, accessible labels and focus after closing an overlay.
- Exercise editable and read-only states with mocked requests. Verify draft retention on failure, explicit Save, and reopen in the other surface. Check that unchanged fields survive and locked fields never enter a write.
- Record results in the corresponding patch record when a version is selected. Track local checks, user review and production confirmation separately.
