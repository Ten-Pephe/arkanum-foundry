import type { DamagePart, ExportItem, Mechanic } from "../export/schema.js";
import { stableId } from "./ids.js";

type Activity = Record<string, unknown> & { _id: string; type: string };

export function damagePart(part: DamagePart): Record<string, unknown> {
  return {
    number: part.number,
    denomination: part.denomination,
    bonus: part.bonus,
    types: [...part.types],
    custom: { enabled: false, formula: "" },
    scaling: { mode: part.scaling?.mode ?? "", number: part.scaling?.number ?? 1, formula: "" },
  };
}

function consumption(item: ExportItem, isFirst: boolean): Record<string, unknown> {
  const usesItem = item.uses !== undefined && item.uses.max !== "" && isFirst;
  const leveledSpell = item.kind === "spell" && item.level > 0;
  return {
    targets: usesItem ? [{ type: "itemUses", target: "", value: "1", scaling: {} }] : [],
    scaling: { allowed: leveledSpell, max: "" },
    spellSlot: leveledSpell,
  };
}

function inheritedFields(item: ExportItem, isFirst: boolean): Record<string, unknown> {
  return {
    activation: {
      type: item.activation?.type ?? "",
      value: item.activation?.value ?? null,
      condition: "",
      override: false,
    },
    consumption: consumption(item, isFirst),
    description: { chatFlavor: "" },
    duration: { units: item.duration?.units ?? "inst", concentration: false, override: false },
    effects: [],
    range: { override: false },
    target: {
      prompt: true,
      override: false,
      template: { contiguous: false, units: "ft" },
      affects: { choice: false },
    },
    uses: { spent: 0, max: "", recovery: [] },
  };
}

function attackType(mechanic: Extract<Mechanic, { kind: "attack" }>, item: ExportItem): string {
  if (item.kind === "spell") return "spell";
  return mechanic.classification;
}

function mechanicFields(mechanic: Mechanic, item: ExportItem): Record<string, unknown> {
  switch (mechanic.kind) {
    case "attack":
      return {
        attack: {
          ability: mechanic.ability === "spellcasting" ? "" : mechanic.ability,
          bonus: mechanic.bonus,
          critical: { threshold: null },
          flat: false,
          type: { value: mechanic.attackType, classification: attackType(mechanic, item) },
        },
        damage: {
          critical: { bonus: "" },
          includeBase: mechanic.includeBaseDamage,
          parts: mechanic.damage.map(damagePart),
        },
      };
    case "save":
      return {
        damage: { onSave: mechanic.onSave, parts: mechanic.damage.map(damagePart) },
        save: {
          ability: [...mechanic.abilities],
          dc: {
            calculation: mechanic.dc.calculation === "flat" ? "" : mechanic.dc.calculation,
            formula: mechanic.dc.calculation === "flat" ? String(mechanic.dc.value ?? "") : "",
          },
        },
      };
    case "heal":
      return { healing: damagePart(mechanic.healing) };
    case "damage":
      return { damage: { critical: { allow: false, bonus: "" }, parts: mechanic.damage.map(damagePart) } };
    case "utility":
      return {
        roll: {
          formula: mechanic.roll?.formula ?? "",
          name: mechanic.roll?.name ?? "",
          prompt: false,
          visible: mechanic.roll !== undefined,
        },
      };
  }
}

export function buildActivities(item: ExportItem): Record<string, Activity> {
  const activities: Record<string, Activity> = {};
  item.mechanics.forEach((mechanic, index) => {
    const id = stableId(`${item.sourceId}:activity:${index}`);
    activities[id] = {
      _id: id,
      type: mechanic.kind,
      name: mechanic.name,
      sort: index * 100_000,
      ...inheritedFields(item, index === 0),
      ...mechanicFields(mechanic, item),
    };
  });
  return activities;
}

export function needsUsageActivity(item: ExportItem): boolean {
  return item.mechanics.length === 0 && item.uses !== undefined && item.uses.max !== "";
}

export function usageActivity(item: ExportItem): Record<string, Activity> {
  const id = stableId(`${item.sourceId}:activity:use`);
  return {
    [id]: {
      _id: id,
      type: "utility",
      name: "",
      sort: 0,
      ...inheritedFields(item, true),
      ...mechanicFields({ kind: "utility", name: "" }, item),
    },
  };
}
