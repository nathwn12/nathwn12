#!/usr/bin/env node
// Standard library and fetch only — no dependencies, no build step.

import { execFile } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const USER = 'nathwn12'
export const PACKAGES = [
  'gladius-mcp',
  'hand-mcp',
  'puppet-mcp',
  '@nathwn12/janua',
  '@nathwn12/oc-bifrost',
  'oc-flight-deck',
  'oc-harness-setup',
  'oc-plugin-view',
  'oc-talk',
  'rea-shim',
  'oc-phone-link',
  'oc-discord-rpc',
  'oc-title'
]
const NPM_RANGES = { week: 'last-week', month: 'last-month' }
const DAY_MS = 86400000
const isoDate = (date) => date.toISOString().slice(0, 10)
const addDays = (date, days) => isoDate(new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS))
const validIsoDay = (value) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  isoDate(new Date(Date.parse(`${value}T00:00:00Z`))) === value
const ACTIVITY_DAYS = 30

const GROUND = '#0E0A0B'
const BONE = '#F3E3E0'
const ACCENT = '#F9726E'
const LINE = '#46343B'
const LINE2 = '#693A43'
const MAUVE = '#B99FA3'
const MONO = "ui-monospace, 'Cascadia Mono', Consolas, monospace"
const ACTIVITY_LEVELS = ['#1c3039', '#23606b', '#3293a2', ACCENT]
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"

const W = 1030
const H = 240
const PAD = 32
const RULE_Y = 62
const CHART_X = PAD
const CHART_W = 320
const ACTIVITY_COLUMNS = 15
const CELL = 15
const CELL_STEP_X = 21.3
const CELL_STEP_Y = 24
const GRID_Y = 120
const RIGHT_X = 396
const COLUMN_W = 150
const COLUMN_GAP = 12
const LABEL_Y = 128
const NUMBER_Y = 172
const NUMBER_SIZE = 44

const ACTIVITY_QUERY = `query {
  user(login: "${USER}") {
    contributionsCollection {
      totalPullRequestContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { contributionCount date } }
      }
    }
  }
}`


const MERGED_PRS_QUERY = `query ($after: String) {
  user(login: "${USER}") {
    pullRequests(states: MERGED, first: 100, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        repository { isPrivate }
      }
    }
  }
}`

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function fetchJson(url, init) {
  const delays = [2000, 5000, 10000, 20000, 30000]
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, init)
    if (response.ok) return response.json()
    const body = (await response.text()).slice(0, 300)
    const retryable = response.status === 429 || response.status >= 500
    if (!retryable || attempt === delays.length) {
      throw new Error(`HTTP ${response.status} ${response.statusText} for ${url} — ${body}`)
    }
    const header = Number(response.headers.get('retry-after'))
    const wait = Number.isFinite(header) && header > 0 && header <= 60 ? header * 1000 : delays[attempt]
    await sleep(wait)
  }
}

let npmQueue = Promise.resolve()
function npmFetch(url) {
  const request = npmQueue.then(async () => {
    const json = await fetchJson(url)
    await sleep(150)
    return json
  })
  npmQueue = request.catch(() => {})
  return request
}

export async function npmThroughDate(getJson = npmFetch) {
  const body = await getJson('https://api.npmjs.org/downloads/point/last-day')
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !validIsoDay(body.start) || body.start !== body.end ||
      !Number.isSafeInteger(body.downloads) || body.downloads < 0) {
    throw new Error('npm last-day response is invalid')
  }
  if (body.start > isoDate(new Date())) {
    throw new Error(`npm last-day date ${body.start} is in the future`)
  }
  return body.start
}

export async function allTimeDownloads(pkg, through, getJson = npmFetch) {
  const id = encodeURIComponent(pkg)
  const metadata = await getJson(`https://registry.npmjs.org/${id}`)
  if (metadata.name !== pkg || !metadata.time?.created || !metadata.maintainers?.some((m) => m.name === USER)) {
    throw new Error(`npm registry metadata is incomplete for ${pkg}`)
  }
  let start = metadata.time.created.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(Date.parse(`${start}T00:00:00Z`))) {
    throw new Error(`invalid registration date for ${pkg}`)
  }
  if (start > through) return 0 // package did not exist in the through window
  let total = 0
  while (start <= through) {
    const limit = addDays(start, 364)
    const end = limit < through ? limit : through
    const body = await getJson(`https://api.npmjs.org/downloads/point/${start}:${end}/${id}`)
    if (body.package !== pkg || body.start !== start || body.end !== end ||
        !Number.isSafeInteger(body.downloads) || body.downloads < 0) {
      throw new Error(`npm returned an incomplete download range for ${pkg}: ${start}:${end}`)
    }
    total += body.downloads
    if (!Number.isSafeInteger(total)) throw new Error(`npm total exceeds safe integer range for ${pkg}`)
    start = addDays(end, 1)
  }
  return total
}

async function npmDownloads(pkg, through) {
  const id = encodeURIComponent(pkg) // scoped names keep their "/" escaped
  const counts = {}
  for (const [label, range] of Object.entries(NPM_RANGES)) {
    const body = await npmFetch(`https://api.npmjs.org/downloads/point/${range}/${id}`)
    if (typeof body.downloads !== 'number' || Number.isNaN(body.downloads)) {
      throw new Error(`npm returned no download count for ${pkg} (${label}): ${JSON.stringify(body)}`)
    }
    counts[label] = body.downloads
  }
  return { package: pkg, week: counts.week, month: counts.month, allTime: await allTimeDownloads(pkg, through) }
}

function ghGraphQL(query, variables = {}) {
  return new Promise((resolve, reject) => {
    const args = ['api', 'graphql', '-f', `query=${query}`]
    for (const [key, value] of Object.entries(variables)) args.push('-f', `${key}=${value}`)
    execFile('gh', args, { maxBuffer: 64 * 1024 * 1024 }, (error, stdout) => {
      if (error) reject(error)
      else resolve(stdout)
    })
  })
}

function apiGraphQL(query, variables = {}) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  if (!token) throw new Error('gh is not on PATH and neither GITHUB_TOKEN nor GH_TOKEN is set')
  return fetchJson('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'user-agent': `${USER}-profile-stats`
    },
    body: JSON.stringify({ query, variables })
  })
}

function unwrapData(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('GitHub returned no payload')
  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${payload.errors.map((e) => e.message).join('; ')}`)
  }
  return payload.data
}

async function githubGraphQL(query, variables) {
  let raw
  try {
    raw = await ghGraphQL(query, variables)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error // gh exists but failed: say so, do not paper over it
    return unwrapData(await apiGraphQL(query, variables))
  }
  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    throw new Error(`gh api graphql returned unparseable output: ${String(raw).slice(0, 300)}`)
  }
  return unwrapData(payload)
}

async function githubActivity() {
  const data = await githubGraphQL(ACTIVITY_QUERY)
  const user = data?.user
  if (!user) throw new Error('GitHub GraphQL returned no user')
  const collection = user.contributionsCollection
  const calendar = collection?.contributionCalendar
  if (!calendar || !Array.isArray(calendar.weeks)) {
    throw new Error('GitHub GraphQL returned no contribution calendar')
  }
  return collection
}

export async function publicMergedPRs(getGraphQL = githubGraphQL) {
  const ids = new Set()
  const cursors = new Set()
  let after
  for (;;) {
    const data = await getGraphQL(MERGED_PRS_QUERY, after ? { after } : {})
    const connection = data?.user?.pullRequests
    if (!connection || !Array.isArray(connection.nodes)) {
      throw new Error('GitHub GraphQL returned no merged pull request page')
    }
    const info = connection.pageInfo
    if (!info || typeof info.hasNextPage !== 'boolean' ||
        (info.hasNextPage && (typeof info.endCursor !== 'string' || info.endCursor.length === 0))) {
      throw new Error('GitHub GraphQL returned incomplete pagination for merged pull requests')
    }
    if (info.hasNextPage && connection.nodes.length === 0) {
      throw new Error('GitHub GraphQL returned an empty page before pagination finished')
    }
    for (const pr of connection.nodes) {
      if (!pr || typeof pr.id !== 'string' || pr.id.length === 0) {
        throw new Error('GitHub returned a merged pull request without an id')
      }
      if (!pr.repository || typeof pr.repository.isPrivate !== 'boolean') {
        throw new Error('GitHub returned a merged pull request without repository privacy')
      }
      if (!pr.repository.isPrivate) ids.add(pr.id)
    }
    if (!info.hasNextPage) return ids.size
    if (cursors.has(info.endCursor)) {
      throw new Error('GitHub GraphQL repeated a pagination cursor for merged pull requests')
    }
    cursors.add(info.endCursor)
    after = info.endCursor
  }
}


export function formatNumber(value) {
  const integer = Math.trunc(value)
  const sign = integer < 0 ? '-' : ''
  return sign + String(Math.abs(integer)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

const round = (value) => Number(value.toFixed(2))
const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function recentDays(days, count = ACTIVITY_DAYS) {
  if (!Array.isArray(days) || days.length === 0) throw new Error('the contribution calendar is empty')
  const byDate = new Map(days.map((day) => [day.date, day.contributionCount]))
  const last = days.at(-1).date
  if (!/^\d{4}-\d{2}-\d{2}$/.test(last)) throw new Error(`invalid contribution date: ${last}`)
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(last, index - count + 1)
    if (!byDate.has(date)) throw new Error(`the contribution calendar is missing ${date}`)
    const value = byDate.get(date)
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`invalid contribution count for ${date}`)
    return { date, value }
  })
}

export function levelFor(days) {
  const active = days.map((day) => day.value).filter((value) => value > 0).sort((a, b) => a - b)
  if (active.length === 0) return () => 0
  const at = (fraction) => active[Math.min(active.length - 1, Math.floor(fraction * active.length))]
  const cuts = [at(1 / 3), at(2 / 3)]
  return (value) => {
    if (value <= 0) return 0
    if (value <= cuts[0]) return 1
    if (value <= cuts[1]) return 2
    return 3
  }
}

function text(x, y, size, content, options = {}) {
  const anchor = options.anchor ? ` text-anchor="${options.anchor}"` : ''
  const weight = options.weight ? ` font-weight="${options.weight}"` : ''
  const ls = options.ls ? ` letter-spacing="${options.ls}"` : ''
  return (
    `  <text x="${x}" y="${y}"${anchor}${weight}${ls} font-family="${options.font ?? FONT}" ` +
    `font-size="${size}" fill="${options.fill ?? BONE}">${esc(content)}</text>`
  )
}

export function renderCard({ npmMonth, npmAllTime, through, contributions, publicPRs, activity, generated }) {
  if (!Array.isArray(activity) || activity.length !== ACTIVITY_DAYS) {
    throw new Error(`expected ${ACTIVITY_DAYS} activity days, got ${Array.isArray(activity) ? activity.length : 'none'}`)
  }
  const activeDays = activity.filter((day) => day.value > 0).length
  const peakDay = activity.reduce((best, day) => (day.value > best.value ? day : best), activity[0])
  const avg = Math.round(activity.reduce((sum, day) => sum + day.value, 0) / activity.length)
  const dayLabel = (iso) => {
    const date = new Date(`${iso}T00:00:00Z`)
    return `${date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${date.getUTCDate()}`
  }
  const stamp = generated.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const stampShort = generated.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).toLowerCase()
  const summary =
    `${formatNumber(npmMonth)} npm package downloads in the last 30 days, ` +
    `${formatNumber(npmAllTime)} all-time npm downloads across ${PACKAGES.length} packages ` +
    `through ${through} (latest npm-reported day; recent data may be incomplete), ` +
    `${formatNumber(contributions)} GitHub contributions in the last 12 months, ` +
    `${formatNumber(publicPRs)} public PRs merged lifetime; ` +
    `${activeDays} active days from ${activity[0].date} through ${activity.at(-1).date}`

  // Topographic (design 20): contour rings breathe counter-phase around the peak summit.
  const CX = 745
  const CY = 118
  const ringPath = (k, r) => {
    const pts = []
    for (let j = 0; j < 28; j++) {
      const a = (2 * Math.PI * j) / 28
      const wob = r * (1 + 0.09 * Math.sin(a * 3 + k * 1.7) + 0.05 * Math.sin(a * 5 + k))
      pts.push(`${Math.round(wob * Math.cos(a))},${Math.round(wob * 0.62 * Math.sin(a))}`)
    }
    const head = `fill="none" stroke="${LINE}" stroke-width="${k === 5 ? '1.4' : '1.2'}"`
    return k === 5
      ? `      <path d="M${pts.join(' L')} Z" ${head} stroke-dasharray="7 6"><animate attributeName="stroke-dashoffset" from="0" to="-52" dur="7s" repeatCount="indefinite"/></path>`
      : `      <path d="M${pts.join(' L')} Z" ${head}/>`
  }
  const radii = [16, 30, 46, 64, 84, 105]
  const outer = radii.map((r, k) => (k >= 3 ? ringPath(k, r) : null)).filter(Boolean).join('\n')
  const inner = radii.map((r, k) => (k < 3 ? ringPath(k, r) : null)).filter(Boolean).join('\n')

  const vmax = Math.max(...activity.map((day) => day.value), 1)
  const profile = activity
    .map((day, i) => `${round(36 + (958 * i) / (activity.length - 1))},${round(216 - (day.value / vmax) * 18)}`)
    .join(' L')

  const tiles = [
    { top: 'npm downloads', bottom: `30 days · ${PACKAGES.length} packages`, value: formatNumber(npmMonth) },
    { top: 'npm downloads', bottom: `all-time · ${PACKAGES.length} packages`, value: formatNumber(npmAllTime) },
    { top: 'GitHub contributions', bottom: 'last 12 months', value: formatNumber(contributions) },
    { top: 'public PRs merged', bottom: 'lifetime', value: formatNumber(publicPRs) }
  ]
  const tileText = tiles
    .map((tile, i) => {
      const x = i % 2 === 0 ? 36 : 238
      const y = i < 2 ? 84 : 150
      return [
        text(x, y, 13, tile.top, { fill: MAUVE, font: MONO }),
        text(x, y + 15, 13, tile.bottom, { fill: MAUVE, font: MONO }),
        text(x, y + 42, 25, tile.value, { weight: 700, font: MONO })
      ].join('\n')
    })
    .join('\n')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(summary)}">
  <title>${esc(summary)}</title>
  <rect width="${W}" height="${H}" fill="${GROUND}"/>
  <g transform="translate(${CX} ${CY})"><g><animateTransform attributeName="transform" type="scale" values="1;1.03;1" keyTimes="0;0.5;1" dur="7s" repeatCount="indefinite"/>
${outer}
  </g><g><animateTransform attributeName="transform" type="scale" values="1.025;0.99;1.025" keyTimes="0;0.5;1" dur="7s" begin="-3.5s" repeatCount="indefinite"/>
${inner}
  </g></g>
  <path d="M${CX - 8} ${CY} L${CX} ${CY - 10} L${CX + 8} ${CY} Z" fill="${BONE}"/>
  <circle cx="${CX}" cy="${CY}" r="3" fill="${ACCENT}"/>
  <circle cx="${CX}" cy="${CY}" r="3" fill="none" stroke="${ACCENT}" stroke-width="1.5"><animate attributeName="r" values="3;13" dur="2.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.8;0" dur="2.6s" repeatCount="indefinite"/></circle>
${text(CX + 16, CY - 14, 12.5, `peak ${formatNumber(peakDay.value)} contributions · ${dayLabel(peakDay.date)}`, { weight: 700, font: MONO })}
${text(36, 48, 16, `${USER} — terrain`, { weight: 700 })}
${text(W - 32, 48, 12, stamp, { anchor: 'end', fill: MAUVE })}
${tileText}
  <path d="M${profile}" fill="none" stroke="${LINE2}" stroke-width="2" stroke-dasharray="5 4"><animate attributeName="stroke-dashoffset" from="0" to="-36" dur="3s" repeatCount="indefinite"/></path>
${text(W - 36, 192, 11.5, `daily contributions · ${dayLabel(activity.at(-1).date)}`, { anchor: 'end', fill: MAUVE, font: MONO })}
${text(36, 228, 12, `${stampShort} · npm through ${through} · avg ${avg}/day · ${activeDays} active days · survey: github + npm`, { fill: MAUVE, font: MONO })}
  <defs><filter id="gr20"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="7" result="n"><animate attributeName="baseFrequency" values="0.8;1.1;0.9;1.15;0.8" dur="0.9s" repeatCount="indefinite"/><animate attributeName="seed" values="7;19;42;7" dur="0.9s" repeatCount="indefinite"/></feTurbulence><feColorMatrix in="n" type="matrix" values="0 0 0 0 0.66 0 0 0 0 0.55 0 0 0 0 0.58 0 0 0 0.028 0"/></filter></defs>
  <rect width="1030" height="240" filter="url(#gr20)"/>
</svg>
`
}

async function collect() {
  const through = await npmThroughDate()
  const npm = []
  for (const pkg of PACKAGES) npm.push(await npmDownloads(pkg, through))
  const activity = await githubActivity()
  const days = activity.contributionCalendar.weeks.flatMap((week) => week.contributionDays)
  return {
    generated: new Date(),
    report: {
      generatedAt: new Date().toISOString(),
      npm,
      npmDownloadsThisMonth: npm.reduce((sum, p) => sum + p.month, 0),
      npmDownloadsAllTime: npm.reduce((sum, p) => sum + p.allTime, 0),
      npmDownloadsThrough: through,
      github: {
        contributions: activity.contributionCalendar.totalContributions,
        pullRequests: activity.totalPullRequestContributions,
        publicPRsMerged: await publicMergedPRs(),
        calendarDays: days.length,
        calendarRange: [days[0].date, days[days.length - 1].date]
      },
      activity: recentDays(days)
    }
  }
}

async function main() {
  const args = new Set(process.argv.slice(2))
  for (const arg of args) {
    if (arg !== '--dry-run') throw new Error(`unknown argument: ${arg}\nusage: node scripts/stats.mjs [--dry-run]`)
  }

  const { generated, report } = await collect()
  const svg = renderCard({
    npmMonth: report.npmDownloadsThisMonth,
    npmAllTime: report.npmDownloadsAllTime,
    through: report.npmDownloadsThrough,
    contributions: report.github.contributions,
    publicPRs: report.github.publicPRsMerged,
    activity: report.activity,
    generated
  })

  if (args.has('--dry-run')) {
    console.log(JSON.stringify(report, null, 2))
    return
  }

  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const target = join(root, 'assets', 'stats.svg')
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, svg, 'utf8')
  console.log(`wrote ${target} (${Buffer.byteLength(svg)} bytes)`)
}

const invokedDirectly =
  process.argv[1] !== undefined && pathToFileURL(process.argv[1]).href === import.meta.url

if (invokedDirectly) {
  main().catch((error) => {
    console.error(`stats: ${error.message}`)
    process.exitCode = 1
  })
}
