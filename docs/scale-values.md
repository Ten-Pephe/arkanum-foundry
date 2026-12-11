# Scale values the DDB Importer rules use

`scaleValues` in the export is nested by owner: the class, subclass, species or background whose `identifier` matches
the owner below carries the key. For example, the Monk class sends `"scaleValues": {"die": {...}}` so that
`@scale.monk.die` resolves.

Owners and keys are the ones DDB Importer's rules reference, which are not always dnd5e's. The Paladin key is
`aura-of-protection`, not dnd5e's `aura`, and subclass owners use DDB Importer's short identifiers (`road`, `hunt`).
A rule whose key is missing falls back to the plain item and is listed in the import notes.

Some owners are features or feats (`indomitable`, `brutal-strike`, `aberrant-fortitude`). The module reads
`scaleValues` only from classes, subclasses, species and the background, so those rules fall back for now.

Generated from `SWEEP=1 npx vitest run tests/sweep.test.ts` at DDB Importer `aae5798`: 239 rules, 91 owners.

| Owner                      | Keys                                                                        |
| -------------------------- | --------------------------------------------------------------------------- |
| `abberant-dragonmark`      | `die`                                                                       |
| `aberrant-fortitude`       | `die`                                                                       |
| `ancestral-guardian`       | `spirit-shield`                                                             |
| `arcane-archer`            | `arcane-shot`                                                               |
| `armorer`                  | `force-demolish`, `improved-armorer`, `lightning-launcher`, `thunder-pulse` |
| `artificer`                | `replicate-magic-item`                                                      |
| `artillerist`              | `eldritch-cannon`, `healing-dice`                                           |
| `artisans-intuition`       | `die`                                                                       |
| `banneret`                 | `group-recovery`                                                            |
| `barbarian`                | `rage-damage`, `rages`                                                      |
| `bard`                     | `inspiration`, `song-of-rest`                                               |
| `bardic-inspiration`       | `recovery`                                                                  |
| `barrow-guard`             | `death-knight`                                                              |
| `battle-master`            | `superiority`                                                               |
| `blighted`                 | `defile-ground`                                                             |
| `blood-hunter`             | `blood-curses`, `crimson-rite`                                              |
| `brutal-strike`            | `damage`                                                                    |
| `carver-guild`             | `close-quarters-damage`                                                     |
| `channel-divinity-cleric`  | `spark`                                                                     |
| `cleric`                   | `channel-divinity`, `divine-strike`                                         |
| `conjurer`                 | `benign-transposition`                                                      |
| `conquest`                 | `aura-of-conquest`                                                          |
| `couatl-herald`            | `agent-of-mercy`                                                            |
| `cunning-intuition`        | `die`                                                                       |
| `dance`                    | `dazzling-footwork`                                                         |
| `deductive-intuition`      | `die`                                                                       |
| `drakewarden`              | `drake-companion`                                                           |
| `druid`                    | `elemental-fury`, `wild-shape-uses`                                         |
| `elements`                 | `elemental-burst`                                                           |
| `ever-hospitable`          | `die`                                                                       |
| `fey-wanderer`             | `dreadful-strikes`                                                          |
| `forayer`                  | `ambusher`                                                                  |
| `forge-adept`              | `ghaalshaarat`                                                              |
| `form-of-the-beast`        | `duration`                                                                  |
| `fortune-rogue`            | `fortuitous-rolls`, `fortune-dice`                                          |
| `gifted-scribe`            | `die`                                                                       |
| `glamour`                  | `mantle-of-inspiration`                                                     |
| `grave`                    | `pull-of-death`                                                             |
| `grim-harbinger`           | `grim-damage`                                                               |
| `grim-surgeon`             | `field-surgeon`                                                             |
| `gunslinger`               | `risk`                                                                      |
| `hive`                     | `symbiotic-biosphere`                                                       |
| `horizon-walker`           | `planar-warrior`                                                            |
| `hunt`                     | `mark-prey-damage`                                                          |
| `hunters-intuition`        | `die`                                                                       |
| `illrigger`                | `infernal-conduit`, `seal-damage`, `seals`                                  |
| `indomitable`              | `uses`                                                                      |
| `infernal`                 | `hellfire-claw`                                                             |
| `intuitive-motion`         | `die`                                                                       |
| `kindred`                  | `blood-points`, `feed`                                                      |
| `medical-intuition`        | `die`                                                                       |
| `messenger`                | `sneak-attack`                                                              |
| `misfortune-bringer`       | `jinx-points`, `steal-luck`                                                 |
| `monk`                     | `deflect-attacks`, `die`, `focus`, `ki-points`, `uncanny-metabolism`        |
| `oathbreaker`              | `aura-of-hate`                                                              |
| `order-of-the-ghostslayer` | `aether-walk`, `rite-of-the-dawn`                                           |
| `order-of-the-mutant`      | `mutagencraft`                                                              |
| `paladin`                  | `aura-of-protection`, `channel-divinity`                                    |
| `petal`                    | `petal-dance`                                                               |
| `phantom`                  | `tokens-of-the-departed`                                                    |
| `psi-warrior`              | `die`                                                                       |
| `pugilist`                 | `fisticuffs`, `moxie`                                                       |
| `ranger`                   | `favored-enemy`                                                             |
| `redemption`               | `aura-of-the-guardian`                                                      |
| `road`                     | `travelers-tricks`                                                          |
| `rogue`                    | `sneak-attack`                                                              |
| `rune-knight`              | `rune-uses`, `runes`                                                        |
| `samurai`                  | `fighting-spirit`                                                           |
| `sea`                      | `wrath-range`                                                               |
| `secret-agent`             | `parting-shot`                                                              |
| `sentinels-intuition`      | `die`                                                                       |
| `sorcerer`                 | `points`                                                                    |
| `soulknife`                | `die`                                                                       |
| `spelldrinker`             | `aura-of-disruption`                                                        |
| `spellfire`                | `spellfire-burst`, `spellfire-burst-damage-dice`                            |
| `squared-circle`           | `groundwork`                                                                |
| `stars`                    | `die`                                                                       |
| `steel-hawk`               | `launch`                                                                    |
| `storm-herald`             | `storm-aura-desert`, `storm-aura-sea`, `storm-aura-tundra`                  |
| `the-fathomless`           | `guardian-coil`, `tentacle-of-the-deeps`                                    |
| `the-predator`             | `thrill-of-the-hunt`                                                        |
| `tragedy`                  | `sorrowful-fate`                                                            |
| `treasure-hunter`          | `sneak-attack`                                                              |
| `warders-intuition`        | `die`                                                                       |
| `warding-flare`            | `recovery`                                                                  |
| `warrior-of-the-gods`      | `pool`                                                                      |
| `watchers`                 | `aura-of-the-sentinel`                                                      |
| `white-hat`                | `steely-eyed-aura`                                                          |
| `wild-intuition`           | `die`                                                                       |
| `windwrights-intuition`    | `die`                                                                       |
| `winter-trapper`           | `pin-down`                                                                  |
