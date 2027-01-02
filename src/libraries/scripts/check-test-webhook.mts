// Operator-only local check. The synthetic event has no Checkout or invoice handler.
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import Stripe from 'stripe'

async function check() {
  const secret = parseEnv(readFileSync('.env.local', 'utf8')).STRIPE_TEST_WEBHOOK_SECRET
  if (!secret?.startsWith('whsec_')) throw new Error()
  const payload = JSON.stringify({
    id: 'evt_threed_local_probe',
    object: 'event',
    type: 'threed.local_probe',
    livemode: false,
    data: { object: {} },
  })
  const sign = (age: number) => Stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
    timestamp: Math.floor(Date.now() / 1000) - age,
  })
  const header = sign(0)
  let passed = true
  for (const [label, signature, body, expected] of [
    ['unsigned', '', payload, 400],
    ['valid', header, payload, 200],
    ['altered', header, payload + ' ', 400],
    ['expired', sign(600), payload, 400],
  ] as const) {
    const headers = new Headers({ 'content-type': 'application/json' })
    if (signature) headers.set('stripe-signature', signature)
    const response = await fetch('http://localhost:4444/api/billing/webhook', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers,
      body,
    })
    console.log(label, response.status)
    if (response.status !== expected) passed = false
  }
  if (!passed) throw new Error()
  console.log('PASS: local Test signatures only. Stripe forwarding is unverified.')
}

check().catch(() => {
  console.error('Check localhost:4444 and the Test signing configuration. Do not print secrets.')
  process.exitCode = 1
})
