import { PlanEstimator } from './PlanEstimator';
import { annualPrice, plans } from './plans';

export const metadata = { title: 'Pricing guide | ThreeD Garden' };

export default function PricingGuide() {
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-8">
      <header className="max-w-3xl space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">ThreeD Garden pricing guide</h1>
        <p className="text-muted-foreground">Proposed pricing in USD for one personal account. Plans are under review. Billing and usage limits would start only after a separate launch.</p>
      </header>
      <section aria-label="Proposed account plans" className="grid gap-3 md:grid-cols-3">
        {plans.map(plan => (
          <article key={plan.name} className="flex flex-col gap-3 rounded-lg border bg-card p-5">
            <h2 className="text-xl font-semibold">{plan.name}</h2>
            <p className="text-sm text-muted-foreground">{plan.purpose}</p>
            <p className="mt-auto"><strong className="text-3xl tabular-nums">${plan.monthly}</strong> / month</p>
            <p className="text-sm">{plan.monthly ? `$${annualPrice(plan)} billed annually · save $${plan.monthly * 12 - annualPrice(plan)} per year` : 'Free year-round'}</p>
            <ul className="space-y-1 border-t pt-3 text-sm">
              <li><strong>{plan.projects}</strong> owned Projects</li>
              <li><strong>{plan.storageGB < 1 ? `${plan.storageGB * 1000} MB` : `${plan.storageGB} GB`}</strong> uploaded files</li>
            </ul>
          </article>
        ))}
      </section>
      <PlanEstimator />
      <section aria-labelledby="usage" className="space-y-3">
        <h2 id="usage" className="text-xl font-semibold">What counts toward a plan?</h2>
        <dl className="divide-y rounded-lg border bg-card px-5 text-sm">
          <div className="py-3"><dt className="font-semibold">Owned Projects</dt><dd>Each Project you own counts once, including private, public and inactive Projects. Duplicating a Project adds one. Opening someone else’s public Project uses none of your allowance.</dd></div>
          <div className="py-3"><dt className="font-semibold">Uploaded files</dt><dd>Storage covers the files your account uploads, including Models, Textures, images, audio and video. Reusing one stored file in several Projects counts its bytes once. A separate uploaded copy counts again. One GB is 1,000 MB.</dd></div>
          <div className="py-3"><dt className="font-semibold">Saved work and playback</dt><dd>All three proposed plans include Designs, Scenarios, Simulations, saved Results and Learn Guides wherever your account already has access. There is no proposed per-run or per-record charge. A six-Character Scenario can run repeatedly in one Project.</dd></div>
          <div className="py-3"><dt className="font-semibold">Users and permissions</dt><dd>Prices cover one account. Existing ownership, privacy and Admin permissions apply across all plans. Team seats and shared billing would require a separate offering.</dd></div>
        </dl>
      </section>
      <section aria-labelledby="examples" className="space-y-3 text-sm">
        <h2 id="examples" className="text-xl font-semibold">Worked examples</h2>
        <p><strong>One soccer field, 300 MB.</strong> Explorer covers the Project, its six Run + Kick Simulations and their saved Results for $0.</p>
        <p><strong>Two Projects, 3 GB of Models.</strong> The files exceed Explorer’s 500 MB allowance. Creator covers both Projects for $12 monthly or $120 annually.</p>
        <p><strong>Thirty home designs in thirty Projects, 8 GB.</strong> The Project count puts this portfolio in Studio at $29 monthly or $290 annually.</p>
      </section>
      <section aria-labelledby="terms" className="space-y-3 text-sm">
        <h2 id="terms" className="text-xl font-semibold">Proposed billing and limit policy</h2>
        <p><strong>Billing cycle.</strong> Monthly prices cover one month. Annual prices are paid upfront and equal ten monthly payments. The figures are before any applicable tax.</p>
        <p><strong>Reaching a limit.</strong> Creating another Project or uploading a file that exceeds its allowance would pause that action. Existing work would stay accessible. Free space or move to a larger plan to continue. The proposal has no automatic overage fees.</p>
        <p><strong>Changing plans.</strong> A voluntary upgrade would show the prorated charge for approval. Downgrades and cancellations would take effect at the end of the paid term. A cancelled account would return to Explorer and keep access to existing work, with new Projects or uploads subject to its allowances.</p>
      </section>
    </main>
  );
}
