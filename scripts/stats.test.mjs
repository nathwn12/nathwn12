import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { allTimeDownloads, levelFor, recentDays, renderCard, publicMergedPRs, PACKAGES } from './stats.mjs'
import * as stats from './stats.mjs'

const daysEndingAt = (last, counts = {}) =>
  Array.from({ length: 40 }, (_, index) => {
    const date = new Date(Date.parse(`${last}T00:00:00Z`) - (39 - index) * 86400000)
      .toISOString()
      .slice(0, 10)
    return { date, contributionCount: counts[date] ?? 0 }
  })

const card = (activity, overrides = {}) =>
  renderCard({
    npmMonth: 10,
    npmAllTime: 20,
    through: '2026-10-30',
    contributions: 30,
    publicPRs: 713,
    activity,
    generated: new Date('2026-11-01T00:00:00Z'),
    ...overrides
  })

test('recentDays keeps the last 30 dates in order with their real counts', () => {
  const days = daysEndingAt('2026-11-16', { '2026-11-15': 5, '2026-10-20': 3 })
  const result = recentDays(days)
  assert.equal(result.length, 30)
  assert.equal(result[0].date, '2026-10-18')
  assert.equal(result.at(-1).date, '2026-11-16')
  assert.deepEqual(result.filter(({ value }) => value > 0), [
    { date: '2026-10-20', value: 3 },
    { date: '2026-11-15', value: 5 }
  ])
})

test('recentDays refuses a window the calendar does not fully cover', () => {
  const gap = daysEndingAt('2026-11-16').filter((day) => day.date !== '2026-11-01')
  assert.throws(() => recentDays(gap), /missing 2026-11-01/)
})

test('recentDays refuses an empty calendar', () => {
  assert.throws(() => recentDays([]), /contribution calendar is empty/)
  assert.throws(() => recentDays(undefined), /contribution calendar is empty/)
})

test('renderCard draws 30 cells in two rows of 15 without dropping counts', () => {
  const days = daysEndingAt('2026-11-16', { '2026-11-16': 359, '2026-10-18': 92 })
  const activity = recentDays(days)
  const svg = card(activity)

  const cells = [...svg.matchAll(/<rect x="([\d.]+)" y="(\d+)" width="15" height="15" fill="([^"]+)">/g)]
  assert.equal(cells.length, 30)
  assert.equal(cells[0][1], '32')
  assert.equal(cells[0][2], '120')
  assert.equal(cells[14][1], '330.2')
  assert.equal(cells[14][2], '120')
  assert.equal(cells[15][1], '32')
  assert.equal(cells[15][2], '144')

  assert.match(svg, /<title>2026-11-16: 359 contributions<\/title>/)
  assert.match(svg, /<title>2026-10-18: 92 contributions<\/title>/)
  assert.match(svg, />2 active days<\/text>/)
  assert.match(svg, /2 active days from 2026-10-18 through 2026-11-16/)
})

test('levelFor spreads active days across the full four-tone ramp', () => {
  const activity = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((value, index) => ({
    date: `2026-11-${String(index + 1).padStart(2, '0')}`,
    value
  }))
  const level = levelFor(activity)
  assert.equal(level(0), 0)
  const tones = new Set(activity.filter(({ value }) => value > 0).map(({ value }) => level(value)))
  assert.deepEqual([...tones].sort(), [1, 2, 3])
  assert.equal(levelFor([{ date: '2026-11-01', value: 0 }])(0), 0)
})

test('renderCard keeps the four headline numbers and the npm date', () => {
  const svg = card(recentDays(daysEndingAt('2026-11-16')))
  assert.match(svg, />10<\/text>/)
  assert.match(svg, />20<\/text>/)
  assert.match(svg, />30<\/text>/)
  assert.match(svg, />713<\/text>/)
  assert.match(svg, /through 2026-10-30/)
})

test('renderCard shows the four approved tiles with 13px labels and no commits', () => {
  const svg = card(recentDays(daysEndingAt('2026-11-16')))
  for (const label of [
    'npm downloads',
    '30 days · 13 packages',
    'all-time · 13 packages',
    'GitHub contributions',
    'last 12 months',
    'public PRs merged',
    'lifetime'
  ]) {
    assert.ok(svg.includes(`>${label}</text>`), `missing tile label: ${label}`)
  }
  assert.equal((svg.match(/font-size="13"/g) ?? []).length, 8)
  assert.doesNotMatch(svg, /commits/i)
  assert.match(svg, /713 public PRs merged lifetime/)
  assert.match(svg, /aria-label="10 npm package downloads in the last 30 days, 20 all-time npm downloads across 13 packages through 2026-10-30 \(latest npm-reported day; recent data may be incomplete\), 30 GitHub contributions in the last 12 months, 713 public PRs merged lifetime; 0 active days from 2026-10-18 through 2026-11-16"/)
})

test('publicMergedPRs paginates, excludes private repos and dedupes by node id', async () => {
  const pages = [
    {
      user: {
        pullRequests: {
          pageInfo: { hasNextPage: true, endCursor: 'cursor-1' },
          nodes: [
            { id: 'pr-1', repository: { isPrivate: false } },
            { id: 'pr-private', repository: { isPrivate: true } }
          ]
        }
      }
    },
    {
      user: {
        pullRequests: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: [
            { id: 'pr-1', repository: { isPrivate: false } },
            { id: 'pr-2', repository: { isPrivate: false } }
          ]
        }
      }
    }
  ]
  const calls = []
  const count = await publicMergedPRs(async (query, variables) => {
    calls.push({ query, variables })
    return pages[calls.length - 1]
  })
  assert.equal(count, 2)
  assert.deepEqual(calls.map((call) => call.variables), [{}, { after: 'cursor-1' }])
  assert.match(calls[0].query, /pullRequests\(states: MERGED, first: 100, after: \$after\)/)
})

test('publicMergedPRs fails closed on incomplete or repeated pagination', async () => {
  const badPages = [
    { user: {} },
    { user: { pullRequests: { pageInfo: { hasNextPage: true }, nodes: [{ id: 'x', repository: { isPrivate: false } }] } } },
    { user: { pullRequests: { pageInfo: { hasNextPage: true, endCursor: 'again' }, nodes: [] } } },
    { user: { pullRequests: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: 'x' }] } } }
  ]
  for (const response of badPages) {
    await assert.rejects(publicMergedPRs(async () => response), /GitHub/)
  }
  const repeated = [
    { user: { pullRequests: { pageInfo: { hasNextPage: true, endCursor: 'same' }, nodes: [{ id: 'x', repository: { isPrivate: false } }] } } },
    { user: { pullRequests: { pageInfo: { hasNextPage: true, endCursor: 'same' }, nodes: [{ id: 'y', repository: { isPrivate: false } }] } } }
  ]
  let index = 0
  await assert.rejects(publicMergedPRs(async () => repeated[index++]), /repeated a pagination cursor/)
})

test('renderCard labels npm totals with the tracked packages', () => {
  const svg = card(recentDays(daysEndingAt('2026-11-16')))
  assert.match(svg, new RegExp('30 days · ' + PACKAGES.length + ' packages'))
  assert.match(svg, new RegExp('all-time · ' + PACKAGES.length + ' packages'))
  assert.match(svg, new RegExp('across ' + PACKAGES.length + ' packages through 2026-10-30'))
})

test('renderCard rejects an activity list that is not 30 days', () => {
  assert.throws(() => card([{ date: '2026-11-16', value: 1 }]), /expected 30 activity days/)
})

const readme = () => readFile(new URL('../README.md', import.meta.url), 'utf8')

test('README counts the published npm packages including hand-mcp', async () => {
  const text = await readme()
  assert.match(text, /thirteen packages I maintain/)
  const links = [...text.matchAll(/npmjs\.com\/package\/([^)]+)/g)].map((match) => match[1])
  assert.equal(PACKAGES.length, 13, 'the renderer must track thirteen published packages')
  assert.equal(links.length, PACKAGES.length, 'the README must list every package the renderer tracks')
  assert.ok(links.includes('hand-mcp'), 'hand-mcp must appear in the package list')
})

test('README leads with Hand as a browser and Windows MCP server', async () => {
  const text = await readme()
  const section = text.slice(text.indexOf('## Selected projects'), text.indexOf('## Open source'))
  const first = section.split('\n').find((line) => line.startsWith('- '))

  assert.ok(first, 'the Selected projects section must list a project')
  assert.match(
    first,
    /^- \[Hand\]\(https:\/\/github\.com\/nathwn12\/hand\)\s/,
    'Hand must lead the list with its correct project link'
  )
  assert.match(first, /browser automation/i, 'Hand must describe browser automation')
  assert.match(first, /windows computer use/i, 'Hand must describe Windows computer use')
  assert.match(first, /MCP server/i, 'Hand must identify as an MCP server')
  assert.match(first, /CDP|DevTools Protocol/i, 'Hand must name its headless browser transport')
  assert.match(first, /UIA|UI Automation/i, 'Hand must name its native Windows UI transport')
})

test('README points to the live stats card instead of a static npm total', async () => {
  const text = await readme()
  assert.match(
    text,
    /https:\/\/raw\.githubusercontent\.com\/nathwn12\/nathwn12\/stats\/assets\/stats\.svg/,
    'the live stats card must stay embedded in the README'
  )
  const section = text.slice(text.indexOf('## Open source'))
  assert.match(
    section,
    /npm numbers[^.\n]*live stats card/i,
    'the Open source section must name the live stats card as the source of current npm numbers'
  )
  assert.doesNotMatch(
    text,
    /[\d,]+(?:\.\d+)?[kKmM]?\+?\s+npm\s+(?:installs|downloads)\b/i,
    'npm totals belong on the live card, not as a static figure in the README'
  )
})

const CREATED = '2025-11-30'
const LAST_DAY = '2026-11-30'
const DAY_MS = 86400000
const HISTORY_TOTALS = [2000, 15000, 3200, 2600, 2400, 2800, 2200, 3000, 3400, 2600, 2500, 2700, 2418]
const LAST_DAY_TOTALS = [180, 3465, 150, 120, 110, 130, 90, 140, 160, 120, 100, 110, 183]

const daysFrom = (start, end) => {
  const result = []
  for (let date = start; date <= end; date = new Date(Date.parse(date + 'T00:00:00Z') + DAY_MS).toISOString().slice(0, 10)) {
    result.push(date)
  }
  return result
}

function npmFixture({ backfilled = true } = {}) {
  const calls = []
  const responses = []
  const counts = new Map()
  const history = daysFrom(CREATED, '2026-11-29')
  PACKAGES.forEach((pkg, index) => {
    const base = Math.floor(HISTORY_TOTALS[index] / history.length)
    let remainder = HISTORY_TOTALS[index] - base * history.length
    for (const date of history) {
      const value = remainder > 0 ? base + 1 : base
      if (remainder > 0) remainder -= 1
      counts.set(pkg + '|' + date, value)
    }
    counts.set(pkg + '|' + LAST_DAY, backfilled ? LAST_DAY_TOTALS[index] : 0)
  })
  const getJson = async (url) => {
    calls.push(url)
    if (url === 'https://api.npmjs.org/downloads/point/last-day') {
      return { start: LAST_DAY, end: LAST_DAY, downloads: 5058 }
    }
    const metadata = /^https:\/\/registry\.npmjs\.org\/(.+)$/.exec(url)
    if (metadata) {
      const pkg = decodeURIComponent(metadata[1])
      return { name: pkg, time: { created: CREATED + 'T00:00:00.000Z' }, maintainers: [{ name: 'nathwn12' }] }
    }
    const range = /^https:\/\/api\.npmjs\.org\/downloads\/point\/(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})\/(.+)$/.exec(url)
    if (!range) throw new Error('unexpected npm URL: ' + url)
    const [, start, end, encoded] = range
    const pkg = decodeURIComponent(encoded)
    const downloads = daysFrom(start, end).reduce((sum, date) => sum + (counts.get(pkg + '|' + date) ?? 0), 0)
    const body = { package: pkg, start, end, downloads }
    responses.push(body)
    return body
  }
  return { getJson, calls, responses }
}

test('allTimeDownloads reproduces the npm-reported lifetime totals on both sides of the boundary', async () => {
  const before = npmFixture()
  let throughNov29 = 0
  for (const pkg of PACKAGES) throughNov29 += await allTimeDownloads(pkg, '2026-11-29', before.getJson)
  assert.equal(throughNov29, 46818)
  const after = npmFixture()
  let throughNov30 = 0
  for (const pkg of PACKAGES) throughNov30 += await allTimeDownloads(pkg, LAST_DAY, after.getJson)
  assert.equal(throughNov30, 51876)
  assert.equal(throughNov30 - throughNov29, 5058)
})

test('allTimeDownloads uses inclusive bounded windows that neither drop nor double count a day', async () => {
  const { getJson, calls, responses } = npmFixture()
  const total = await allTimeDownloads(PACKAGES[0], LAST_DAY, getJson)
  assert.equal(total, 2180)
  assert.deepEqual(
    calls.filter((url) => url.includes('/downloads/point/')).map((url) => url.match(/\/point\/([^/]+)\//)[1]),
    [CREATED + ':2026-11-29', '2026-11-30:2026-11-30']
  )
  assert.deepEqual(responses.map((body) => body.downloads), [2000, 180])
  const days = responses.flatMap(({ start, end }) => daysFrom(start, end))
  assert.equal(days.length, 366)
  assert.equal(new Set(days).size, 366)
  assert.equal(days[0], CREATED)
  assert.equal(days.at(-1), LAST_DAY)
})

test('allTimeDownloads treats a zero newest bucket as provisional and re-aggregates from creation after backfill', async () => {
  const provisional = npmFixture({ backfilled: false })
  let before = 0
  for (const pkg of PACKAGES) before += await allTimeDownloads(pkg, LAST_DAY, provisional.getJson)
  assert.equal(before, 46818)
  assert.ok(provisional.responses.some((body) => body.start === LAST_DAY && body.downloads === 0))

  const backfilled = npmFixture()
  let after = 0
  for (const pkg of PACKAGES) after += await allTimeDownloads(pkg, LAST_DAY, backfilled.getJson)
  assert.equal(after, 51876)
  const firstRange = backfilled.calls.find((url) => url.includes('/downloads/point/'))
  assert.match(firstRange, new RegExp('/point/' + CREATED + ':2026-11-29/'))
  assert.ok(backfilled.calls.some((url) => url.includes('/point/2026-11-30:2026-11-30/')))
})

test('npmThroughDate resolves the cutoff from the global npm last-day endpoint', async () => {
  const { getJson, calls } = npmFixture()
  assert.equal(await stats.npmThroughDate(getJson), LAST_DAY)
  assert.deepEqual(calls, ['https://api.npmjs.org/downloads/point/last-day'])
})

test('npmThroughDate rejects malformed or unavailable last-day responses', async () => {
  const malformed = [
    null,
    [],
    {},
    { start: '2026-11-29', end: LAST_DAY, downloads: 5058 },
    { start: LAST_DAY, end: '2026-12-01', downloads: 5058 },
    { start: '2026-02-30', end: '2026-02-30', downloads: 5058 },
    { start: LAST_DAY, end: LAST_DAY, downloads: -1 },
    { start: LAST_DAY, end: LAST_DAY, downloads: 1.5 },
    { start: '9999-12-31', end: '9999-12-31', downloads: 1 }
  ]
  for (const body of malformed) {
    await assert.rejects(stats.npmThroughDate(async () => body), /npm last-day/)
  }
  await assert.rejects(stats.npmThroughDate(async () => { throw new Error('npm offline') }), /npm offline/)
})

test('renderCard states the latest npm-reported day and provisional data in accessible text', () => {
  const svg = card(recentDays(daysEndingAt('2026-11-16')), { through: LAST_DAY })
  assert.match(svg, /through 2026-11-30/)
  const aria = svg.match(/aria-label="([^"]+)"/)[1]
  const title = svg.match(/<svg[^>]*>\s*<title>([^<]+)<\/title>/)[1]
  assert.equal(title, aria)
  assert.match(aria, /through 2026-11-30 \(latest npm-reported day; recent data may be incomplete\)/)
  assert.equal((svg.match(/<title>/g) ?? []).length, 31)
})
