# Repository policy

This repository is the GitHub profile and its generated stats card, not a shipped artefact: there is no version cell here.

- The docs gate is `node docs-check.mjs --config docs-check.json --strict`; the stats renderer has its own check, `node --test scripts/stats.test.mjs`. Run both before landing a docs or renderer change.
- The README is the profile surface. A claim about a project or a published package is checked against the source it links to, not against memory.
- The stats card comes from the published stats branch. The profile reads it from there; never hand-edit that output.
