import type { Metadata } from 'next';
import { FIRST_PROJECT_VIDEO_POSTER } from './app-links';
import { defaultPublicSiteUrl, metaTagsMetadata, metaTagsOverrides, type AppMetaTags } from './meta-tags';

// These entry pages are public without a session and have no database visibility state.
const publicDiscoveryPages = [
  {
    path: '/',
    title: 'ThreeD Garden | 2D Garden Plans and Interactive 3D Scenes',
    description: 'Draw a garden plan in 2D, explore it in 3D, and save your Project to continue later.',
    image: { path: FIRST_PROJECT_VIDEO_POSTER, alt: 'A starter garden Project in the ThreeD workspace' },
  },
  {
    path: '/learn',
    title: 'Learn ThreeD Garden',
    description: 'Learn to create Projects, draw plans, place Models, and explore your designs in 3D.',
    image: { path: '/learn/screenshots/deck-design-workspace.webp', alt: 'Inglenook Home Design shown in 3D above its 2D deck plan' },
  },
  {
    path: '/learn/first-project',
    title: 'Build Your First Project | ThreeD Garden',
    description: 'Watch the 46-second walkthrough, then create a starter Project, place a Model and a Character, and save your Scene.',
    image: { path: FIRST_PROJECT_VIDEO_POSTER, alt: 'The ThreeD workspace shown in the First Project video' },
  },
];

export const publicDiscoveryUrls = publicDiscoveryPages.map(page => new URL(page.path, defaultPublicSiteUrl).href);

export function publicDiscoveryMetadata(snapshot: AppMetaTags, pathname: string): Metadata {
  const metadata = metaTagsMetadata(snapshot, pathname);
  const page = publicDiscoveryPages.find(candidate => candidate.path === pathname);
  if (!page) return metadata;

  const overrides = metaTagsOverrides(snapshot);
  const image = { url: new URL(page.image.path, defaultPublicSiteUrl).href, alt: page.image.alt };
  const openGraph = {
    ...metadata.openGraph,
    type: 'website' as const,
    title: overrides.openGraph?.title ?? page.title,
    description: overrides.openGraph?.description ?? overrides.description ?? page.description,
    images: overrides.openGraph?.images ?? [image],
  };
  return {
    ...metadata,
    description: overrides.description ?? page.description,
    openGraph,
    twitter: {
      card: 'summary_large_image',
      title: openGraph.title,
      description: openGraph.description,
      images: openGraph.images,
      ...metadata.twitter,
    },
  };
}
