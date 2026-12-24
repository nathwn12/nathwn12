<p align="center">
  <img src="assets/icon.svg" width="120" height="120" alt="nathwn12 icon" />
</p>

<h1 align="center">nathwn12</h1>

<p align="center">HI, I'M NATHAN - PACKAGES + GITHUB ACTIVITY, LIVE</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/nathwn12/nathwn12/stats/assets/stats.svg" alt="npm downloads for the last 30 days and all time, GitHub contributions for the last 12 months, lifetime public PRs merged, and daily contributions for the last 30 days" />
</p>

<hr>

<p align="center"><a href="#what-you-are-looking-at">What you are looking at</a> · <a href="#tracked-packages">Tracked packages</a> · <a href="#checks">Checks</a> · <a href="#license">License</a></p>

Hi, I'm Nathan. This profile page shows one live card with my public package and GitHub activity numbers, refreshed on its own.

## What you are looking at

The card is generated, not hand-written. A scheduled workflow rebuilds
it and publishes it to the `stats` branch, and this page embeds that
file. The numbers on the card are always current, so nothing here
hard-codes a total.

The card covers four things: package downloads over the last 30 days
and all time, GitHub contributions over the last 12 months, lifetime
public PRs merged, and daily contributions over the last 30 days. The
work itself lives in the linked packages and in my repositories on
[GitHub](https://github.com/nathwn12); this page only summarises it.

## Tracked packages

The card totals downloads across thirteen published packages I
maintain, tracked in `scripts/stats.mjs`:

- [gladius-mcp](https://www.npmjs.com/package/gladius-mcp)
- [hand-mcp](https://www.npmjs.com/package/hand-mcp)
- [puppet-mcp](https://www.npmjs.com/package/puppet-mcp)
- [@nathwn12/janua](https://www.npmjs.com/package/@nathwn12/janua)
- [@nathwn12/oc-bifrost](https://www.npmjs.com/package/@nathwn12/oc-bifrost)
- [oc-flight-deck](https://www.npmjs.com/package/oc-flight-deck)
- [oc-harness-setup](https://www.npmjs.com/package/oc-harness-setup)
- [oc-plugin-view](https://www.npmjs.com/package/oc-plugin-view)
- [oc-talk](https://www.npmjs.com/package/oc-talk)
- [rea-shim](https://www.npmjs.com/package/rea-shim)
- [oc-phone-link](https://www.npmjs.com/package/oc-phone-link)
- [oc-discord-rpc](https://www.npmjs.com/package/oc-discord-rpc)
- [oc-title](https://www.npmjs.com/package/oc-title)

<!-- markdownlint-disable MD033 -->
<details>
<summary>How the card is made</summary>

The `stats` workflow runs on a schedule and on demand. It tests the
renderer, then runs `node scripts/stats.mjs`, which reads download
counts from the npm registry and contribution data from GitHub,
renders the card, and publishes `assets/stats.svg` to the `stats`
branch. It only publishes when the card changes. Never hand-edit
that published output; change the renderer instead.

Design explorations for the card live in `.designs/`; open
`preview.html` there to browse them.

</details>
<!-- markdownlint-enable MD033 -->

## Checks

Run both before landing a docs or renderer change:

```bash
node docs-check.mjs --config docs-check.json --strict
node --test scripts/stats.test.mjs
```

## License

MIT License. Copyright (c) 2026 nathan. See [LICENSE](LICENSE).
