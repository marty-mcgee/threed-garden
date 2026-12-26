# ThreeD Design — Materials & Estimates

Development roadmap agreed December 26, 2026. Version numbers are planning targets. The six milestones ship together in the [v0.47.5 candidate](../releases/v0.47.5.md). The existing quantity report and owner estimate editor are the starting point. Design owns measurements and assignments. Project Save owns persistence.

| Target | Milestone | Acceptance |
| --- | --- | --- |
| v0.47.0 | Automatic Material Assignments and Estimate Generation | Preview material suggestions by Level from native geometry, identify uncertain assignments, include only reviewed items and preserve existing prices, costs and revisions. Repeating generation must avoid duplicates. |
| v0.47.1 | Material Library and Construction Assemblies | Reuse specifications, supplier prices and wall, floor, roof and foundation assemblies across Projects. Keep Project quotes stable when library prices change. |
| v0.47.2 | Visual Material Selection and Cost Dashboard | Show contributing objects in the plan and Scene. Compare category costs, budget and cost per unit of floor area with coverage gaps visible. |
| v0.47.3 | Estimate Comparisons and Professional Reports | Compare two revisions by quantity, price and total. Produce branded PDF estimates with Project images, specifications and assumptions. |
| v0.47.4 | Garden and Landscape Estimates | Extend measurement rules to soil, planting, raised beds, irrigation, paving, fencing and FarmBot installation materials. No device commands. |
| v0.47.5 | Documentation and Learn Guides | After completing v0.47.0 through v0.47.4, document the verified workflows with actual App captures and verify the saved Learn Guides in the reader. |

Live supplier pricing and availability require an authorized supplier and a defined region. Keep catalog import available independently. Review new storage and access requirements before expanding the existing Project contract.

The [Material Library](../users/THREED_CONTROLS.md#material-library) uses dedicated owner records for reusable materials and assemblies. A shared specification excludes purchase prices and supplier identifiers. Copies in Project estimates are independent snapshots. See the [migration and acceptance record](../releases/v0.47.5.md#threed-design--material-library).

## First implementation

Manual assembly creation currently starts with every matching object. For a house, applying both exterior and interior assemblies this way can count the same wall twice. Generate Estimate should group sources by Level and measurement, use floor adjacency as a suggestion, and show the contributing objects. Skip objects already covered by any rule, including unpriced and incomplete rules. Never infer prices from appearance. Keep acceptance in the current draft until **Save Project**.
