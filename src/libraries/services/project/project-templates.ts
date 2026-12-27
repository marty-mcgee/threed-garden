export const PROJECT_TEMPLATE_KEYS = ['blank', 'threed-starter', 'complete-app'] as const;

export type ProjectTemplateKey = (typeof PROJECT_TEMPLATE_KEYS)[number];

export type ProjectStart = {
  name: string;
  template: ProjectTemplateKey;
  view?: 'design' | '3d';
  firstStep: string;
  sampleName: string;
  sampleBrief: string;
};

export const PROJECT_STARTS: readonly ProjectStart[] = [
  {
    name: 'Home Design',
    sampleName: 'Reading room',
    sampleBrief: 'Plan a 4 m by 3 m reading room. Leave space for a door on the short wall and a window beside a desk.',
    template: 'threed-starter',
    view: 'design',
    firstStep: 'Draw the walls of one room in Design, then choose Save Project. Try a 4 m by 3 m room.',
  },
  {
    name: 'Garden Planning',
    sampleName: 'Kitchen garden',
    sampleBrief: 'Place two raised beds with a path between them. Use one for tomatoes and one for herbs.',
    template: 'threed-starter',
    view: '3d',
    firstStep: 'Open Add and choose Beds. Place a bed, then add Plantings and save the Project.',
  },
  {
    name: 'Construction Estimate',
    sampleName: 'Studio flooring',
    sampleBrief: 'Compare two flooring options for a 4 m by 3 m studio. Check the measured 12 m² before allowing for waste.',
    template: 'threed-starter',
    view: 'design',
    firstStep: 'Draw a Floor in Design. Open Project Assets → Materials & Estimates and choose Generate Estimate.',
  },
  {
    name: 'Interactive Experience',
    sampleName: 'Garden walk',
    sampleBrief: 'Place a Character near a garden entrance and plan a walk to the first bed. Keep the route clear.',
    template: 'threed-starter',
    view: '3d',
    firstStep: 'Choose Add → Characters to place a Character. Open Tools → Scenarios to plan its first action.',
  },
  {
    name: 'FarmBot Installation',
    sampleName: 'Bed materials study',
    sampleBrief: 'Estimate bed edging and fill for a 3 m by 1.5 m footprint. Compare material quantities only.',
    template: 'threed-starter',
    view: 'design',
    firstStep: 'Draw a Floor for the bed footprint. In Materials & Estimates, choose Garden & Landscape → FarmBot installation. This estimates materials only.',
  },
  {
    name: 'Start from Scratch',
    sampleName: 'Site study',
    sampleBrief: 'Record the site dimensions, constraints and intended use before choosing which Modules to add.',
    template: 'blank',
    firstStep: 'Name your blank Project and choose whether to make it public. Choose ThreeD Starter instead if you want to draw immediately.',
  },
];
export const PROJECT_MODULE_TITLES = {
  threed: 'ThreeD Module',
  multimedia: 'Multimedia Module',
  traffic: 'Traffic Module',
} as const;

export type ProjectTemplateModuleType = keyof typeof PROJECT_MODULE_TITLES;
export const PROJECT_MODULE_TYPES = Object.keys(PROJECT_MODULE_TITLES) as ProjectTemplateModuleType[];


export interface ProjectTemplateDefinition {
  key: ProjectTemplateKey;
  name: string;
  description: string;
  modules: readonly ProjectTemplateModuleType[];
}

export const PROJECT_TEMPLATES: readonly ProjectTemplateDefinition[] = [
  {
    key: 'blank',
    name: 'Blank Project',
    description: 'Start with an empty Project and add each module deliberately.',
    modules: [],
  },
  {
    key: 'threed-starter',
    name: 'ThreeD Starter',
    description: 'Create a Project with a new ThreeD module, ready for Scene assets.',
    modules: ['threed'],
  },
  {
    key: 'complete-app',
    name: 'Complete App',
    description: 'Create new ThreeD, Traffic, and Music module foundations together.',
    modules: ['threed', 'traffic', 'multimedia'],
  },
] as const;

export function getProjectTemplate(key: unknown): ProjectTemplateDefinition | null {
  if (typeof key !== 'string') return null;
  return PROJECT_TEMPLATES.find((template) => template.key === key) ?? null;
}
