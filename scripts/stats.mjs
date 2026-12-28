#!/usr/bin/env node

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
const ACTIVITY_LEVELS = ['#1c3039', '#23606b', '#3293a2', ACCENT]

const W = 1030
const H = 240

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

const DIGITS = [
  [14, 17, 19, 21, 25, 17, 14],
  [4, 12, 4, 4, 4, 4, 14],
  [14, 17, 1, 6, 8, 16, 31],
  [30, 1, 1, 14, 1, 1, 30],
  [2, 6, 10, 18, 31, 2, 2],
  [31, 16, 16, 30, 1, 1, 30],
  [14, 16, 16, 30, 17, 17, 14],
  [31, 1, 2, 4, 8, 8, 8],
  [14, 17, 17, 14, 17, 17, 14],
  [14, 17, 17, 15, 1, 1, 14]
]

function label(x, y, value, anchor = 'start') {
  return `<text x="${x}" y="${y}" font-size="14" font-family="Consolas, monospace" fill="#E3CFC9" text-anchor="${anchor}">${esc(value)}</text>`
}

function digits(x, value) {
  const number = formatNumber(value)
  const width = [...number].reduce((sum, char) => sum + (char === ',' ? 9 : 18), 0)
  const scale = Math.min(1, 132 / width)
  let offset = 0
  let path = ''
  for (const char of number) {
    const comma = char === ','
    const rows = comma ? [0, 0, 0, 0, 0, 3, 3, 2] : DIGITS[char]
    rows.forEach((row, y) => {
      for (let col = 0; col < 5; col++) {
        if (row & (16 >> col)) {
          const left = offset + 3 * (col - (comma ? 3 : 0))
          path += `M${left} ${3 * y}h3v2.65H${left}Z`
        }
      }
    })
    offset += comma ? 9 : 18
  }
  return `<path data-number="${number}" transform="translate(${x} 72) scale(${scale} 1)" fill="${BONE}" d="${path}"/>`
}

function spectrum(activity, peak) {
  return activity.map(({ value }, i) => {
    let pixels = ''
    const next = activity[i + 1]?.value ?? value
    for (let j = 0; j < 6; j++) {
      const day = i + j / 6
      if (day > activity.length - 1) break
      const height = peak ? 69 * (value * (1 - j / 6) + next * j / 6) / peak : 0
      for (let k = 0; height > 0 && k < 23 && k * 3 <= height; k++) {
        const noise = Math.sin((100 * day + k) * 345.79 + 13) * 8715
        if (noise - Math.floor(noise) > 0.95 - k * 0.025) continue
        const color = k * 3 > height - 5 ? ACCENT : '#B37874'
        const x = 45 + Math.round(i * 555 / 29) + j * 3
        pixels += `<rect x="${x}" y="${182 - k * 3}" width="2" height="2" fill="${color}"/>`
      }
    }
    return `<g class="shimmer" style="animation-delay:${(i * 0.3 - 11).toFixed(1)}s">${pixels}</g>`
  }).join('\n')
}

function horizon() {
  const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
  const paths = ['', '', '']
  for (let row = 0; row < 84; row++) {
    let start = 0
    let tone = 0
    for (let col = 0; col <= 132; col++) {
      const x = col - 66
      const y = row - 42
      const radius = Math.hypot(x, y)
      const rim = radius - 29
      const disk = Math.abs(y + x * 0.21 - 7 + 0.002 * x * x)
      const light = Math.max(
        rim < 0 ? 0 : 1.65 * Math.exp(-rim / 6),
        1.95 * Math.exp(-disk / 3.7 - Math.abs(x) / 100)
      )
      const ink = light - (bayer[row % 4][col % 4] + 0.5) / 16
      const next = col === 132 || ink <= 0 ? 0 : ink > 0.52 ? 2 : 1
      if (next === tone) continue
      if (tone) paths[tone] += `M${start * 3} ${row * 3}h${(col - start) * 3}v3H${start * 3}Z`
      start = col
      tone = next
    }
  }
  return `<style>
    @keyframes tilt {
      from { transform: rotate(-5deg) }
      to { transform: rotate(5deg) }
    }
    @keyframes flow { to { stroke-dashoffset: -144 } }
    @keyframes glint { 0%,12%,100% { opacity:.74 } 4% { opacity:1 } }
    @media (prefers-reduced-motion: no-preference) {
      .shimmer { animation: glint 11s linear infinite }
      .orbit { transform-origin: 198px 126px; animation: tilt 8s ease-in-out infinite alternate }
      .stream { animation: flow 4s linear infinite }
    }
  </style>
  <defs>
    <clipPath id="panel"><path d="M641 0H1030V240H641Z"/></clipPath>
    <path id="corona" d="${paths[1]}"/>
    <clipPath id="pixels"><use href="#corona"/></clipPath>
  </defs>
  <g clip-path="url(#panel)">
    <g transform="translate(652 6) scale(.9)" shape-rendering="geometricPrecision">
      <g class="orbit">
        <use href="#corona" fill="#d45462"/>
        <path fill="#edc3bd" d="${paths[2]}"/>
        <g clip-path="url(#pixels)" fill="none" stroke="#edc3bd" stroke-width="7">
          <path class="stream" stroke-dasharray="27 9 6 36 12 54" d="M0 156 Q198 168 396 73"/>
          <path class="stream" style="animation-duration:6s" stroke-dasharray="9 39 21 75" d="M0 168 Q198 180 396 85"/>
        </g>
      </g>
    </g>
  </g>`
}

export function renderCard({ npmMonth, npmAllTime, through, contributions, publicPRs, activity }) {
  if (!Array.isArray(activity) || activity.length !== ACTIVITY_DAYS) {
    throw new Error(`expected ${ACTIVITY_DAYS} activity days, got ${Array.isArray(activity) ? activity.length : 'none'}`)
  }
  const activeDays = activity.filter((day) => day.value > 0).length
  const peakDay = activity.reduce((best, day) => (day.value > best.value ? day : best), activity[0])
  const avg = Math.round(activity.reduce((sum, day) => sum + day.value, 0) / activity.length)
  const summary =
    `${formatNumber(npmMonth)} npm package downloads in the last 30 days, ` +
    `${formatNumber(npmAllTime)} all-time npm downloads across ${PACKAGES.length} packages ` +
    `through ${through} (latest npm-reported day; recent data may be incomplete), ` +
    `${formatNumber(contributions)} GitHub contributions in the last 12 months, ` +
    `${formatNumber(publicPRs)} public PRs merged lifetime; ` +
    `${activeDays} active days from ${activity[0].date} through ${activity.at(-1).date}`

  const metrics = [
    ['npm · 30d', npmMonth],
    ['npm · all time', npmAllTime],
    ['contribs · 1y', contributions],
    ['merged PRs', publicPRs]
  ]
  const tiles = metrics.map(([name, value], i) => {
    const x = 45 + 143 * i
    return label(x, 59, name) + digits(x, value)
  }).join('\n')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(summary)}">
  <title>${esc(summary)}</title>
  <rect width="${W}" height="${H}" fill="${GROUND}"/>
  ${horizon()}
  ${tiles}
  ${label(45, 211, 'DAILY CONTRIBUTIONS  /  30D')}
  ${label(596, 211, `AVG ${avg}   /   PEAK ${peakDay.value}`, 'end')}
  <g id="daily">${spectrum(activity, peakDay.value)}</g>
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
