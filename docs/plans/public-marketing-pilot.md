# ThreeD Garden First Project pilot

Invite ten people who have a garden or outdoor space they would like to plan. Give each person the same task and let them choose how to approach it.

> Starting on the ThreeD Garden homepage, create a Project, make one change, save it, and reopen it to check that your change is still there.

Let the participant choose whether to watch the video. Record assistance if you explain a control or take over a step. Ask where they expected to find the next action, what slowed them down, and whether they understood that their changes had saved.

## December 20 verification

- Production v0.44.7 passed all six public discovery and walkthrough checks in Edge. The sitemap lists the three launch pages, the share images load, and the walkthrough plays at 390px and 1440px. [Production deployment](../releases/v0.44.7.md#production-status)
- On Windows with Intel hardware rendering, the lightweight Starter fixture on TEST port 7777 reached its first Scene in 4.04 seconds in Edge (WebGPU) and 3.46 seconds in Firefox (WebGL 2). Both browsers placed the fixture Model, saved, and restored it after reopening through mocked persistence. Real saved placement on TEST and the ten participant outcomes are still pending.
- TEST port 7777 has a separate database configuration. Admin published the existing ThreeD Plus sandbox price at $20 per month, and Plans showed it with the Test mode banner. The TEST webhook returned HTTP 400 to an unsigned request. The local forwarding rehearsal was set aside. Signed delivery, Checkout return, and receipt persistence are pending on the dedicated Stripe setup below. Production Plans displayed the Test-mode catalog with Plus, Pro and Ultra. Its yearly rates were 25% below twelve monthly payments. The current Live catalog, signed-in Live Checkout review, and first genuine payment and receipt remain pending.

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

Use a dedicated Stripe account for ThreeD TEST, with a sandbox, catalog, API key, and webhook destination owned by that account. The published price from the earlier port 7777 exercise belongs to that earlier Stripe setup. Publish a price from the dedicated TEST catalog before rehearsing Checkout. [Separate Stripe accounts](https://docs.stripe.com/get-started/account/multiple-accounts) [Stripe sandboxes](https://docs.stripe.com/sandboxes)

1. Use a hosted TEST deployment with its own HTTPS origin for the full Checkout rehearsal. Set the sign-in origin and `STRIPE_CHECKOUT_RETURN_ORIGIN` to that origin. Set `STRIPE_TEST_SECRET_KEY`, `STRIPE_TEST_ACCOUNT_ID`, and `STRIPE_TEST_WEBHOOK_SECRET` in TEST only. Register `/api/billing/webhook` on the TEST origin from the dedicated sandbox for the three Checkout events. Keep localhost:7777 for local UI work. Configure the TEST database’s Billing Settings to Test mode. [ThreeD checkout settings](account-billing-schema.md#user-checkout) [Stripe webhook destinations](https://docs.stripe.com/webhooks#set-up-your-endpoint)
2. Complete email verification for a rehearsal administrator and follow the documented first Super Admin bootstrap against the isolated database. Create or import one active monthly sandbox Price and publish it on the Plans page under Admin Billing. Use a separate regular User with no existing sandbox subscription for the Checkout rehearsal. [First Super Admin bootstrap](../developers/SUPER_ADMIN_BOOTSTRAP.md)
3. Before starting the browser check, open the rehearsal Plans page and verify it shows the Test-mode notice and the published monthly rate.

## Paid acquisition

1. Verify the approved Live catalog as a guest and a signed-in User. Compare any savings badge against the monthly and yearly totals.
2. Rehearse payment on the hosted TEST deployment with the separate database and dedicated Stripe sandbox catalog. Before starting Checkout, confirm that Plans shows **Test mode · No real charges** and offers an approved sandbox price. The Billing Settings switch applies to every deployment sharing its database. [Stripe testing](https://docs.stripe.com/testing)
   - To run the browser checks, set `THREED_CHECKOUT_REHEARSAL_ORIGIN` to the isolated App origin and `THREED_CHECKOUT_REHEARSAL_PLAN` to the exact name of an approved monthly sandbox plan. Run `node --import tsx tests/playwright/rehearse-checkout.ts` from the checkout. Use the browser to sign in with a test User and complete the sandbox payment. The check opens one Test Checkout Session and prints only the outcome.
   - Complete Checkout as a signed-in test User. Verify the return shows paid, the purchased tier shows **Current Plan**, and Plans confirms **Payment receipt saved.** The browser check waits up to one minute for the receipt.
   - In the matching Stripe sandbox, confirm delivery of the completion event to the rehearsal deployment. The paid status comes from the Stripe Session. The saved receipt confirmation comes from the owner’s ThreeD Billing record after the signed webhook is processed.
3. On Production, verify a signed-in eligible account can reach Stripe Checkout and review the approved price. For payment, receipt and subscription verification in Live mode, observe the first genuine subscription and its webhook delivery. Use the sandbox for simulated payments. Wait for Live verification before sending paid traffic to Plans.
