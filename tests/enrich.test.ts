import "./_setup/ddb-mocks.js";
import "./_setup/dnd5e-activities";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as esbuild from "esbuild";
import { ddbEsbuildPlugin } from "../build/ddb-resolve.mjs";
import { exportItemSchema, parseCharacterExport, type CharacterExport } from "../src/export/schema.js";
import { mapExport } from "../src/mapper/index.js";
import { scaleKeys } from "../src/mapper/actor.js";
import { enrichContext, enrichItems, fillEmptySaves } from "../src/enrich/adapter.js";
import { installDdbRuntime, type DdbVendor } from "../src/enrich/runtime.js";

let vendor: DdbVendor;
const BEHAVIORS = new Set(["antimagic", "applyActiveEffect", "difficultTerrain"]);

beforeAll(async () => {
  const outfile = path.resolve("node_modules/.cache/arkanum-test/ddb-vendor.mjs");
  await esbuild.build({
    entryPoints: ["src/enrich/vendor.js"],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    outfile,
    logLevel: "error",
    plugins: [ddbEsbuildPlugin],
  });
  vendor = await import(pathToFileURL(outfile).href);
}, 120_000);

beforeEach(() => {
  const config = (globalThis as any).CONFIG;
  delete config.DDBI;
  installDdbRuntime(vendor, config, (moduleId, key) => (globalThis as any).game.settings.get(moduleId, key));
});

function fixture(name: string): CharacterExport {
  const parsed = parseCharacterExport(
    JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")),
  );
  if (!parsed.ok) throw new Error(JSON.stringify(parsed));
  return parsed.value;
}

async function enrich(name: string, midiAutomations = false) {
  const data = fixture(name);
  const mapped = mapExport(data, null);
  return enrichItems(
    mapped.items,
    data,
    enrichContext(data, { midiAutomations, behaviorTypes: BEHAVIORS, scaleValues: scaleKeys(data) }),
    vendor,
  );
}

function context(data: CharacterExport) {
  return enrichContext(data, {
    midiAutomations: false,
    behaviorTypes: BEHAVIORS,
    scaleValues: scaleKeys(data),
  });
}

function withItem(name: string, extra: Record<string, unknown>): CharacterExport {
  const data = fixture(name);
  data.items.push(exportItemSchema.parse(extra));
  return data;
}

function named(result: Awaited<ReturnType<typeof enrich>>, name: string) {
  const found = result.items.find((item) => item.name === name);
  if (!found) throw new Error(`no item ${name}`);
  return found;
}

function activities(item: { system: Record<string, unknown> }) {
  return Object.values(item.system["activities"] as Record<string, Record<string, any>>);
}

describe("ddb-importer enrichment", () => {
  it("adds Hunter's Mark bonus damage, move activity and marked effect", async () => {
    const result = await enrich("ranger");
    expect(result.failed).toEqual([]);
    const spell = named(result, "Hunter's Mark");
    const byName = Object.fromEntries(activities(spell).map((activity) => [activity["name"], activity]));
    expect(Object.keys(byName)).toEqual(
      expect.arrayContaining(["Cast", "Bonus Damage", "Move Hunter's Mark"]),
    );
    expect(byName["Bonus Damage"]!["type"]).toBe("damage");
    expect(byName["Bonus Damage"]!["damage"].parts[0]).toMatchObject({
      number: 1,
      denomination: 6,
      types: ["force"],
    });
    expect(spell.effects.map((effect) => effect["name"])).toContain("Hunter's Mark: Marked");
    expect(byName["Cast"]!["effects"].length).toBeGreaterThan(0);
    if (process.env["DUMP"]) console.log(JSON.stringify(spell, null, 1));
  });

  it("keeps an item without ddb rules as it was mapped", async () => {
    const data = fixture("ranger");
    const mapped = mapExport(data, null);
    const result = await enrichItems(mapped.items, data, context(data), vendor);
    const before = mapped.items.find((item) => item.name === "Arkanum Homebrew Trick");
    expect(named(result, "Arkanum Homebrew Trick")).toEqual(before);
    expect(result.enriched).not.toContain("Arkanum Homebrew Trick");
  });

  it("routes class features through the class enricher", async () => {
    const result = await enrich("fighter");
    expect(result.failed).toEqual([]);
    const secondWind = named(result, "Second Wind");
    const [heal] = activities(secondWind);
    expect(heal!["type"]).toBe("heal");
    expect(heal!["healing"]).toMatchObject({ number: 1, denomination: 10, bonus: "@classes.fighter.levels" });
    expect(result.enriched).toContain("Second Wind");
    expect(result.enriched).toEqual(
      expect.arrayContaining(["Great Weapon Master", "Stonecunning", "Potion of Healing"]),
    );
  });

  it("gives Shield its armour class effect", async () => {
    const result = await enrich("wizard");
    expect(result.failed).toEqual([]);
    const shield = named(result, "Shield");
    const changes = shield.effects.flatMap(
      (effect) => (effect["system"] as any)?.changes ?? effect["changes"] ?? [],
    );
    expect(changes).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: "system.attributes.ac.bonus" })]),
    );
  });

  it("keeps items whose ddb rules need ddb-importer itself as mapped", async () => {
    const data = fixture("wizard");
    const mapped = mapExport(data, null);
    const result = await enrichItems(mapped.items, data, context(data), vendor);
    expect(result.needsDdbImporter).toEqual(["Arcane Recovery"]);
    expect(named(result, "Arcane Recovery")).toEqual(
      mapped.items.find((item) => item.name === "Arcane Recovery"),
    );
  });

  it("keeps Arkanum's numbers over ddb's on the primary activity", async () => {
    const data = fixture("fighter");
    const secondWind = data.items.find((item) => item.name === "Second Wind")!;
    const heal = secondWind.mechanics[0]!;
    if (heal.kind !== "heal") throw new Error("fixture changed");
    heal.healing.denomination = 12;
    const result = await enrichItems(mapExport(data, null).items, data, context(data), vendor);
    const [activity] = activities(named(result, "Second Wind"));
    expect(activity!["healing"]).toMatchObject({ number: 1, denomination: 12 });
  });

  it("carries Arkanum's numbers onto the one ddb activity of the same type", async () => {
    const data = fixture("ranger");
    const mark = data.items.find((item) => item.name === "Hunter's Mark")!;
    mark.mechanics.push({
      kind: "damage",
      name: "Foe Slayer",
      damage: [{ number: 1, denomination: 10, bonus: "", types: ["force"] }],
    } as (typeof mark.mechanics)[number]);
    const result = await enrichItems(mapExport(data, null).items, data, context(data), vendor);
    const damage = activities(named(result, "Hunter's Mark")).filter(
      (activity) => activity["type"] === "damage",
    );
    expect(damage).toHaveLength(1);
    expect(damage[0]!["name"]).toBe("Bonus Damage");
    expect(damage[0]!["damage"].parts[0]).toMatchObject({ number: 1, denomination: 10, types: ["force"] });
  });

  it("drops region behaviours whose type the world does not register", async () => {
    const data = fixture("ranger");
    data.items.push({
      ...data.items[0]!,
      sourceId: "spell:acid-rain",
      name: "Acid Rain",
    } as (typeof data.items)[number]);
    const result = await enrichItems(mapExport(data, null).items, data, context(data), vendor);
    const behaviors = activities(named(result, "Acid Rain")).flatMap(
      (activity) => activity["behaviors"] ?? [],
    );
    expect(
      behaviors
        .map((behavior: { type: string }) => behavior.type)
        .every((type: string) => BEHAVIORS.has(type)),
    ).toBe(true);
  });

  it("uses Arkanum's item uses and one consumption target for Second Wind", async () => {
    const result = await enrich("fighter");
    const secondWind = named(result, "Second Wind");
    expect((secondWind.system["uses"] as { max: string }).max).toBe("3");
    const [heal] = activities(secondWind);
    expect(heal!["consumption"].targets).toEqual([expect.objectContaining({ type: "itemUses" })]);
  });

  it("keeps Arkanum's activation and uses when ddb changes the activity type", async () => {
    const data = withItem("fighter", {
      kind: "feature",
      sourceId: "classfeature:fighter:second-wind-2",
      name: "Second Wind",
      origin: "class",
      originIdentifier: "fighter",
      activation: { type: "bonus", value: 1 },
      uses: { max: "2", recovery: [{ period: "lr" }] },
    });
    data.items = data.items.filter((item) => item.sourceId !== "classfeature:fighter:second-wind");
    const result = await enrichItems(mapExport(data, null).items, data, context(data), vendor);
    const [heal] = activities(named(result, "Second Wind"));
    expect(heal!["type"]).toBe("heal");
    expect(heal!["activation"]).toMatchObject({ type: "bonus", value: 1 });
    expect(heal!["consumption"].targets).toEqual([expect.objectContaining({ type: "itemUses" })]);
  });

  it("drops passive changes to values Arkanum sends as final", async () => {
    const data = withItem("fighter", {
      kind: "feature",
      sourceId: "feat:child-of-the-sea",
      name: "Child of the Sea",
      origin: "feat",
    });
    const result = await enrichItems(mapExport(data, null).items, data, context(data), vendor);
    expect(result.enriched).toContain("Child of the Sea");
    expect(named(result, "Child of the Sea").effects).toEqual([]);
  });

  it("keeps Arkanum's activities when the ddb rule wants none", async () => {
    const data = withItem("fighter", {
      kind: "feature",
      sourceId: "feat:child-of-the-sea",
      name: "Child of the Sea",
      origin: "feat",
      mechanics: [{ kind: "utility", name: "Hold Breath" }],
    });
    const result = await enrichItems(mapExport(data, null).items, data, context(data), vendor);
    expect(activities(named(result, "Child of the Sea")).map((activity) => activity["name"])).toEqual([
      "Hold Breath",
    ]);
  });

  it("falls back when a ddb rule needs a scale value the export does not send", async () => {
    const data = withItem("ranger", {
      kind: "feature",
      sourceId: "classfeature:rogue:sneak-attack",
      name: "Sneak Attack",
      origin: "class",
      originIdentifier: "ranger",
    });
    data.classes.push({
      ...data.classes[0]!,
      sourceId: "class:rogue",
      name: "Rogue",
      identifier: "rogue",
      scaleValues: {},
    });
    (data.items.at(-1) as { originIdentifier: string }).originIdentifier = "rogue";
    const without = await enrichItems(mapExport(data, null).items, data, context(data), vendor);
    expect(without.failed.map((failure) => failure.name)).toContain("Sneak Attack");
    data.classes.at(-1)!.scaleValues = { "sneak-attack": { type: "dice", number: 3, faces: 6 } };
    const withScale = await enrichItems(mapExport(data, null).items, data, context(data), vendor);
    expect(withScale.enriched).toContain("Sneak Attack");
  });

  it("keeps the import flags", async () => {
    const result = await enrich("ranger");
    expect(named(result, "Hunter's Mark").flags["arkanum-importer"]).toMatchObject({
      characterId: "chr_ranger01",
      sourceId: "spell:hunters-mark",
    });
  });
});

describe("save DC fallback", () => {
  const item = (type: string, ability: string[], dc = { calculation: "", formula: "" }) =>
    ({
      name: "Test",
      type,
      system: { activities: { a: { type: "save", name: "Save", save: { ability, dc } } } },
    }) as unknown as Parameters<typeof fillEmptySaves>[0];
  const saveOf = (data: ReturnType<typeof item>) => (data.system["activities"] as any).a.save;

  it("takes Arkanum's save when the export has one", () => {
    const result = item("feat", ["dex"]);
    fillEmptySaves(result, item("feat", ["con"], { calculation: "", formula: "14" }), "str");
    expect(saveOf(result)).toEqual({ ability: ["con"], dc: { calculation: "", formula: "14" } });
  });

  it("gives a spell that names its own ability the spellcasting DC", () => {
    const result = item("spell", ["wis"]);
    fillEmptySaves(result, item("spell", []), "str");
    expect(saveOf(result).dc).toEqual({ calculation: "spellcasting", formula: "" });
  });

  it("falls back when a spell's ability is only dnd5e's default", () => {
    expect(() => fillEmptySaves(item("spell", ["str"]), item("spell", []), "str")).toThrow(/save DC/);
  });

  it("falls back for a non-spell with no save in the export", () => {
    expect(() => fillEmptySaves(item("feat", ["wis"]), item("feat", []), "str")).toThrow(/save DC/);
  });

  it("leaves a save that already has a DC alone", () => {
    const result = item("feat", ["wis"], { calculation: "spellcasting", formula: "" });
    fillEmptySaves(result, item("feat", []), "str");
    expect(saveOf(result).dc.calculation).toBe("spellcasting");
  });
});
