import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, BookOpen, Rocket } from 'lucide-react';
import { APP_DEMO_HREF } from '@/libraries/config/app-links';
import { LearnGuideIllustration } from '@/components/learn/LearnGuideIllustration';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export const metadata = {
  title: 'Your first Project',
  description: 'Create a ThreeD Project from a template, make a change, save and reopen it.',
};
const actionClassName = 'h-auto min-h-12 w-full whitespace-normal rounded-xl px-5 py-3 text-base sm:w-auto [&_svg]:size-5';

export default function FirstProjectPage() {
  return <main className="threed-presentation mx-auto max-w-7xl space-y-6 px-6 py-10 text-base leading-relaxed">
    <Link href="/learn" className="inline-flex min-h-11 items-center underline underline-offset-4">Back to Learn ThreeD</Link>
    <Card className="threed-workspace-panel threed-presentation-surface threed-presentation-featured mx-auto max-w-5xl scroll-mt-24 gap-0 rounded-2xl shadow-sm"><CardContent className="space-y-5 p-6 sm:p-10"><h1 className="flex items-center gap-2 text-2xl font-semibold"><Rocket aria-hidden="true" className="size-4 text-emerald-600 dark:text-emerald-400" />Your first Project</h1>
      <LearnGuideIllustration topic="first-project" />
      <p>Public Projects are for exploring. To make and save changes, <Link className="underline" href="/auth/sign-in">sign in</Link> or <Link className="underline" href="/auth/sign-up">create an account</Link>, then create your own Project. New accounts can manage their own content.</p>
      <figure className="space-y-3">
        <a href="/learn/screenshots/create-project-template.png" target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" aria-label="View the full-size Create a Project from a Template screenshot (opens in a new tab)">
          <Image src="/learn/screenshots/create-project-template.png" alt="Actual App Create a Project from a Template dialog showing Blank Project, selected ThreeD Starter and Complete App, with Project Name, Description, Public Project, Cancel and Create & Open Project controls." width={2560} height={1392} sizes="(min-width: 1024px) 944px, 100vw" className="h-auto w-full" />
        </a>
        <figcaption className="text-sm text-muted-foreground">Create a Project from a Template — actual App screenshot supplied November 14, 2026. ThreeD Starter is selected; enter a Project Name to enable Create &amp; Open Project. Select the image to inspect the controls at full size.</figcaption>
      </figure>
      <ol className="list-decimal space-y-2 pl-5">
        <li>On <Link className="underline" href="/dashboard">Dashboard</Link>, choose <strong>Create Project</strong>. In the Project workspace, you can also use <strong>Select Project → Create New Project</strong> or choose <strong>New Project</strong> from the menu of a Project you own. Select <strong>ThreeD Starter</strong>, enter a <strong>Project Name</strong>, then choose <strong>Create &amp; Open Project</strong>.</li>
        <li>Open <strong>Tools → Project Tour</strong> for setup guidance. Choose <strong>Design</strong> to show the 2D Design Canvas below the 3D Scene.</li>
        <li>Choose <strong>Wall</strong> in the 2D toolbar and click two points. Switch to <strong>Select</strong>, right-click the Wall, and choose <strong>Open DetailsCard</strong>. You can also select the Wall under <strong>Project Assets → Architecture</strong>. Change <strong>Height</strong> in the card and check the result in the 3D Scene.</li>
        <li>Choose <strong>Save ThreeD Project</strong> from the Project menu or use the toolbar Save icon. Wait for <strong>ThreeD Project saved</strong> before leaving. If an error appears, read it and keep your draft open.</li>
        <li>Return to <Link className="underline" href="/dashboard">Dashboard</Link> and reopen your Project. Choose <strong>Design</strong>, select the Wall under <strong>Project Assets → Architecture</strong>, and check its saved height in DetailsCard.</li>
      </ol>
      <p className="text-sm text-muted-foreground">No account yet? <Link href={APP_DEMO_HREF} className="underline">Explore the Garden Project</Link> for orbit and zoom, or browse public Projects from Dashboard. Public access does not grant permission to save changes.</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="success" size="lg" className={actionClassName}><Link href="/dashboard/scene"><Rocket aria-hidden="true" />Open Project workspace<ArrowRight aria-hidden="true" /></Link></Button>
        <Button asChild variant="outline" size="lg" className={actionClassName}><Link href="/learn#how-to"><BookOpen aria-hidden="true" />Choose a guide</Link></Button>
      </div>
    </CardContent></Card>
  </main>;
}
