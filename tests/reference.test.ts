import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { parseCharacterExport, type CharacterExport } from "../src/export/schema.js";
import { mapExport } from "../src/mapper/index.js";

function fixture(name: string): CharacterExport {
  const parsed = parseCharacterExport(
    JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")),
  );
  if (!parsed.ok) throw new Error(JSON.stringify(parsed));
  return parsed.value;
}

function reference(name: string): any {
  return parse(readFileSync(new URL(`./reference/${name}.yml`, import.meta.url), "utf8"));
}

function firstActivity(system: any): any {
  return Object.values(system.activities)[0];
}

function mapped(fixtureName: string, itemName: string): any {
  const item = mapExport(fixture(fixtureName), null).items.find((entry) => entry.name === itemName);
  if (!item) throw new Error(itemName);
  return item;
}

const ACTIVITY_FIELDS = [
  "type",
  "activation.type",
  "consumption.scaling.allowed",
  "consumption.spellSlot",
  "duration.units",
  "attack.type.value",
  "damage.includeBase",
  "damage.onSave",
  "save.dc.calculation",
] as const;

function pick(activity: any): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const path of ACTIVITY_FIELDS) {
    const value = path.split(".").reduce((node, key) => node?.[key], activity);
    if (value !== undefined) picked[path] = value;
  }
  picked["consumption.spellSlot"] ??= true;
  return picked;
}

function damage(parts: any[] | undefined): unknown[] {
  return (parts ?? []).map((part) => ({
    number: Number(part.number),
    denomination: Number(part.denomination),
    types: [...part.types],
    scaling: part.scaling?.mode ?? "",
  }));
}

describe("activities match dnd5e 6.1.2's own documents", () => {
  it("Fireball", () => {
    const ours = firstActivity(mapped("wizard", "Fireball").system);
    const theirs = firstActivity(reference("fireball").system);
    expect(pick(ours)).toEqual(pick(theirs));
    expect(ours.save.ability).toEqual([theirs.save.ability].flat());
    expect(damage(ours.damage.parts)).toEqual(damage(theirs.damage.parts));
  });

  it("Fire Bolt", () => {
    const ours = firstActivity(mapped("wizard", "Fire Bolt").system);
    const theirs = firstActivity(reference("fire-bolt").system);
    expect({ ...pick(ours), "attack.type.value": ours.attack.type.value }).toEqual(pick(theirs));
    expect(damage(ours.damage.parts)).toEqual(damage(theirs.damage.parts));
  });

  it("Longsword", () => {
    const ours = mapped("fighter", "Longsword");
    const theirs = reference("longsword");
    expect(pick(firstActivity(ours.system))).toEqual(pick(firstActivity(theirs.system)));
    expect(firstActivity(ours.system).attack.type).toEqual(firstActivity(theirs.system).attack.type);
    expect(ours.system.type).toEqual(theirs.system.type);
  });

  it("Second Wind", () => {
    const ours = mapped("fighter", "Second Wind");
    const theirs = reference("second-wind");
    const [oursActivity, theirsActivity] = [firstActivity(ours.system), firstActivity(theirs.system)];
    expect(pick(oursActivity)).toEqual(pick(theirsActivity));
    expect(oursActivity.consumption.targets.map((target: any) => [target.type, target.value])).toEqual(
      theirsActivity.consumption.targets.map((target: any) => [target.type, target.value]),
    );
    expect(oursActivity.healing.types).toEqual(theirsActivity.healing.types);
    expect(ours.system.uses.recovery).toEqual(theirs.system.uses.recovery);
    expect(ours.system.type.value).toBe(theirs.system.type.value);
  });
});
