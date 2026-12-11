import { readFileSync } from "node:fs";
import { parseCharacterExport, type CharacterExport } from "../src/export/schema.js";
import { mapExport, planUpdate, type ExistingItem } from "../src/mapper/index.js";
import { MODULE_ID } from "../src/mapper/foundry-data.js";
import { scaleKeys } from "../src/mapper/actor.js";

function fixture(name: string): CharacterExport {
  const parsed = parseCharacterExport(
    JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")),
  );
  if (!parsed.ok) throw new Error(JSON.stringify(parsed));
  return parsed.value;
}

function item(mapped: ReturnType<typeof mapExport>, name: string) {
  const found = mapped.items.find((entry) => entry.name === name);
  if (!found) throw new Error(`no item ${name}`);
  return found;
}

function activities(entry: { system: Record<string, unknown> }) {
  return Object.values(entry.system.activities as Record<string, Record<string, any>>);
}

describe("parseCharacterExport", () => {
  it("refuses another schema version", () => {
    expect(parseCharacterExport({ schemaVersion: 2 })).toEqual({
      ok: false,
      reason: "unsupportedVersion",
      version: 2,
    });
  });

  it("lists the invalid paths", () => {
    const data = JSON.parse(readFileSync(new URL("./fixtures/fighter.json", import.meta.url), "utf8"));
    data.character.hp.max = 0;
    const parsed = parseCharacterExport(data);
    expect(parsed.ok).toBe(false);
    expect(parsed.ok === false && parsed.reason === "invalid" && parsed.issues[0]).toMatch(
      /^character\.hp\.max/,
    );
  });
});

describe("actor", () => {
  const mapped = mapExport(fixture("wizard"), "arkanum-importer/portraits/chr_wizard01.webp");
  const system = mapped.actor.system as Record<string, any>;

  it("writes final ability scores and save proficiencies", () => {
    expect(system.abilities.int).toEqual({ value: 18, proficient: 1 });
    expect(system.abilities.str).toEqual({ value: 8, proficient: 0 });
  });

  it("writes skill proficiency and expertise", () => {
    expect(system.skills.inv).toEqual({ value: 2 });
    expect(system.skills.arc).toEqual({ value: 1 });
  });

  it("overrides hit point maximum and never writes current hit points", () => {
    expect(system.attributes.hp).toEqual({ max: 32 });
  });

  it("uses dnd5e 6 movement speeds and sense ranges", () => {
    expect(system.attributes.movement.speeds.walk).toBe("30");
    expect(system.attributes.senses.ranges.darkvision).toBe(60);
  });

  it("sets the spellcasting ability and the portrait on actor and token", () => {
    expect(system.attributes.spellcasting).toBe("int");
    expect(mapped.actor.img).toBe("arkanum-importer/portraits/chr_wizard01.webp");
    expect((mapped.actor.prototypeToken.texture as { src: string }).src).toBe(mapped.actor.img);
  });
});

describe("classes and origins", () => {
  it("creates class and subclass items with no advancements but scale values", () => {
    const mapped = mapExport(fixture("multiclass"), null);
    const classes = mapped.items.filter((entry) => entry.type === "class");
    expect(classes.map((entry) => [entry.name, entry.system.levels])).toEqual([
      ["Fighter", 2],
      ["Wizard", 3],
    ]);
    const subclass = item(mapped, "Abjurer");
    expect(subclass.system).toMatchObject({ classIdentifier: "wizard", advancement: {} });
    expect(
      mapped.items.every(
        (entry) =>
          !("advancement" in entry.system) || Object.keys(entry.system.advancement as object).length === 0,
      ),
    ).toBe(true);
    expect((item(mapped, "Wizard").system.spellcasting as { progression: string }).progression).toBe("full");
  });

  it("turns scale values into dnd5e ScaleValue advancements", () => {
    const data = fixture("multiclass");
    data.classes[0]!.scaleValues = {
      "second-wind": { type: "number", value: 2 },
      die: { type: "dice", number: null, faces: 8 },
    };
    const advancements = Object.values(
      item(mapExport(data, null), "Fighter").system.advancement as Record<string, any>,
    );
    expect(advancements).toEqual([
      expect.objectContaining({
        type: "ScaleValue",
        configuration: expect.objectContaining({
          identifier: "second-wind",
          type: "number",
          scale: { "1": { value: 2 } },
        }),
      }),
      expect.objectContaining({
        configuration: expect.objectContaining({
          identifier: "die",
          type: "dice",
          scale: { "1": { number: null, faces: 8 } },
        }),
      }),
    ]);
    expect(scaleKeys(data)).toEqual(new Set(["fighter.second-wind", "fighter.die"]));
  });

  it("adds species and background items", () => {
    const mapped = mapExport(fixture("multiclass"), null);
    expect(item(mapped, "Human").type).toBe("race");
    expect(item(mapped, "Soldier").type).toBe("background");
  });
});

describe("spells", () => {
  const mapped = mapExport(fixture("wizard"), null);

  it("Fireball: save, sphere, 8d6 fire, slot scaling", () => {
    const fireball = item(mapped, "Fireball");
    expect(fireball.system).toMatchObject({
      level: 3,
      school: "evo",
      method: "spell",
      prepared: 1,
      sourceItem: "class:wizard",
      target: { template: { type: "sphere", size: "20", units: "ft" } },
      range: { value: "150", units: "ft" },
    });
    const [save] = activities(fireball);
    expect(save.type).toBe("save");
    expect(save.save).toEqual({ ability: ["dex"], dc: { calculation: "spellcasting", formula: "" } });
    expect(save.damage.onSave).toBe("half");
    expect(save.damage.parts[0]).toMatchObject({
      number: 8,
      denomination: 6,
      types: ["fire"],
      scaling: { mode: "whole", number: 1 },
    });
    expect(save.consumption).toMatchObject({ spellSlot: true, scaling: { allowed: false } });
  });

  it("Fire Bolt: ranged spell attack, always prepared", () => {
    const [attack] = activities(item(mapped, "Fire Bolt"));
    expect(attack.attack.type).toEqual({ value: "ranged", classification: "spell" });
    expect(item(mapped, "Fire Bolt").system.prepared).toBe(2);
  });

  it("keeps the English name and the Czech name in the description", () => {
    const fireball = item(mapped, "Fireball");
    expect(fireball.name).toBe("Fireball");
    expect((fireball.system.description as { value: string }).value).toMatch(
      /^<p><em>Ohnivá koule<\/em><\/p>/,
    );
  });

  it("gives stable ids across imports", () => {
    const again = mapExport(fixture("wizard"), null);
    expect(item(again, "Fireball")._id).toBe(item(mapped, "Fireball")._id);
    expect(Object.keys(item(again, "Fireball").system.activities as object)).toEqual(
      Object.keys(item(mapped, "Fireball").system.activities as object),
    );
    expect(item(mapped, "Fireball")._id).toMatch(/^[A-Za-z0-9]{16}$/);
  });
});

describe("equipment", () => {
  const mapped = mapExport(fixture("fighter"), null);

  it("Longsword: martial melee weapon with a default attack and base damage", () => {
    const longsword = item(mapped, "Longsword");
    expect(longsword.system).toMatchObject({
      type: { value: "martialM", baseItem: "longsword" },
      equipped: true,
      mastery: "sap",
      properties: ["ver"],
      damage: { base: { number: 1, denomination: 8, types: ["slashing"] }, versatile: { denomination: 10 } },
    });
    const [attack] = activities(longsword);
    expect(attack.type).toBe("attack");
    expect(attack.attack.type).toEqual({ value: "melee", classification: "weapon" });
    expect(attack.damage.includeBase).toBe(true);
  });

  it("armour feeds dnd5e's armour class calculation", () => {
    expect(item(mapped, "Chain Mail").system).toMatchObject({
      type: { value: "heavy" },
      armor: { value: 16, dex: 0 },
      strength: 13,
      properties: ["stealthDisadvantage"],
      equipped: true,
    });
    expect((mapped.actor.system as any).attributes.ac.calc).toBe("default");
  });
});

describe("features", () => {
  it("Second Wind: bonus action heal that spends its own uses", () => {
    const secondWind = item(mapExport(fixture("fighter"), null), "Second Wind");
    expect(secondWind.system).toMatchObject({
      type: { value: "class" },
      uses: {
        max: "3",
        recovery: [
          { period: "lr", type: "recoverAll" },
          { period: "sr", type: "formula", formula: "1" },
        ],
      },
    });
    const [heal] = activities(secondWind);
    expect(heal.type).toBe("heal");
    expect(heal.healing).toMatchObject({ number: 1, denomination: 10, bonus: "@classes.fighter.levels" });
    expect(heal.consumption.targets).toEqual([{ type: "itemUses", target: "", value: "1", scaling: {} }]);
  });

  it("a feature with uses but no mechanics gets a utility activity to spend them", () => {
    const [use] = activities(item(mapExport(fixture("wizard"), null), "Arcane Recovery"));
    expect(use.type).toBe("utility");
    expect(use.consumption.targets).toHaveLength(1);
  });

  it("reports text-only features as imported without activities", () => {
    expect(mapExport(fixture("wizard"), null).withoutRules).toEqual(["Library Dreams"]);
  });
});

describe("planUpdate", () => {
  it("replaces imported items, keeps spent uses and user items", () => {
    const data = fixture("fighter");
    const first = mapExport(data, null);
    const secondWind = item(first, "Second Wind");
    const fighterClass = item(first, "Fighter");
    const existing: ExistingItem[] = [
      { ...secondWind, system: { ...secondWind.system, uses: { spent: 2 } } },
      { ...fighterClass, system: { hd: { spent: 1 } } },
      { _id: "userItem00000001", type: "loot", flags: {} },
    ];
    data.classes[0]!.level = 5;
    const plan = planUpdate(mapExport(data, null), existing, "chr_fighter01");
    expect(plan.deleteIds).toEqual([secondWind._id, fighterClass._id]);
    expect(plan.deleteIds).not.toContain("userItem00000001");
    const nextSecondWind = plan.createItems.find((entry) => entry.name === "Second Wind")!;
    expect((nextSecondWind.system.uses as { spent: number }).spent).toBe(2);
    const nextClass = plan.createItems.find((entry) => entry.name === "Fighter")!;
    expect(nextClass.system).toMatchObject({ levels: 5, hd: { spent: 1 } });
    expect(plan.actorUpdate.system).not.toHaveProperty("attributes.hp.value");
    data.character.skills = { ath: 1 };
    const dropped = planUpdate(mapExport(data, null), existing, "chr_fighter01");
    expect((dropped.actorUpdate.system as any).skills.itm).toEqual({ value: 0 });
    data.character.tools = {};
    const noTools = planUpdate(mapExport(data, null), existing, "chr_fighter01", ["smith"]);
    expect((noTools.actorUpdate.system as any).tools.smith).toEqual({ value: 0 });
    expect((plan.actorUpdate.flags[MODULE_ID] as { characterId: string }).characterId).toBe("chr_fighter01");
  });

  it("ignores items imported from another character", () => {
    const mapped = mapExport(fixture("fighter"), null);
    const foreign: ExistingItem = {
      _id: "x".repeat(16),
      type: "feat",
      flags: { [MODULE_ID]: { imported: true, characterId: "other", sourceId: "s" } },
    };
    expect(planUpdate(mapped, [foreign], "chr_fighter01").deleteIds).toEqual([]);
  });
});
