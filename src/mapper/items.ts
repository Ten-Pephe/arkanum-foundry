import type {
  EquipmentItem,
  ExportItem,
  FeatureItem,
  GearItem,
  SpellItem,
  WeaponItem,
} from "../export/schema.js";
import { buildActivities, damagePart, needsUsageActivity, usageActivity } from "./activities.js";
import { importFlags, type FoundryItemData } from "./foundry-data.js";
import { slugify, stableId } from "./ids.js";

const FEATURE_TYPE: Record<FeatureItem["origin"], string> = {
  class: "class",
  subclass: "class",
  species: "race",
  background: "background",
  feat: "feat",
  other: "feat",
};

function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"]/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] ?? char,
  );
}

export function descriptionHtml(item: {
  description: string;
  localName?: string | undefined;
  name: string;
}): string {
  if (!item.localName || item.localName === item.name) return item.description;
  return `<p><em>${escapeHtml(item.localName)}</em></p>${item.description}`;
}

function commonSystem(item: ExportItem): Record<string, unknown> {
  return {
    description: { value: descriptionHtml(item), chat: "" },
    identifier: item.identifier ?? slugify(item.name),
    source: { book: item.source.book, page: item.source.page, custom: "", rules: "2024", license: "" },
    activation: {
      type: item.activation?.type ?? "",
      value: item.activation?.value ?? null,
      condition: item.activation?.condition ?? "",
    },
    range: {
      value: item.range?.value === null || item.range?.value === undefined ? "" : String(item.range.value),
      long: item.range?.long ?? null,
      units: item.range?.units ?? "",
      special: item.range?.special ?? "",
    },
    target: {
      template: {
        type: item.target?.template?.type ?? "",
        size: item.target?.template ? String(item.target.template.size) : "",
        width: item.target?.template?.width ? String(item.target.template.width) : "",
        height: item.target?.template?.height ? String(item.target.template.height) : "",
        units: item.target?.template?.units ?? "ft",
        count: "",
        contiguous: false,
        stationary: false,
      },
      affects: {
        type: item.target?.affects?.type ?? "",
        count: item.target?.affects?.count ? String(item.target.affects.count) : "",
        choice: item.target?.affects?.choice ?? false,
        special: "",
      },
    },
    duration: {
      value:
        item.duration?.value === null || item.duration?.value === undefined
          ? ""
          : String(item.duration.value),
      units: item.duration?.units ?? "",
      special: "",
    },
    uses: {
      spent: 0,
      max: item.uses?.max ?? "",
      recovery: (item.uses?.recovery ?? []).map((entry) =>
        entry.type === "formula" ? { ...entry } : { period: entry.period, type: entry.type },
      ),
    },
    activities: needsUsageActivity(item) ? usageActivity(item) : buildActivities(item),
  };
}

function physicalSystem(item: WeaponItem | EquipmentItem | GearItem): Record<string, unknown> {
  return {
    quantity: item.quantity,
    weight: { value: item.weight, units: "lb" },
    price: item.price ? { ...item.price } : { value: 0, denomination: "gp" },
    rarity: item.rarity,
    equipped: item.equipped,
    attunement: item.attunement,
    attuned: item.attuned,
  };
}

function spellSystem(item: SpellItem): Record<string, unknown> {
  const properties = [
    item.components.vocal && "vocal",
    item.components.somatic && "somatic",
    item.components.material && "material",
    item.duration?.concentration && "concentration",
    item.ritual && "ritual",
  ].filter((property): property is string => typeof property === "string");
  return {
    level: item.level,
    school: item.school,
    properties,
    materials: {
      value: item.components.materials,
      consumed: item.components.consumed,
      cost: item.components.cost,
      supply: 0,
    },
    method: item.method,
    prepared: item.prepared === "always" ? 2 : item.prepared === "prepared" ? 1 : 0,
    ability: item.ability,
    sourceItem: item.sourceClass ? `class:${item.sourceClass}` : "",
  };
}

function weaponSystem(item: WeaponItem): Record<string, unknown> {
  const properties = [...item.properties];
  if (item.magical && !properties.includes("mgc")) properties.push("mgc");
  return {
    type: { value: item.weaponType, baseItem: item.baseItem ?? "" },
    damage: {
      base: item.damage
        ? damagePart(item.damage)
        : damagePart({ number: null, denomination: null, bonus: "", types: [] }),
      versatile: item.versatile
        ? damagePart(item.versatile)
        : damagePart({ number: null, denomination: null, bonus: "", types: [] }),
    },
    magicalBonus: item.magicalBonus ? String(item.magicalBonus) : "",
    mastery: item.mastery ?? "",
    properties,
    proficient: null,
    range: {
      value: item.range?.value ?? null,
      long: item.range?.long ?? null,
      reach: item.reach,
      units: "ft",
    },
  };
}

function equipmentSystem(item: EquipmentItem): Record<string, unknown> {
  const properties: string[] = [];
  if (item.armor?.stealthDisadvantage) properties.push("stealthDisadvantage");
  if (item.magical) properties.push("mgc");
  return {
    type: { value: item.equipmentType, baseItem: item.baseItem ?? "" },
    armor: {
      value: item.armor?.value ?? null,
      magicalBonus: item.armor?.magicalBonus ? String(item.armor.magicalBonus) : "",
      dex: item.armor?.dexCap ?? null,
    },
    strength: item.armor?.strength ?? null,
    proficient: null,
    properties,
  };
}

function gearSystem(item: GearItem): Record<string, unknown> {
  return {
    type: { value: item.subtype, baseItem: item.baseItem ?? "" },
    properties: item.magical ? ["mgc"] : [],
  };
}

function featureSystem(item: FeatureItem): Record<string, unknown> {
  return {
    type: {
      value: FEATURE_TYPE[item.origin],
      subtype: item.origin === "feat" ? item.featCategory : "",
    },
    requirements: item.requirements,
    prerequisites: { level: item.level ?? null, items: [], repeatable: false },
    properties: [],
  };
}

function typeSystem(item: ExportItem): { type: string; system: Record<string, unknown> } {
  switch (item.kind) {
    case "spell":
      return { type: "spell", system: spellSystem(item) };
    case "weapon":
      return { type: "weapon", system: { ...physicalSystem(item), ...weaponSystem(item) } };
    case "equipment":
      return { type: "equipment", system: { ...physicalSystem(item), ...equipmentSystem(item) } };
    case "consumable":
    case "tool":
    case "loot":
    case "container":
      return { type: item.kind, system: { ...physicalSystem(item), ...gearSystem(item) } };
    case "feature":
      return { type: "feat", system: featureSystem(item) };
  }
}

function withDefaultMechanics(item: ExportItem): ExportItem {
  if (item.kind !== "weapon") return item;
  if (item.mechanics.length > 0)
    return { ...item, activation: item.activation ?? { type: "action", value: 1, condition: "" } };
  const ranged = item.weaponType === "simpleR" || item.weaponType === "martialR";
  return {
    ...item,
    activation: item.activation ?? { type: "action", value: 1, condition: "" },
    mechanics: [
      {
        kind: "attack",
        name: "",
        attackType: ranged ? "ranged" : "melee",
        classification: "weapon",
        ability: "",
        bonus: "",
        damage: [],
        includeBaseDamage: true,
      },
    ],
  };
}

export function mapItem(exportItem: ExportItem, characterId: string): FoundryItemData {
  const item = withDefaultMechanics(exportItem);
  const { type, system } = typeSystem(item);
  return {
    _id: stableId(`${characterId}:item:${item.sourceId}`),
    name: item.name,
    type,
    system: { ...commonSystem(item), ...system },
    effects: [],
    flags: importFlags(characterId, item.sourceId),
  };
}

export function hasRules(item: ExportItem): boolean {
  if (item.mechanics.length > 0) return true;
  if (item.uses && item.uses.max !== "") return true;
  return (
    item.kind === "weapon" ||
    item.kind === "equipment" ||
    item.kind === "consumable" ||
    item.kind === "tool" ||
    item.kind === "loot" ||
    item.kind === "container"
  );
}
