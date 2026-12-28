// Actual public Project captures shared by Home and Dashboard.
export const PROJECT_SHOWCASE = [
  {
    id: 17,
    title: 'ThreeD Plan Demo: Fun House',
    theme: 'Explore an architectural idea',
    description: 'See buildings and a structural frame alongside the linked Design plan.',
    featured_image: '/home/showcase/project-design.png',
    alt: 'Timber-framed houses, a translucent building and a garage with cars above the Fun House design plan.',
  },
  {
    id: 5,
    title: 'ThreeD Garden Project',
    theme: 'Arrange a space',
    description: 'Explore a garden setting with buildings, reusable Models and a corresponding plan.',
    featured_image: '/home/showcase/garden-project.png',
    alt: 'Red farm buildings on aerial terrain beneath a purple sky, above their footprints on the Design plan.',
  },
  {
    id: 15,
    title: 'ThreeD Soccer',
    theme: 'Discover an interactive Scene',
    description: 'Look around a soccer Project with Characters, a field and Terrain. Available interactions depend on the Project setup.',
    featured_image: '/home/showcase/soccer-project.png',
    alt: 'Soccer pitch with two goals and raised green Terrain, above a plan view of the field.',
  },
];

// All captured Project defaults; Home retains its curated three-card showcase.
export const PROJECT_CAPTURES = [
  ...PROJECT_SHOWCASE,
  {
    id: 18,
    title: 'Inglenook Home Design',
    featured_image: '/home/showcase/inglenook-project-18.webp',
    alt: 'Inglenook house walls positioned over an aerial site image.',
  },
  {
    id: 20,
    title: 'Inglenook Home Design v003',
    featured_image: '/home/showcase/inglenook-project-20.webp',
    alt: 'Blue gabled house with tall windows, a raised wooden deck and landscaping in the 3D Scene.',
  },
  {
    id: 21,
    title: 'ThreeD Physics: Soccer Simulations + Scenarios',
    featured_image: '/home/showcase/soccer-simulations-project-21.png',
    alt: 'Six Characters around midfield above the Soccer Field plan, with the saved Run + Kick Scenario visible.',
  },
  {
    id: 16,
    title: 'ThreeD Physics: Bouncy Castle v001',
    featured_image: '/home/showcase/bouncy-castle-project.png',
    alt: 'Actual Bouncy Castle Project showing a soccer field, walls and architectural elements above its Design plan.',
  },
  {
    id: 14,
    title: 'ThreeD App Tour',
    featured_image: '/home/showcase/app-tour-project.png',
    alt: 'Actual App Tour Project showing a Character and Terrain on a soccer field above its linked Design plan.',
  },
  {
    id: 8,
    title: 'ThreeD Farm Project',
    featured_image: '/home/showcase/farm-project.png',
    alt: 'A farmer beside two soccer balls in a yard with a red barn, hay bales and a wheelbarrow, above the farm plan.',
  },
];
