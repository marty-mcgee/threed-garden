import { PageHeadingText } from '@/components/layout/AppPageTitle';
import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { db } from '@/libraries/db/client';
import { learnGuideService } from '@/libraries/services/learn/service';
import { ArrowRight, BookOpen, ChevronDown, ExternalLink, Focus, Github, HardDriveDownload, PencilRuler } from 'lucide-react';
import { WhyThreeDApp } from '@/components/home/WhyThreeDApp';
import { LearnGuideLibrary } from '@/components/learn/LearnGuideLibrary';
import { FeaturedCategorySection } from '@/components/learn/FeaturedCategorySection';
import { LearnPreview } from '@/components/learn/LearnPreview';
import { guideCardScreenshots } from '@/components/learn/guide-illustrations';

export const metadata = {
  description: 'Learn ThreeD App: create Projects, draw designs, prepare Models, explore Multimedia and manage your workspace.',
};

const documentationRoot = 'https://github.com/marty-mcgee/threed-garden';

const guideTopics = [
  {
    href: '/learn/first-project#deck-and-railing',
    topic: 'deck-and-railing',
    label: 'Draw a Deck and Railing',
    detail: 'Set the Deck elevation, post length and Railing rise.',
    Icon: PencilRuler,
  },
  {
    href: '#draw-room',
    topic: 'draw-room',
    label: 'Draw a room',
    detail: 'Lay out Walls, Floors, Doors, and Windows in Design.',
    Icon: PencilRuler,
  },
  {
    href: '#object-properties',
    topic: 'object-properties',
    label: 'Edit an object',
    detail: 'Open its DetailsCard from the 2D or 3D Canvas.',
    Icon: Focus,
  },
  {
    href: '#save-reopen',
    topic: 'save-reopen',
    label: 'Save and reopen',
    detail: 'Save your Project and check your work when you reopen it.',
    Icon: HardDriveDownload,
  },
];

const troubleshooting = [
  {
    question: 'I cannot edit or save',
    answer: 'Sign in and open a Project you own. To start your own workspace, choose New Project. If Save fails, keep the page open and retry. You can also export the Design as a backup.',
  },
  {
    question: 'My floor disappeared',
    answer: 'Click at least three corners, then choose Finish Floor, press Enter, or click the first corner. Escape cancels an unfinished floor.',
  },
  {
    question: 'I cannot find an object',
    answer: 'Clear the Project Assets search, expand Architecture, and choose Locate on the object. Check its Level and the Designs visibility switch. In Design, try Fit Plan. If a Model reports a loading error, retry before placing another copy.',
  },
  {
    question: 'An import or opening is rejected',
    answer: 'Check the validation message. Review omitted content before confirming a Design import. Doors and Windows must fit inside their Wall without overlapping another opening.',
  },
  {
    question: 'A Model is Ready but does not look right',
    answer: 'Open the Model preview and check its loading feedback. Review Required files and Materials in the Model’s Admin Files tab. Materials can come from embedded textures, material colors, or assigned Textures.',
  },
  {
    question: 'I cannot change Users or global Module appearance',
    answer: 'These changes require an active Super Admin account. Admins manage their own content and personal settings. Check your sidebar preferences if a navigation item is missing.',
  },
];

const heroAction = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-emerald-300';
const resourceAction = 'inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors hover:border-emerald-600/50 hover:bg-emerald-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

async function BuildingStandardsFeature() {
  await connection();
  const guides = await learnGuideService(db).publicCategory('building-standards').catch(() => []);
  if (!guides.length) return null;
  return (
    <FeaturedCategorySection>
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
          <BookOpen aria-hidden="true" className="size-4" /> Featured category
        </p>
        <h2 id="standards-title" className="text-2xl font-bold tracking-tight sm:text-3xl">{guides[0].category}</h2>
        <p className="max-w-md text-muted-foreground">Compare California, Oregon and Arizona, check official sources and find out which questions to ask before you design.</p>
      </div>
      <nav aria-label="Building Standards guides" className="divide-y rounded-xl border bg-card px-4">
        {guides.map((guide, index) => (
          <Link key={guide.slug} href={'/learn/guides/' + guide.slug} prefetch={false}
            className="group flex min-h-12 items-center gap-3 py-3 text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            <span aria-hidden="true" className="font-mono text-xs text-emerald-800 dark:text-emerald-300">{String(index + 1).padStart(2, '0')}</span>
            {guide.title}
            <ArrowRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
          </Link>
        ))}
      </nav>
    </FeaturedCategorySection>
  );
}

export default function LearnPage() {
  return (
    <main className="threed-presentation min-w-0 text-base leading-relaxed">
      <section id="first-project" aria-labelledby="learn-title" className="scroll-mt-24 border-b border-emerald-300/15 bg-[#091c16] text-white">
        <div className="mx-auto grid max-w-[88rem] items-center gap-8 px-4 py-10 sm:px-8 sm:py-14 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-12 lg:py-16">
          <div className="min-w-0">
            <h1 id="learn-title" className="text-[clamp(2.75rem,6vw,5rem)] leading-none font-bold tracking-tight"><PageHeadingText>
              Learn <span className="text-emerald-300">ThreeD</span>
            </PageHeadingText></h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-emerald-50/85 sm:text-xl">
              Start a Project, draw a plan in 2D, and see it take shape in the 3D Scene.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/learn/first-project" className={`${heroAction} border-emerald-50 bg-emerald-50 text-emerald-950 hover:border-emerald-200 hover:bg-emerald-200`}>
                Start your first Project
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
              <a href="#how-to" className={`${heroAction} border-white/25 text-white hover:bg-white/10`}>
                <BookOpen aria-hidden="true" className="size-4 shrink-0" />
                Browse guides
              </a>
            </div>
          </div>
          <LearnPreview />
        </div>
      </section>

      <div className="mx-auto max-w-[88rem] space-y-12 px-4 py-10 sm:space-y-16 sm:px-8 sm:py-14">
        <Suspense fallback={null}><BuildingStandardsFeature /></Suspense>
        <section aria-labelledby="learn-path-title">
          <h2 id="learn-path-title" className="scroll-mt-24 text-2xl font-bold tracking-tight sm:text-3xl">Practice a task</h2>
          <nav aria-label="Practice guides" className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {guideTopics.map(({ href, topic, label, detail, Icon }) => {
              const screenshot = guideCardScreenshots.get(topic);
              return <a key={href} href={href} className="group min-w-0 overflow-hidden rounded-xl border bg-card transition-colors hover:border-emerald-600/50 hover:bg-emerald-500/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                {screenshot && <Image
                  src={screenshot.src}
                  alt=""
                  width={screenshot.width}
                  height={screenshot.height}
                  unoptimized
                  className="block aspect-video w-full border-b object-cover"
                />}
                <span className="flex min-w-0 items-start gap-3 p-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{label}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{detail}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                </span>
              </a>;
            })}
          </nav>
        </section>

        <section id="how-to" aria-labelledby="learn-guides-title" className="scroll-mt-24 space-y-5 border-t pt-8 sm:pt-10">
          <h2 id="learn-guides-title" className="text-2xl font-bold tracking-tight sm:text-3xl">How-to guides</h2>
          <Suspense fallback={<p role="status" className="text-muted-foreground">Loading Learn guides…</p>}>
            <LearnGuideLibrary />
          </Suspense>
        </section>

        <section id="troubleshooting" aria-labelledby="learn-help-title" className="grid scroll-mt-24 gap-5 border-t pt-8 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
          <h2 id="learn-help-title" className="text-2xl font-bold tracking-tight sm:text-3xl">Troubleshooting</h2>
          <div className="min-w-0 divide-y overflow-hidden rounded-xl border bg-card">
            {troubleshooting.map(({ question, answer }) => (
              <details key={question} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5 [&::-webkit-details-marker]:hidden">
                  {question}
                  <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
                </summary>
                <p className="px-4 pt-1 pb-4 text-sm leading-relaxed text-muted-foreground sm:px-5">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="about" aria-labelledby="learn-resources-title" className="scroll-mt-24 space-y-4 border-t pt-8 sm:pt-10">
          <h2 id="learn-resources-title" className="text-2xl font-bold tracking-tight sm:text-3xl">ThreeD resources</h2>
          <p className="max-w-2xl text-muted-foreground">Browse the App’s data structure, documentation, and MIT-licensed source code.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/learn/data-structure" className={resourceAction}>Explore Data Structure<ArrowRight aria-hidden="true" className="size-4" /></Link>
            <a href={`${documentationRoot}/blob/main/docs/README.md`} target="_blank" rel="noopener noreferrer" className={resourceAction}>Read documentation<ExternalLink aria-hidden="true" className="size-4" /><span className="sr-only"> (opens in a new tab)</span></a>
            <a href={documentationRoot} target="_blank" rel="noopener noreferrer" className={resourceAction}><Github aria-hidden="true" className="size-4 shrink-0" />View source on GitHub<ExternalLink aria-hidden="true" className="size-4" /><span className="sr-only"> (opens in a new tab)</span></a>
          </div>
        </section>
        <WhyThreeDApp />
      </div>
    </main>
  );
}
