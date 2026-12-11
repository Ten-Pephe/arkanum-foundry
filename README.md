# Arkanum Importer

A Foundry VTT module that imports characters from [Arkanum](https://github.com/Ten-Pephe/WebDnD) into the dnd5e system.

- Foundry VTT v14, dnd5e 6.0.3 – 6.1.x, 2024 rules.
- Spells, weapons and features arrive with dnd5e activities, so Automated Animations, JB2A, Sequencer and
  Midi-QOL work on them. Item names stay in English so those modules match them.
- Spells and features that DDB Importer has rules for (Hunter's Mark, Shield, Second Wind and about 2,980 more) get
  its extra activities and effects; about 3,300 once Arkanum sends class scale values. The world setting **Use
  ddb-importer rules** turns this off. Arkanum's numbers (damage, saves, uses) win over the rule's. A rule is skipped,
  and the import notes say so, when it needs something the export does not carry: a class scale value, a save DC, or
  DDB Importer's own activity types. Midi-QOL macros are not added.
- Re-importing updates the actor and keeps current hit points, spent slots, spent uses, the token and items you
  added in Foundry.

## Setup

1. In Arkanum, create an API token (Account → API tokens).
2. In Foundry, open **Game Settings → Configure Settings → Arkanum Importer** and enter the Arkanum address and the
   token. Both are stored for your Foundry user only.
3. The operator of Arkanum must allow your Foundry's address.
4. Open the **Actors** tab and click **Arkanum**.

**Import from file** imports a character export (`docs/export-format.md`) without connecting to Arkanum.

## Development

DDB Importer's rules come from the `vendor/ddb-importer` submodule, pinned to one commit.

```bash
git submodule update --init
npm install
npm run build
npm test
npm run typecheck
npm run format:check
```

`tests/fixtures/` holds example exports. `tests/reference/` holds dnd5e's own documents that the mapper is compared
against.

`build/ddb-resolve.mjs` bundles DDB Importer's enrichers without its character parser, D&D Beyond proxy, compendium
and Patreon code: it swaps two barrel files for `build/ddb-shims/` and replaces the rest with inert stubs.
`src/enrich/` runs the enrichers on the mapped items. They load on the first import, not when Foundry starts.
To move to a newer DDB Importer, check out the new commit in the submodule, run the tests, then run the sweep over
every enricher:

```bash
SWEEP=1 npx vitest run tests/sweep.test.ts
SWEEP=populated npx vitest run tests/sweep.test.ts
```

The first pass uses bare items with no scale values, the second a full export. Both write a report to
`node_modules/.cache/arkanum-test/` and fail on leaked macros, unusable saves, or a drop in the enriched share.

## Licence

MIT. Parts are derived from [DDB-Importer](https://github.com/MrPrimate/ddb-importer) (MIT). See `LICENSE` and `THIRD-PARTY-NOTICES.md`.
