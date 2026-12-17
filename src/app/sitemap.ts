import type { MetadataRoute } from 'next';
import { publicDiscoveryUrls } from '@/libraries/config/public-discovery';

export default function sitemap(): MetadataRoute.Sitemap {
  return publicDiscoveryUrls.map(url => ({ url }));
}
