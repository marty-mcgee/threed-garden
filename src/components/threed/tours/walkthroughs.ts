import type { Definition, WalkthroughHint } from '@/libraries/services/project/walkthrough-contract';
import type { Hint } from './ProjectTourHints';
import type { WalkthroughId } from '@/libraries/services/threed/markers/project-view-state-core';
import { adjacentFloorSides, type DesignDocument } from '@/libraries/services/threed/design/document';

export interface TourEvidence {
  design: DesignDocument;
  designing: boolean;
  assets: boolean;
  assigned: boolean;
  priced: boolean;
  saved: boolean;
  savedDesign: boolean;
}

interface Step {
  title: string;
  hints: readonly Hint[];
  detected?: boolean;
  confirm?: string;
}

interface Guide {
  name: string;
  objective: string;
  steps: Step[];
}

function task(title: string, hint: Hint, detected?: boolean, confirm?: string): Step {
  return {
    title,
    hints: [hint],
    detected,
    confirm,
  };
}

const roomSteps: {
  title: string;
  hints: readonly Hint[];
}[] = [
  {
    title: 'Draw the first room',
    hints: [
      ['Design Mode', 'Choose the crossed tools in the top bar. The drawing grid opens below the Scene.'],
      ['Project Measurement Units', 'In Design settings, choose Metric. On a phone, scroll below the canvases.'],
      ['Wall', 'Leave Connect Wall Endpoints on. Tap four corners of a 4 m by 3 m room, then the first corner again. Choose Select to stop.'],
    ],
  },
  {
    title: 'Check the dimensions',
    hints: [
      ['Dimensions', 'Turn on the ruler. Look for a 4 m width and a 3 m depth.'],
      ['Select', 'Pick a Wall under Project Assets, then Architecture. Set Corner X values 400 cm apart and Corner Z values 300 cm apart.'],
    ],
  },
  {
    title: 'Trace the Floor',
    hints: [
      ['Floor', 'Keep Connect Floor Corners on. Tap each corner, then the first again to fill the rectangle.'],
      ['3D View', 'Check for one continuous surface inside the Walls.'],
    ],
  },
  {
    title: 'Add a Door and Window',
    hints: [
      ['Door', 'Tap the middle of a short Wall. Keep the opposite Wall clear.'],
      ['Window', 'Tap a long Wall away from a corner. Check the opening above the sill.'],
    ],
  },
  {
    title: 'Connect the second room',
    hints: [
      ['Wall', 'From one end of the clear short Wall, draw 2 m outward, 3 m parallel to it, then back to its other end.'],
      ['Select', 'Stop at the opposite endpoint. Count seven Walls under Architecture.'],
    ],
  },
  {
    title: 'Join the rooms',
    hints: [
      ['Floor', 'Trace only the new room. Check for separate Floors of 12 and 6 square metres.'],
      ['Door', 'Tap the shared Wall. Look for one passage between the rooms.'],
    ],
  },
  {
    title: 'Save and reopen',
    hints: [
      ['Save Project', 'Choose the disk icon and wait for confirmation. Reopen the same Project number from Dashboard. Check for seven Walls, two Floors, two Doors and one Window.'],
    ],
  },
];

export function walkthroughs(evidence: TourEvidence | undefined, model: boolean, environment: boolean): Record<WalkthroughId, Guide> {
  const doc = evidence?.design;
  const walls = doc?.walls ?? [];
  const openings = doc?.openings ?? [];
  const floors = doc?.floors ?? [];
  const joined = !!doc && openings.some(o => o.kind === 'door' && walls.some(w =>
    w.id === o.wallId && adjacentFloorSides(doc, w).size === 2));
  const outdoor = floors.some(f => f.surface === 'patio' || f.surface === 'driveway');
  const finished = [...walls, ...floors].some(item => !!item.appearance);
  return {
    start: {
      name: 'Getting Started',
      objective: 'Find Surface Modes, panels and tools.',
      steps: [
        task('Open the drawing grid', ['Design Mode', 'Switch from the cube to the crossed tools. Look for the grid below the Scene.'], !!evidence?.designing),
        task('Explore the side panel', ['Assets', 'Open Assets in 3D or return to Design. Find Project Assets and expand Design Properties below it.'], !!evidence?.assets, 'I found both panels'),
        task('Return to the tour', ['Tools', 'Close Project Tour with X. Choose Tools, then Project Tour to return to this step.'], true, 'I reopened Project Tour'),
      ],
    },
    home: {
      name: 'Home Design',
      objective: 'Build a room with a Door and Window.',
      steps: [
        { ...roomSteps[0], detected: walls.length >= 4, confirm: 'Four Walls enclose my room' },
        { ...roomSteps[1], confirm: 'I checked both spans' },
        { ...roomSteps[2], detected: floors.some(f => !f.surface) },
        { ...roomSteps[3], detected: openings.some(o => o.kind === 'door') && openings.some(o => o.kind === 'window') },
      ],
    },
    connected: {
      name: 'Connected Rooms',
      objective: 'Extend a first room with a shared Wall and Door.',
      steps: [
        { ...roomSteps[4], detected: walls.length >= 7, confirm: 'I used one shared Wall' },
        { ...roomSteps[5], detected: joined },
        { ...roomSteps[6], detected: joined && !!evidence?.savedDesign && walls.length >= 7 && openings.filter(o => o.kind === 'door').length >= 2 && openings.some(o => o.kind === 'window'), confirm: 'I reopened and checked both rooms' },
      ],
    },
    scene: {
      name: '3D Scene',
      objective: 'Choose ground, add a Model and Character, then review.',
      steps: [],
    },
    interior: {
      name: 'Interior Design',
      objective: 'Furnish a room and adjust finishes and lighting.',
      steps: [
        task('Furnish an existing room', ['Model Library', 'Choose furniture and place it inside the Floor. Check that the Door swings clear.'], model, 'The furniture fits'),
        task('Apply a finish', ['Select', 'In Design, pick a Wall or Floor. Under Appearance change the object color or texture and inspect it in 3D.'], finished),
        task('Check lighting', ['Scene', 'In 3D, open Scene and find Architectural lighting. Adjust the fill and compare shadow detail on the furniture.'], undefined, 'I compared the lighting'),
      ],
    },
    landscape: {
      name: 'Landscape Design',
      objective: 'Choose terrain, trace a path and add planting.',
      steps: [
        task('Inspect the ground', ['Terrain', 'Choose terrain for the site. Check where the entrance meets the ground in 3D.'], environment, 'I checked the ground level'),
        task('Make a pathway', ['Patio / Driveway', 'In Design, trace a narrow strip from the entrance and tap the first corner again. Check the paved surface.'], outdoor),
        task('Plant along the edge', ['Model Library', 'Place a plant Model beside the paving. Inspect the path in 3D and keep it clear.'], model, 'The path is clear'),
      ],
    },
    materials: {
      name: 'Materials & Estimates',
      objective: 'Measure surfaces, assign products and review costs.',
      steps: [
        task('Read quantities', ['Assets', 'In Design, expand Material Quantities. Compare a Floor area with its length times width.'], floors.length > 0, 'I checked the area'),
        task('Assign material', ['Estimates', 'Open Materials & Estimates. Select the measured surface and assign a material with a purchase unit and coverage.'], !!evidence?.assigned),
        task('Check cost', ['Estimates', 'Enter a positive price per purchase unit. Compare the quantity including waste times price with the material subtotal.'], !!evidence?.priced, 'I verified the subtotal'),
      ],
    },
    versions: {
      name: 'Project Versions',
      objective: 'Save, duplicate, compare and recover private alternatives.',
      steps: [
        task('Save the original', ['Save Project', 'Note the original Project number. Save your work and wait for confirmation before creating another version.'], !!evidence?.saved),
        task('Create a private alternative', ['Save As', 'Save this step first. Choose Save As: New Version and give the copy a distinct name. Verify its number and privacy, then return to the original.'], undefined, 'I verified the private copy'),
        task('Compare alternatives', ['Dashboard', 'Save first. Open each Project number from Dashboard in separate tabs. Compare the same view and note a difference or verify identical contents.'], undefined, 'I compared both Projects'),
        task('Recover separately', ['Dashboard', 'Save first. In your original Project history, inspect a saved version. Recover it as a separate private Project. Check both numbers and return to the unchanged original.'], undefined, 'I verified recovery and the original'),
      ],
    },
  };
}

export function walkthroughTemplates(): Definition[] {
  const guides = walkthroughs(undefined, false, false);
  return Object.values(guides).map(guide => ({
    name: guide.name,
    objective: guide.objective,
    hints: guide === guides.scene ? [
      ['Tools', 'Open Project Tour, choose the built-in 3D Scene and select ground or Terrain.'],
      ['Add', 'In 3D, choose a Model and place it on the ground.'],
      ['Add', 'Place a Character beside the Model with space to move.'],
      ['3D View', 'Check that the Character and Model both appear on the ground.'],
      ['Save Project', 'Save and check the confirmation.'],
    ] : guide.steps.flatMap(step => step.hints.map(([target, tip]): WalkthroughHint => {
      if (target === 'Model Library') return ['Add', 'In 3D choose a Model. ' + tip];
      if (target === 'Terrain') return ['Tools', 'Use Project Tour, then 3D Scene. ' + tip];
      if (target === 'Ground' || target === 'Frame Scene' || target === 'Character Library') return ['Tools', tip];
      return [target, tip];
    })),
  }));
}
