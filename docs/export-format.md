# Character export, schema version 1

Arkanum serves the export at `GET /api/vtt/characters/:id/export` with `Authorization: Bearer <token>`. The character
list is `GET /api/vtt/characters`. `src/export/schema.ts` is the authoritative definition. `tests/fixtures/` holds
examples.

Rules for the producer:

- Values are final: ability scores after every bonus, the hit point maximum, proficiency (0, 0.5, 1, 2) per skill and
  tool. The module does not apply rules on top.
- Item `name` is the English name of the 2024 rules. `localName` carries the reader's language when it differs.
- `sourceId` is stable for the same content on the same character. It decides which item an update replaces.
- `mechanics` describe each roll an item makes: `attack`, `save`, `heal`, `damage`, `utility`. An item without
  mechanics and without uses is reported to the user as imported without activities.
- `uses.max` is a resolved number or a dnd5e formula, for example `"3"` or `"@prof"`.
- A change that a version-1 module cannot read gets a new `schemaVersion`. The module refuses versions it does not know.
- `scaleValues` on a class, a subclass, the species and the background carry the values that grow with level, keyed by
  the dnd5e identifier. Types are `dice` (`number`, `faces`), `number` (`value`), `string` (`value`) and `distance`
  (`value`, `units`), for example `{"die": {"type": "dice", "number": 1, "faces": 8}}`. The value is the one for the
  character's current level. Formulas such as `@scale.monk.die` resolve only when the value is sent, and DDB Importer
  rules that use a missing one are skipped. Identifiers follow dnd5e's 2024 classes and DDB Importer, for example
  `paladin.aura-of-protection`, `bard.inspiration`, `rogue.sneak-attack`.
