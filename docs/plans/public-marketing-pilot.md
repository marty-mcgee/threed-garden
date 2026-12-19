# ThreeD Garden First Project pilot

Invite ten people who have a garden or outdoor space they would like to plan. Give each person the same task and let them choose how to approach it.

> Starting on the ThreeD Garden homepage, create a Project, make one change, save it, and reopen it to check that your change is still there.

Let the participant choose whether to watch the video. Record assistance if you explain a control or take over a step. Ask where they expected to find the next action, what slowed them down, and whether they understood that their changes had saved.

## Session scorecard

Use a temporary local copy of this table. Record an anonymous session number and browser class. Use one row per participant.

| Session | Browser and device class | Watched video | Verified signup | Created Project | Made a change | Saved and reopened | Minutes to reopen | Help needed or first blocked step | Graphics failure or browser crash |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | | | | | | | | | |

Skip the signup column for participants using an existing account. Keep their denominator separate when reporting verified signup. Leave out names, emails, account identifiers, Project titles, addresses, credentials and private Project URLs. Share aggregate results and recurring issues. Once the new walkthrough page is deployed, participants can use its public feedback link. [First Project](https://threedgarden.com/learn/first-project)

## Browser checks

- On an integrated-GPU Windows device, check current Edge and Firefox with a cold load of ThreeD Starter. Record time to a usable Scene, then confirm placement, Save and reopen. If the app reports a recoverable renderer failure, check that the walkthrough still opens independently. Use a separate browser session for larger public demos.
- At phone and desktop widths, check that Home, the walkthrough, and the public Project previews are usable without opening a Scene. Confirm the video starts on request and the written steps make sense on their own.
- Aim for at least eight of ten participants to save and reopen unassisted, with zero browser crashes observed. Diagnose repeated failed steps before widening the pilot.

## Public discovery

The curated sitemap lists Home, Learn, and the First Project walkthrough. The pages use captures from the App for their sharing previews. After deployment and before wider outreach, fetch the sitemap and test each preview as a guest. Verify that all three URLs open and their preview images load. [Public discovery configuration](../../src/libraries/config/public-discovery.ts)

Run `npx playwright test --project=public-marketing` against the running localhost App. Set `THREED_PUBLIC_MARKETING_PRODUCTION=1` to run the same read-only checks on threedgarden.com. This verifies sitemap discovery, share image delivery, and the homepage path from public Project previews to real walkthrough playback at 390px and 1440px. Signup and billing checks use their own workflows.

## Isolated Checkout setup

Use a separate ThreeD App checkout and an empty PostgreSQL database or Neon development branch. Run the Drizzle bootstrap against that database and point the rehearsal App at it. The default localhost checkout shares its Settings database with Production. [Fresh developer database](../developers/LOCAL_DEVELOPMENT.md#fresh-developer-database)

1. Set the rehearsal App sign-in origin and Stripe return origin to the same URL. Configure its Stripe Test key, account ID and webhook secret from one Stripe sandbox. For a hosted preview, register its own webhook destination. For loopback, use the Stripe CLI listener in the matching sandbox and forward the three Checkout events to the rehearsal App on `/api/billing/webhook`. Use the listener signing secret for that App. [ThreeD checkout settings](account-billing-schema.md#user-checkout) [Stripe webhook forwarding](https://docs.stripe.com/webhooks#forward-events-to-a-local-endpoint)
2. Complete email verification for a rehearsal administrator and follow the documented first Super Admin bootstrap against the isolated database. Create or import one active monthly sandbox Price and publish it on the Plans page under Admin Billing. Use a separate regular User with no existing sandbox subscription for the Checkout rehearsal. [First Super Admin bootstrap](../developers/SUPER_ADMIN_BOOTSTRAP.md)
3. Before starting the browser check, open the rehearsal Plans page and verify it shows the Test-mode notice and the published monthly rate.

## Paid acquisition

1. Verify the approved Live catalog as a guest and a signed-in User. Compare any savings badge against the monthly and yearly totals.
2. Rehearse payment on a ThreeD deployment with a database separate from Production and a Stripe sandbox catalog. Before starting Checkout, confirm that Plans shows **Test mode · No real charges** and offers an approved sandbox price. The Billing Settings switch applies to every deployment sharing its database. [Stripe testing](https://docs.stripe.com/testing)
   - To run the browser checks, set `THREED_CHECKOUT_REHEARSAL_ORIGIN` to the isolated App origin and `THREED_CHECKOUT_REHEARSAL_PLAN` to the exact name of an approved monthly sandbox plan. Run `node --import tsx tests/playwright/rehearse-checkout.ts` from the checkout. Use the browser to sign in with a test User and complete the sandbox payment. The check opens one Test Checkout Session and prints only the outcome.
   - Complete Checkout as a signed-in test User. Verify the return shows paid, the purchased tier shows **Current Plan**, and Plans confirms **Payment receipt saved.** The browser check waits up to one minute for the receipt.
   - In the matching Stripe sandbox, confirm delivery of the completion event to the rehearsal deployment. The paid status comes from the Stripe Session. The saved receipt confirmation comes from the owner’s ThreeD Billing record after the signed webhook is processed.
3. On Production, verify a signed-in eligible account can reach Stripe Checkout and review the approved price. For payment, receipt and subscription verification in Live mode, observe the first genuine subscription and its webhook delivery. Use the sandbox for simulated payments. Wait for Live verification before sending paid traffic to Plans.
