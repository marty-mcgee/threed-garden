import { LearnGuideReader } from '@/components/learn/LearnGuideReader';
import { readLearnGuideNavigation } from '@/components/learn/learn-guide-navigation';

export const metadata = { title: 'Learn ThreeD guide', description: 'Read a ThreeD App guide.' };

export default async function LearnGuidePage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const navigation = readLearnGuideNavigation(key => query[key]);
  return <main className="threed-presentation min-w-0 px-6 py-8 text-base leading-relaxed sm:py-12"><LearnGuideReader slug={slug} navigation={navigation} /></main>;
}
