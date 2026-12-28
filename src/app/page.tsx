'use client';

import { PageHeadingText } from '@/components/layout/AppPageTitle';
import Link from 'next/link';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { APP_DEMO_HREF, FIRST_PROJECT_START_HREF, FIRST_PROJECT_WALKTHROUGH_HREF } from '@/libraries/config/app-links';
import { ArrowLeftRight, ArrowRight, Play } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { ModuleIcon } from '@/components/settings/ModuleAppearanceProvider';
import { HomeMultimedia } from '@/components/home/HomeMultimedia';
import { HomeShowcase, HomeOnboarding, HomeQuestions } from '@/components/home/HomeIntroduction';
import { Button } from '@/components/ui/button';

const largeActionClassName = 'h-auto min-h-14 whitespace-normal rounded-xl px-7 py-4 text-base [&_svg]:size-5';
const greenOutlineClassName = 'border-emerald-700/25 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 hover:text-emerald-950 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-100';

function HomeProjectPreview() {
  const video = useRef<HTMLVideoElement>(null);
  const [split, setSplit] = useState(50);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  async function playPreview() {
    const player = video.current;
    if (!player) return;
    try {
      await player.play();
      player.focus({ preventScroll: true });
    } catch {
      setFailed(true);
    }
  }

  return (
    <figure className="relative aspect-video min-w-0 overflow-hidden rounded-2xl border border-foreground/15 bg-black shadow-xl">
      <video
        ref={video}
        className={`absolute inset-0 size-full origin-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-emerald-400 ${started ? '' : 'scale-125'}`}
        aria-label="Inglenook Home Design switches from a split floor plan and Scene to a full 3D view of the house and deck"
        src="/learn/videos/inglenook-design-to-3d.mp4"
        poster="/learn/videos/inglenook-design-to-3d.webp"
        preload="none"
        playsInline
        controls={started && !failed}
        tabIndex={started && !failed ? 0 : -1}
        onPlay={() => setStarted(true)}
        onEnded={event => {
          event.currentTarget.load();
          setStarted(false);
        }}
        onError={() => setFailed(true)}
      />
      {(!started || failed) && (
        <figcaption className="absolute inset-0 flex flex-col justify-end p-3 sm:p-5">
          <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
            <Image
              src="/home/showcase/inglenook-home-concept.webp"
              alt="Concept model of Inglenook Home Design in natural wood"
              fill
              unoptimized
              loading="eager"
              className="object-cover"
            />
          </div>
          <div className="pointer-events-none absolute inset-0 flex items-start justify-between bg-gradient-to-t from-black/60 via-transparent to-transparent p-3 text-xs font-medium text-white sm:p-5">
            <span className={`rounded-full bg-black/75 px-3 py-1 ${split < 38 ? 'invisible' : ''}`}>Concept</span>
            <span className={`rounded-full bg-black/75 px-3 py-1 ${split > 56 ? 'invisible' : ''}`}>Project 20 · 3D</span>
          </div>
          <input
            type="range"
            aria-label="Compare the Inglenook concept with the ThreeD Project 20 screenshot"
            aria-valuetext={`${split}% concept, ${100 - split}% ThreeD screenshot`}
            value={split}
            onChange={event => setSplit(event.currentTarget.valueAsNumber)}
            className="peer absolute inset-0 m-0 size-full cursor-ew-resize touch-pan-y appearance-none opacity-0 [&::-webkit-slider-thumb]:size-0 [&::-webkit-slider-thumb]:appearance-none"
          />
          <span
            aria-hidden="true"
            style={{ left: `${split}%` }}
            className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-md peer-focus-visible:[&>span]:ring-4 peer-focus-visible:[&>span]:ring-emerald-500"
          >
            <span className="absolute top-1/2 left-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-emerald-950 shadow-lg">
              <ArrowLeftRight className="size-5" />
            </span>
          </span>
          {failed ? (
            <Link href={FIRST_PROJECT_WALKTHROUGH_HREF} className="relative rounded-lg bg-black/80 p-3 text-sm text-white underline">
              Preview unavailable. Watch the First Project walkthrough.
            </Link>
          ) : (
            <button
              type="button"
              onClick={playPreview}
              className="group relative flex min-h-11 items-center gap-3 self-start rounded-full bg-white py-1.5 pr-4 pl-1.5 text-sm font-semibold text-emerald-950 shadow-lg hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <span className="grid size-8 place-items-center rounded-full bg-emerald-700 text-white group-hover:bg-emerald-800">
                <Play aria-hidden="true" className="size-4 fill-current" />
              </span>
              Play Design to 3D
              <span className="border-l border-emerald-950/20 pl-3 text-xs tabular-nums">0:06</span>
            </button>
          )}
        </figcaption>
      )}
    </figure>
  );
}

export default function HomePage() {
  const features = [
    {
      moduleKey: 'threed',
      title: 'ThreeD',
      description: 'Explore spaces through linked plans and 3D Scenes, with Models, Characters and garden layouts.',
      href: '/dashboard',
      action: 'Browse Projects',
      detail: 'Discover Projects available to you.',
    },
    {
      moduleKey: 'multimedia',
      title: 'Multimedia',
      description: 'Find an Album, choose a Track and enjoy music, video and lyrics in one place.',
      href: '/dashboard/multimedia',
      action: 'Explore Multimedia',
      detail: 'Browse published Albums and available media.',
    },
    {
      moduleKey: 'traffic',
      title: 'Traffic',
      description: 'Explore maps and reports from CHP, Caltrans, CalFire and Bay Area 511.',
      href: '/dashboard/traffic',
      action: 'Explore Traffic',
      detail: 'Coverage and updates depend on each provider.',
    },
    {
      moduleKey: 'learn',
      title: 'Learn',
      description: 'Get to know the App with task-based guides for Projects, Design, Models and more.',
      href: '/learn',
      action: 'Find a guide',
      detail: 'Read public guides at your own pace.',
    },
  ] as const;

  const techStack = [
    {
      name: 'TypeScript',
      url: 'https://www.typescriptlang.org',
    },
    {
      name: 'React',
      url: 'https://react.org',
    },
    {
      name: 'Next.js',
      url: 'https://nextjs.org',
    },
    {
      name: 'Three.js',
      url: 'https://threejs.org',
    },
    {
      name: 'React-Three',
      url: 'https://r3f.docs.pmnd.rs/next',
    },
    {
      name: 'Postgres',
      url: 'https://www.postgresql.org/about',
    },
    {
      name: 'Neon',
      url: 'https://neon.tech',
    },
    {
      name: 'Drizzle ORM',
      url: 'https://orm.drizzle.team',
    },
    {
      name: 'AWS S3',
      url: 'https://aws.amazon.com/s3',
    },
    {
      name: 'Vercel',
      url: 'https://vercel.com',
    },
  ];

  return (
    <div className="threed-presentation min-h-screen">
      <AppHeader surface="dashboard" />
      <main>
        <section aria-labelledby="home-title" className="threed-presentation-surface threed-presentation-featured overflow-hidden border-b">
          <div className="mx-auto grid max-w-7xl items-center gap-7 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[.85fr_1.15fr] lg:gap-10 lg:py-16">
            <div className="min-w-0">
              <p className="mb-5 text-xs font-semibold uppercase xl:text-sm tracking-[.16em] text-emerald-800 dark:text-emerald-200">ThreeD Garden &middot; An open-source workspace</p>
              <h1 id="home-title" className="max-w-xl text-4xl font-bold leading-tight tracking-tight text-foreground sm:text-5xl xl:text-6xl"><PageHeadingText>Plan your space.<br /><span className="text-emerald-800 dark:text-emerald-200">Build your world.</span></PageHeadingText></h1>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-foreground/85">Sketch a floor plan, add a deck or lay out a garden. Switch to 3D to explore your design from every angle.</p>
              <div className="mt-6 flex flex-wrap gap-3 max-sm:[&>a]:w-full lg:max-xl:[&>a]:w-full">
                <Button asChild variant="success" className={largeActionClassName}><Link href={FIRST_PROJECT_START_HREF}>Create Your First Project<ArrowRight aria-hidden="true" /></Link></Button>
                <Button asChild variant="outline" className={largeActionClassName + ' ' + greenOutlineClassName}><Link href={FIRST_PROJECT_WALKTHROUGH_HREF}>Watch the Walkthrough</Link></Button>
              </div>
            </div>
            <HomeProjectPreview />
          </div>
        </section>
        <section aria-labelledby="explore-title" className="mx-auto max-w-7xl px-6 py-12 sm:py-16">
          <div className="mb-8 max-w-2xl">
            <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-muted-foreground">Four ways to explore</p>
            <h2 id="explore-title" className="text-3xl font-bold tracking-tight sm:text-4xl">Where will your curiosity take you?</h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">Plan a space, discover media, explore a map or learn something new. Choose a place to begin.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(feature => (
              <article key={feature.moduleKey} className="threed-presentation-surface flex min-w-0 flex-col rounded-2xl border p-6">
                <ModuleIcon moduleKey={feature.moduleKey} className="mb-6 size-8" />
                <h3 className="text-xl font-semibold">{feature.title}</h3>
                <p className="mb-5 mt-3 text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
                <p className="mb-5 mt-auto text-xs leading-relaxed text-muted-foreground">{feature.detail}</p>
                <Button asChild variant="outline" className="h-auto min-h-12 justify-between gap-2 whitespace-normal rounded-xl px-4 py-3 text-left"><Link href={feature.href}>{feature.action}<ArrowRight aria-hidden="true" className="size-4 shrink-0" /></Link></Button>
              </article>
            ))}
          </div>
          <p className="mt-5 text-sm leading-relaxed text-muted-foreground">Guests can explore public content. Private Projects and editing tools remain available only to authorized accounts.</p>
        </section>
        <section aria-labelledby="home-possibilities" className="mx-auto grid max-w-7xl gap-6 border-t px-6 py-10 md:grid-cols-[1fr_1.4fr] md:gap-12">
          <h2 id="home-possibilities" className="text-2xl font-semibold tracking-tight sm:text-3xl">From a first idea to a space you can explore.</h2>
          <p className="text-base leading-relaxed text-muted-foreground">Bring editable plans, reusable Models, maps and Multimedia together in a Project. Explore a garden arrangement, explain an architectural concept or bring a Scene to life with supported Characters and Actions. Learn guides help you take the next step.</p>
        </section>
        <HomeShowcase />
        <HomeOnboarding />
        <HomeMultimedia />
        <HomeQuestions />

        <section aria-labelledby="home-developers" className="mx-auto max-w-7xl px-6 py-12">
          <div className="flex flex-wrap items-start justify-between gap-6 border-t pt-10">
            <div className="max-w-2xl">
              <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-muted-foreground">For developers and curious minds</p>
              <h2 id="home-developers" className="text-2xl font-semibold tracking-tight">Open source. Open to your ideas.</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Explore how ThreeD App works, read the documentation and build on the code. Application code is MIT-licensed; third-party assets may have their own terms.</p>
            </div>
            <Button asChild variant="outline" className="min-h-12 rounded-xl"><a href="https://github.com/marty-mcgee/threed-garden" target="_blank" rel="noopener noreferrer">Explore on GitHub<span aria-hidden="true">&nearr;</span></a></Button>
          </div>
          <div aria-label="Built with" className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
            {techStack.map(tech => <a key={tech.name} href={tech.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{tech.name}</a>)}
          </div>
        </section>
        <section aria-labelledby="home-next" className="threed-presentation-surface threed-presentation-featured border-y px-6 py-12 text-center sm:py-16">
          <h2 id="home-next" className="text-3xl font-bold tracking-tight">Your next idea starts with a little exploring.</h2>
          <p className="mx-auto mb-6 mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">Try the garden preview or find a guide. Sign in when you are ready to create and save your own Projects.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild variant="success" className={largeActionClassName}><Link href={APP_DEMO_HREF}>Explore a Demo<ArrowRight aria-hidden="true" /></Link></Button>
            <Button asChild variant="outline" className={largeActionClassName}><Link href="/learn">Learn ThreeD</Link></Button>
          </div>
          <Link href="/auth/sign-in" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">Sign in to your account</Link>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
