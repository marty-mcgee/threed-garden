// Offline browser regression. The uncompiled component missed an eager React
// Compiler dependency read when the question index advanced past the last step.
const { readFileSync } = require('node:fs')
const { build } = require('esbuild')
const { transformSync } = require('next/dist/compiled/babel/core')
const { chromium, expect } = require('@playwright/test')

async function run() {
  const file = 'src/app/dashboard/building-standards/PlanDiscussion.tsx'
  const { code } = transformSync(readFileSync(file, 'utf8'), {
    filename: file,
    configFile: false,
    babelrc: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins: ['babel-plugin-react-compiler'],
  })
  expect(code).toContain('compiler-runtime')
  const bundle = await build({
    stdin: {
      contents: `
        import { createRoot } from 'react-dom/client'
        import { Dialog, DialogContent } from '@/components/ui/dialog'
        import { PlanDiscussion } from './PlanDiscussion'
        import { DesignInspection } from '../projects/[projectId]/research/DesignInspection'
        const root = createRoot(document.querySelector('main'))
        window.inspectFixture = () => root.render(<DesignInspection projectId={7} />)
        root.render(
          <Dialog open><DialogContent>
            <PlanDiscussion sources={[]} blocked={{ current: false }} />
          </DialogContent></Dialog>
        )
      `,
      loader: 'tsx',
      resolveDir: require('node:path').resolve('src/app/dashboard/building-standards'),
    },
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [{
      name: 'offline-advisor',
      setup(builder) {
        builder.onLoad({ filter: /PlanDiscussion\.tsx$/ }, () => ({
          contents: code,
          loader: 'tsx',
        }))
        builder.onResolve({ filter: /\/actions$/ }, () => ({
          path: 'actions',
          namespace: 'fixture',
        }))
        builder.onResolve({ filter: /^\.\/inspect$/ }, () => ({
          path: 'inspect',
          namespace: 'fixture',
        }))
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents: `
            export function loadResearch(){throw Error("Unexpected read")}
            export const saveProgress = loadResearch
            export async function inspect(id, kind) {
              if (id !== 7) throw Error('Project mismatch')
              return { status: 'ready', links: [], items: ['a', 'b'].map(id => ({
                id: kind + id, dimensions: [], custom: true, count: null, fingerprint: 'fixture',
              })) }
            }
            export async function updateObjectLink(input) {
              if (input.projectId !== 7 || input.sessionId !== 21 || input.promptKey !== 'jurisdiction:Oregon') throw Error('Wrong scope')
              return input.removeId ? [] : [{ ...input, id: 99, promptVersion: 1, evidenceRevision: null }]
            }
            export async function loadSceneResearch(id) {
              if (id !== 7) throw Error('Project mismatch')
              window.researchReads = (window.researchReads || 0) + 1
              return { sources: [], sessions: [{
                id: 21, title: 'Site study', answers: { state: 'Oregon' }, reviewed: [], savedQuestions: ['jurisdiction:Oregon@1'],
              }] }
            }
          `,
        }))
      },
    }],
  })
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => route.abort())
    await page.setContent('<main></main>')
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    const click = name => page.getByRole('button', { name, exact: true }).click({ timeout: 5000 })
    for (let i = 0; i < 5; i++) await click('Skip')
    await click('Back')
    await page.getByLabel('Permit month').fill('2027-06')
    await click('See Summary')
    await click('Guide My Research')
    await click('Back')
    await expect(page.getByText('Questions for your reviewing office')).toBeVisible()
    await page.evaluate(() => window.inspectFixture())
    for (const [kind, prompt] of [
      ['door', 'clear width remains'],
      ['window', 'finished floor'],
      ['stairs', 'headroom lowest'],
    ]) {
      await page.getByLabel('Object type').selectOption(kind)
      const reads = await page.evaluate(() => window.researchReads || 0)
      await click('Inspect Saved Design')
      expect(await page.evaluate(() => window.researchReads || 0)).toBe(reads)
      await click('Review With My Research')
      await expect(page.locator('li').filter({ hasText: prompt })).toBeVisible()
      await page.getByLabel('Compare with a linked session').selectOption('21')
      await expect(page.locator('dd').filter({ hasText: 'Oregon' })).toBeVisible()
      await page.getByLabel('Question to link').selectOption('jurisdiction:Oregon')
      await click('Link Question')
      await expect(page.getByText('Question linked.')).toBeVisible()
      await page.getByLabel('Show only objects with linked questions').check()
      await expect(page.getByLabel('Saved object').locator('option')).toHaveCount(1)
      await click('Unlink Question')
      await expect(page.getByText('Link removed.')).toBeVisible()
      await page.getByLabel('Saved object').selectOption(kind + 'b')
      await expect(page.getByLabel('Compare with a linked session')).toHaveCount(0)
    }
    expect(errors).toEqual([])
    console.log('PASS compiled Advisor summary, research navigation and temporary object comparison')
  } finally {
    await browser.close()
  }
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
