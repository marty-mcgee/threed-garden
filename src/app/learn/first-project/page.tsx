import { PageHeadingText } from '@/components/layout/AppPageTitle';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, BookOpen, Rocket } from 'lucide-react';
import { APP_DEMO_HREF, FIRST_PROJECT_START_HREF, FIRST_PROJECT_VIDEO_POSTER } from '@/libraries/config/app-links';
import { LearnMultimediaVideo } from '@/components/learn/LearnMultimediaVideo';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export const metadata = {
  description: 'Create a ThreeD Project from a template, make a change, save and reopen it.',
};
const actionClassName = 'h-auto min-h-12 w-full whitespace-normal rounded-xl px-5 py-3 text-base sm:w-auto [&_svg]:size-5';

export default function FirstProjectPage() {
  return <main className="threed-presentation mx-auto max-w-7xl space-y-6 px-6 py-10 text-base leading-relaxed">
    <Link href="/learn" className="inline-flex min-h-11 items-center underline underline-offset-4">Back to Learn ThreeD</Link>
    <Card className="threed-workspace-panel threed-presentation-surface threed-presentation-featured mx-auto max-w-5xl scroll-mt-24 gap-0 rounded-2xl shadow-sm"><CardContent className="space-y-5 p-6 sm:p-10"><h1 className="flex items-center gap-2 text-2xl font-semibold"><Rocket aria-hidden="true" className="size-4 text-emerald-600 dark:text-emerald-400" /><PageHeadingText>Your first Project</PageHeadingText></h1>
      <p>Start with a flat garden surface, place an object and a Character, then save and reopen your Project.</p>
      <Button asChild variant="success" size="lg" className={actionClassName}><Link href={FIRST_PROJECT_START_HREF}>Create Your First Project<ArrowRight aria-hidden="true" /></Link></Button>
      <figure id="walkthrough" className="scroll-mt-24 space-y-2">
        <LearnMultimediaVideo mediaId={43} poster={FIRST_PROJECT_VIDEO_POSTER} label="First Project video walkthrough" />
        <figcaption className="text-sm text-muted-foreground">A 46-second silent recording of the Project Tour. Follow the written steps below.</figcaption>
      </figure>
      <figure className="space-y-3">
        <a href="/learn/screenshots/create-project-template.png" target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" aria-label="View the full-size Create a Project from a Template screenshot (opens in a new tab)">
          <Image src="/learn/screenshots/create-project-template.png" alt="Actual App Create a Project from a Template dialog showing Blank Project, selected ThreeD Starter and Complete App, with Project Name, Description, Public Project, Cancel and Create & Open Project controls." width={2560} height={1392} sizes="(min-width: 1024px) 944px, 100vw" className="h-auto w-full" />
        </a>
        <figcaption className="text-sm text-muted-foreground">Create a Project from a Template — actual App screenshot supplied November 14, 2026. ThreeD Starter is selected; enter a Project Name to enable Create &amp; Open Project. Select the image to inspect the controls at full size.</figcaption>
      </figure>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Choose <strong>Create Your First Project</strong> and sign up or sign in if prompted. Keep <strong>ThreeD Starter</strong> selected, enter a <strong>Project Name</strong>, then choose <strong>Create &amp; Open Project</strong>.</li>
        <li>In <strong>Project Tour</strong>, choose <strong>Flat Soil</strong> or <strong>Flat Grass</strong>. The Tour is also available from <strong>Tools → Project Tour</strong>.</li>
        <li>Place a lightweight Model such as the watering can from <strong>Starter Objects</strong>, then place one Character. In <strong>Review Your Scene</strong>, choose <strong>Frame Scene</strong> and check that you can see both placements on the ground.</li>
        <li>Choose <strong>Save ThreeD Project</strong> from the Project menu or use the toolbar Save icon. Wait for <strong>ThreeD Project saved</strong> before leaving. If an error appears, read it and keep your draft open.</li>
        <li>Return to <Link className="underline" href="/dashboard">Dashboard</Link> and reopen your Project under <strong>My Projects</strong>. Check that the chosen ground, Model and Character are still visible.</li>
      </ol>
      <section aria-labelledby="wall-heading" className="space-y-3 border-t pt-5">
        <h2 id="wall-heading" className="text-xl font-semibold">Try Drawing a Wall</h2>
        <p>Choose <strong>Design</strong> to show the 2D Design Canvas. Choose <strong>Wall</strong>, click two points, then switch to <strong>Select</strong>. Select the Wall under <strong>Project Assets → Architecture</strong> and change its <strong>Height</strong> in the DetailsCard. Check the 3D Scene, then save and reopen the Project.</p>
      </section>
      <section id="deck-and-railing" aria-labelledby="deck-heading" className="scroll-mt-24 space-y-4 border-t pt-5">
        <h2 id="deck-heading" className="text-xl font-semibold">Draw a Deck and add a Railing</h2>
        <figure className="space-y-2">
          <Image src="/learn/screenshots/deck-design-workspace.webp" alt="Inglenook home in the 3D Scene above the Deck footprint, with the Decking Level active and Selected Deck properties open on the left." width={1500} height={910} sizes="(min-width: 1024px) 944px, 100vw" className="h-auto w-full rounded-xl border" />
          <figcaption className="text-sm text-muted-foreground">Project 20 in Design view, November 30, 2026. The selected Deck is flush with its Decking Level. This capture predates the Post height field.</figcaption>
        </figure>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Activate a visible, unlocked Level. Choose <strong>Deck / Decking</strong>, click at least three corners, then click the first corner to finish.</li>
          <li>Select the Deck. In <strong>Design Properties</strong>, set <strong>Top elevation above Level</strong> to place the walking surface. For a Deck flush with a raised Level, enter zero.</li>
          <li>Set <strong>Post height</strong> to the length below the decking. In an imperial Project, enter 36 for three-foot posts or zero to remove them. Moving the Deck preserves this length.</li>
          <li>Choose <strong>Railing</strong> and click its start and end points. Set the start base offset to the Deck top elevation when both objects share a Level. Leave <strong>End rise from start</strong> at zero for a level rail, or enter the elevation difference along a stair flight. Its supports stay vertical.</li>
          <li>Inspect the result in the 3D Scene, then use <strong>Save Project</strong>. Reopen the Project and select the Deck to check its saved post height.</li>
        </ol>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <figure className="space-y-2">
            <Image src="/learn/screenshots/deck-dimensions.webp" width={344} height={72} alt="Selected Deck properties with Post height set to 36 inches." />
            <figcaption className="text-sm text-muted-foreground">Deck posts extend down from the underside. <a className="underline" href="/learn/screenshots/deck-post-height-edit.webp">See the Post height change from 36 to 48 inches</a> in a local example.</figcaption>
          </figure>
          <figure className="space-y-2">
            <Image src="/learn/screenshots/rail-dimensions.webp" width={482} height={285} alt="Railing properties showing rail dimensions, start base offset, end rise and support spacing." />
            <figcaption className="text-sm text-muted-foreground">Use End rise from start to follow a stair flight. Rail height sets the height above that incline.</figcaption>
          </figure>
        </div>
      </section>
      <p className="text-sm text-muted-foreground"><Link href={APP_DEMO_HREF} className="underline">Explore Inglenook Home Design</Link> to see a finished Project in Design view.</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline" size="lg" className={actionClassName}><Link href="/learn#how-to"><BookOpen aria-hidden="true" />Choose a guide</Link></Button>
      </div>
      <p className="text-sm text-muted-foreground">
        <a className="underline underline-offset-4" href="https://github.com/marty-mcgee/threed-garden/discussions">Share First Project Feedback</a> in public GitHub Discussions. Leave out account details and private Project links.
      </p>
    </CardContent></Card>
  </main>;
}
