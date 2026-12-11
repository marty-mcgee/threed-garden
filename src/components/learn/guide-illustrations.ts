/** App captures shown for matching Guides returned by the Learn library. */
export const guideCardScreenshots = new Map([
  ['first-project', {
    src: '/learn/screenshots/create-project-template.png',
    alt: 'The Project template dialog with ThreeD Starter selected and fields for the Project’s name and description.',
    caption: 'Create a Project from a template',
    width: 2560,
    height: 1392,
  }],
  ['deck-and-railing', {
    src: '/home/showcase/inglenook-project-20.webp',
    alt: 'The Inglenook house with a raised wood Deck, stairs and Railing in the 3D Scene.',
    caption: 'Deck and Railing in the 3D Scene',
    width: 1920,
    height: 1080,
  }],
  ['project-multimedia', {
    src: '/learn/screenshots/inglenook-home-design-project-20.webp',
    alt: 'A photographed plan open in the Project reference viewer beside the 3D Scene and above the Design plan.',
    caption: 'Project Multimedia reference viewer',
    width: 2152,
    height: 1351,
  }],
  ['top-modules', {
    src: '/learn/screenshots/guide-top-modules.webp',
    alt: 'The Data Structure explorer showing Design, Multimedia, Traffic, Billing and Learn alongside shared foundations.',
    caption: 'Five Top Modules in the Data Structure explorer',
    width: 1328,
    height: 748,
  }],
  ['soccer-scenarios-and-simulations', {
    src: '/learn/screenshots/guide-soccer-goal-tracking.webp',
    alt: 'The Soccer Field and the Field and goal tracking controls for the Soccer Run + Kick Scenario.',
    caption: 'Goal tracking setup for Soccer Run + Kick',
    width: 1328,
    height: 748,
  }],
  ['project-video-walkthroughs', {
    src: '/learn/screenshots/project-21-scenario-06-sequential.webp',
    alt: 'Farmer Boy reaches the soccer ball as the Simulations panel shows Run to target for the first of six Simulations.',
    caption: 'Project #21 · Scenario #6 · One Character at a Time',
    width: 1328,
    height: 748,
  }],
  ['scenarios-simulations', {
    src: '/learn/screenshots/project-21-scenario-07-simultaneously.webp',
    alt: 'Two Characters approach the ball while the Simulations panel shows Simulations 1 and 2 running together.',
    caption: 'Project #21 · Scenario #7 · Two Characters at a Time',
    width: 1328,
    height: 748,
  }],
  ['draw-room', {
    src: '/learn/screenshots/guide-draw-room.webp',
    alt: 'The Inglenook structure above a 2D plan showing the connected shapes used to lay it out.',
    caption: 'Architecture in the Scene and the Design plan',
    width: 1328,
    height: 748,
  }],
  ['add-model', {
    src: '/learn/screenshots/guide-add-model.webp',
    alt: 'A placed tree selected in the Scene, with its DetailsCard and Model position fields visible.',
    caption: 'Inspect a placed Model in Project Assets',
    width: 1328,
    height: 748,
  }],
  ['object-properties', {
    src: '/learn/screenshots/guide-object-properties.webp',
    alt: 'A selected Deck in the 2D plan with its editable Design Properties in the sidebar.',
    caption: 'Selected Deck and its Design Properties',
    width: 1328,
    height: 748,
  }],
  ['view-modes', {
    src: '/learn/screenshots/guide-view-modes.webp',
    alt: 'The Inglenook house in the 3D Scene above its floor plan in ThreeD Design View.',
    caption: 'ThreeD Design View shows the Scene and plan together',
    width: 1600,
    height: 900,
  }],
  ['save-reopen', {
    src: '/learn/screenshots/guide-save-reopen.webp',
    alt: 'Two Projects on the Dashboard, each with an Open Project button.',
    caption: 'Reopen a saved Project from the Dashboard',
    width: 1328,
    height: 748,
  }],
  ['design-json', {
    src: '/learn/screenshots/guide-design-json.webp',
    alt: 'The Design plan and its toolbar with the import and export buttons alongside other editing controls.',
    caption: 'Design toolbar with architecture backup controls',
    width: 1276,
    height: 718,
  }],
  ['model-files', {
    src: '/learn/screenshots/guide-model-files.webp',
    alt: 'A vehicle preview beside Geometry and Materials settings in the Model’s Files tab, with attachments below the preview.',
    caption: 'Admin Model Files and Materials · October 23, 2026',
    width: 1328,
    height: 748,
  }],
  ['ground-map', {
    src: '/learn/screenshots/guide-ground-map.webp',
    alt: 'Houses and farm buildings placed over the aerial Ground Map in a Project Scene.',
    caption: 'Ground Map beneath the Project’s placed Models',
    width: 1328,
    height: 748,
  }],
  ['character-actions', {
    src: '/learn/screenshots/guide-character-actions.webp',
    alt: 'Farmer Kate beside a highlighted soccer ball, with the target and Character Control shown in her DetailsCard.',
    caption: 'Character Control with a soccer ball selected as the target',
    width: 1328,
    height: 748,
  }],
  ['multimedia-lyrics', {
    src: '/learn/screenshots/guide-multimedia-lyrics.webp',
    alt: 'The Multimedia player with album art, playback controls, a track list, and a Lyrics tab.',
    caption: 'Dashboard Multimedia player and Lyrics tab',
    width: 1328,
    height: 748,
  }],
  ['admin-navigation', {
    src: '/learn/screenshots/guide-admin-navigation.webp',
    alt: 'The Admin sidebar alongside the blank New Project setup form.',
    caption: 'Admin navigation and New Project setup',
    width: 1328,
    height: 748,
  }],
  ['app-settings', {
    src: '/learn/screenshots/guide-app-settings.webp',
    alt: 'App Settings shows shared Module colors and icons alongside browser-local appearance controls.',
    caption: 'App Settings · November 20, 2026',
    width: 1328,
    height: 748,
  }],
  ['manage-users', {
    src: '/learn/screenshots/guide-manage-users.webp',
    alt: 'The Users menu expanded beside the Edit User form for a test account.',
    caption: 'Admin Users and the Edit User form · December 6, 2026',
    width: 1328,
    height: 748,
  }],
]);

/** Static presentation for the existing guide topics; database Markdown remains authoritative. */
export const guideIllustrations = {
  'first-project': {
    alt: 'Create an owned ThreeD Project, make one change, save and reopen to inspect it.',
    caption: 'Start with one small change you can save and verify.'
  },
  'draw-room': {
    alt: 'Connected walls become a finished floor and an open 3D room with a window.',
    caption: 'Draw architecture in Design and inspect the same room in the Scene.'
  },
  'add-model': {
    alt: 'One reusable House Model supplies two Project instances with independent placements.',
    caption: 'The Library holds reusable Models; Project Assets holds placed instances.'
  },
  'object-properties': {
    alt: 'A selected wall connects to Design Properties, with separate Metric and Imperial unit examples.',
    caption: 'Select the object before editing. A unit change does not resize it.'
  },
  'view-modes': {
    alt: 'Design combines Scene and editable plan; 3D shows the Scene; 2D shows a map; Combined shows Scene and map.',
    caption: 'Design contains the editable plan. The 2D surface is the geographic map.'
  },
  'save-reopen': {
    alt: 'Make a change, save the Project, wait for confirmation, then reopen and inspect the change.',
    caption: 'Explicit Save and reopen make a useful first verification.'
  },
  'design-json': {
    alt: 'Architectural JSON passes through import review with Merge or Replace architecture choices before Project Save.',
    caption: 'Review the import scope. Architectural JSON is not a complete Project backup.'
  },
  'model-files': {
    alt: 'Geometry and supporting files, Materials, loaded Model preview, Library thumbnail and Top View image have separate jobs.',
    caption: 'Inspect the actual loaded Model as well as its saved files and images.'
  },
  'ground-map': {
    alt: 'Ground Map alignment settings position a flat site image beneath existing House and Tree placements.',
    caption: 'Align the reference image around your placements, then save the Project.'
  },
  'character-actions': {
    alt: 'A Character, a selected Scene target and readiness checks lead to a supported Action.',
    caption: 'Character, target, compatible Animation and readiness must agree.'
  },
  'scenarios-simulations': {
    alt: 'A saved Scenario plays its Simulations in order. Each Simulation runs Actions and produces a Result.',
    caption: 'Run Scenario plays the sequence. Run Simulation plays one saved Simulation.'
  },
  'multimedia-lyrics': {
    alt: 'An eligible public Album contains ordered Tracks; independent active Lyrics use their saved assignments and ownership.',
    caption: 'Albums, Tracks and Lyrics retain their own relationships and visibility rules.'
  },
  'admin-navigation': {
    alt: 'Admin navigation leads to record management and eligible asset assignments for the Project workspace.',
    caption: 'Manage records in Admin; place and inspect assigned content in the Project.'
  },
  'app-settings': {
    alt: 'Shared Module appearance, account preferences and browser-local Settings are shown as three distinct scopes.',
    caption: 'Check who a setting affects and which Save control retains it.'
  },
  'manage-users': {
    alt: 'Super Admin account management includes creation, explicit profile or role saves, and protected soft deletion.',
    caption: 'Account management retains ownership boundaries and deletion protections.'
  },
  'project-multimedia': {
    alt: 'A Project Assets Album opens one Project Multimedia overlay with Track selection and playback controls.',
    caption: 'Project Assets and the Multimedia overlay share Album and Track selection.'
  },
  'top-modules': {
    alt: 'ThreeD App has four peer Top Modules: ThreeD, Multimedia, Traffic and Learn.',
    caption: 'Four peer Top Modules use the existing schema-defined relationships.'
  }
} as const;

export type GuideIllustrationTopic = keyof typeof guideIllustrations;

const projectScreenshotCaptions: Partial<Record<GuideIllustrationTopic, string>> = {
  'draw-room': 'Follow the wall and roof outlines on the plan below, then look at the same home in the Scene above.',
  'view-modes': 'Design mode shows the editable floor plan below the 3D Scene. The Level controls sit along the bottom of the plan.',
  'project-multimedia': 'The reference viewer keeps the photographed site plan beside the house while you work. Its bottom toolbar includes zoom and fit controls.'
};

export function getGuideIllustration(topic: string) {
  if (!Object.hasOwn(guideIllustrations, topic)) return null;
  const key = topic as GuideIllustrationTopic;
  if (key === 'first-project') return {
    src: '/learn/screenshots/dashboard-open-project.webp',
    alt: 'Dashboard cards for Inglenook Home Design and Fun House, each with a featured image and an Open Project button.',
    label: 'Dashboard, captured November 25, 2026.',
    caption: 'Under Your available Projects, find Inglenook Home Design and choose Open Project below its image to explore the house.',
    width: 842,
    height: 545
  };
  const caption = projectScreenshotCaptions[key];
  if (caption) return {
    src: '/learn/screenshots/inglenook-home-design-project-20.webp',
    alt: 'Inglenook Home Design v003 with a site plan photo beside the 3D house and its editable floor plan below.',
    label: 'Hero Project #20, captured November 25, 2026.',
    caption,
    width: 2152,
    height: 1351
  };
  return {
    ...guideIllustrations[key],
    label: 'Conceptual illustration.',
    src: `/learn/illustrations/${key}.svg`,
    width: 1200,
    height: 640
  };
}
