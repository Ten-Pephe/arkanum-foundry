import { skillSchema, type CharacterExport, type ExportClass, type ScaleValue } from "../export/schema.js";
import { importFlags, MODULE_ID, type FoundryActorData, type FoundryItemData } from "./foundry-data.js";
import { stableId } from "./ids.js";

const SIZE_GRID: Record<CharacterExport["character"]["size"], number> = {
  tiny: 0.5,
  sm: 1,
  med: 1,
  lg: 2,
  huge: 3,
  grg: 4,
};

function trait(values: readonly string[]): Record<string, unknown> {
  return { value: [...values], custom: "" };
}

function abilities(character: CharacterExport["character"]): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(character.abilities).map(([key, ability]) => [
      key,
      { value: ability.score, proficient: ability.saveProficient ? 1 : 0 },
    ]),
  );
}

function skills(character: CharacterExport["character"]): Record<string, unknown> {
  return Object.fromEntries(skillSchema.options.map((key) => [key, { value: character.skills[key] ?? 0 }]));
}

function tools(character: CharacterExport["character"]): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(character.tools).map(([key, value]) => [key, { value, ability: "" }]),
  );
}

function armorClass(ac: CharacterExport["character"]["ac"]): Record<string, unknown> {
  return {
    calc: ac.calc,
    flat: ac.calc === "flat" || ac.calc === "natural" ? ac.flat : null,
    formula: ac.calc === "custom" ? ac.formula : "",
  };
}

function primarySpellcasting(classes: readonly ExportClass[]): string {
  const caster = [...classes]
    .sort((a, b) => b.level - a.level)
    .find((entry) => (entry.subclass?.spellcasting ?? entry.spellcasting)?.ability);
  return (caster?.subclass?.spellcasting ?? caster?.spellcasting)?.ability ?? "";
}

export function actorSystem(data: CharacterExport): Record<string, unknown> {
  const { character } = data;
  return {
    abilities: abilities(character),
    skills: skills(character),
    tools: tools(character),
    attributes: {
      ac: armorClass(character.ac),
      hp: { max: character.hp.max },
      init: { ability: "", bonus: character.initiativeBonus ? String(character.initiativeBonus) : "" },
      movement: {
        speeds: {
          walk: String(character.movement.walk),
          fly: String(character.movement.fly),
          swim: String(character.movement.swim),
          climb: String(character.movement.climb),
          burrow: String(character.movement.burrow),
        },
        units: "ft",
        hover: character.movement.hover,
      },
      senses: {
        ranges: {
          darkvision: character.senses.darkvision || null,
          blindsight: character.senses.blindsight || null,
          tremorsense: character.senses.tremorsense || null,
          truesight: character.senses.truesight || null,
        },
        units: "ft",
        special: "",
      },
      spellcasting: primarySpellcasting(data.classes),
    },
    details: {
      alignment: character.details.alignment,
      biography: { value: character.details.biography, public: "" },
      appearance: character.details.appearance,
      age: character.details.age,
      height: character.details.height,
      weight: character.details.weight,
      eyes: character.details.eyes,
      hair: character.details.hair,
      skin: character.details.skin,
      gender: character.details.gender,
      faith: character.details.faith,
      xp: { value: character.details.xp },
      type: { value: character.creatureType, subtype: "", swarm: "", custom: "" },
    },
    traits: {
      size: character.size,
      languages: trait(character.languages),
      weaponProf: {
        ...trait(character.weaponProficiencies),
        mastery: { value: [...character.weaponMasteries], bonus: [] },
      },
      armorProf: trait(character.armorProficiencies),
      dr: trait(character.resistances),
      di: trait(character.immunities),
      dv: trait(character.vulnerabilities),
      ci: trait(character.conditionImmunities),
    },
    currency: { ...character.currency },
  };
}

export function mapActor(data: CharacterExport, portraitPath: string | null): FoundryActorData {
  const grid = SIZE_GRID[data.character.size];
  const img = portraitPath ?? undefined;
  return {
    name: data.character.name,
    type: "character",
    ...(img ? { img } : {}),
    system: actorSystem(data),
    prototypeToken: {
      name: data.character.name,
      actorLink: true,
      disposition: 1,
      width: grid,
      height: grid,
      ...(img ? { texture: { src: img } } : {}),
      sight: {
        enabled: true,
        range: data.character.senses.darkvision || 0,
        visionMode: data.character.senses.darkvision ? "darkvision" : "basic",
      },
    },
    flags: {
      [MODULE_ID]: { characterId: data.source.characterId, imported: true, updatedAt: data.source.updatedAt },
    },
  };
}

function spellcasting(value: ExportClass["spellcasting"]): Record<string, unknown> {
  return {
    progression: value?.progression ?? "none",
    ability: value?.ability ?? "",
    preparation: { formula: "" },
  };
}

function scaleEntry(value: ScaleValue): Record<string, unknown> {
  switch (value.type) {
    case "dice":
      return { number: value.number, faces: value.faces };
    case "distance":
    case "number":
    case "string":
      return { value: value.value };
  }
}

export function scaleAdvancements(
  owner: string,
  values: Record<string, ScaleValue>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(values).map(([identifier, value]) => {
      const id = stableId(`${owner}:scale:${identifier}`);
      return [
        id,
        {
          _id: id,
          type: "ScaleValue",
          configuration: {
            identifier,
            type: value.type,
            distance: { units: value.type === "distance" ? value.units : "" },
            scale: { "1": scaleEntry(value) },
          },
          value: {},
          hint: "",
          flags: {},
        },
      ];
    }),
  );
}

export function scaleKeys(data: CharacterExport): Set<string> {
  const owners = [
    ...data.classes.flatMap((entry) => [entry, ...(entry.subclass ? [entry.subclass] : [])]),
    ...(data.species ? [data.species] : []),
    ...(data.background ? [data.background] : []),
  ];
  return new Set(
    owners.flatMap((owner) => Object.keys(owner.scaleValues).map((key) => `${owner.identifier}.${key}`)),
  );
}

export function mapClasses(data: CharacterExport): FoundryItemData[] {
  const characterId = data.source.characterId;
  return data.classes.flatMap((entry) => {
    const classItem: FoundryItemData = {
      _id: stableId(`${characterId}:class:${entry.sourceId}`),
      name: entry.name,
      type: "class",
      system: {
        identifier: entry.identifier,
        description: { value: entry.description, chat: "" },
        levels: entry.level,
        hd: { denomination: entry.hitDie, spent: entry.hitDiceSpent, additional: "" },
        spellcasting: spellcasting(entry.spellcasting),
        advancement: scaleAdvancements(`${characterId}:${entry.sourceId}`, entry.scaleValues),
        source: { rules: "2024" },
      },
      effects: [],
      flags: importFlags(characterId, entry.sourceId),
    };
    if (!entry.subclass) return [classItem];
    const subclass: FoundryItemData = {
      _id: stableId(`${characterId}:subclass:${entry.subclass.sourceId}`),
      name: entry.subclass.name,
      type: "subclass",
      system: {
        identifier: entry.subclass.identifier,
        classIdentifier: entry.identifier,
        spellcasting: spellcasting(entry.subclass.spellcasting),
        advancement: scaleAdvancements(
          `${characterId}:${entry.subclass.sourceId}`,
          entry.subclass.scaleValues,
        ),
        source: { rules: "2024" },
      },
      effects: [],
      flags: importFlags(characterId, entry.subclass.sourceId),
    };
    return [classItem, subclass];
  });
}

export function mapOrigins(data: CharacterExport): FoundryItemData[] {
  const characterId = data.source.characterId;
  const items: FoundryItemData[] = [];
  if (data.species) {
    items.push({
      _id: stableId(`${characterId}:species:${data.species.sourceId}`),
      name: data.species.name,
      type: "race",
      system: {
        identifier: data.species.identifier,
        description: { value: data.species.description, chat: "" },
        advancement: scaleAdvancements(`${characterId}:${data.species.sourceId}`, data.species.scaleValues),
        movement: { speeds: { walk: String(data.character.movement.walk) }, units: "ft" },
        senses: { ranges: { darkvision: data.character.senses.darkvision || null }, units: "ft" },
        type: { value: data.character.creatureType },
        source: { rules: "2024" },
      },
      effects: [],
      flags: importFlags(characterId, data.species.sourceId),
    });
  }
  if (data.background) {
    items.push({
      _id: stableId(`${characterId}:background:${data.background.sourceId}`),
      name: data.background.name,
      type: "background",
      system: {
        identifier: data.background.identifier,
        description: { value: data.background.description, chat: "" },
        advancement: scaleAdvancements(
          `${characterId}:${data.background.sourceId}`,
          data.background.scaleValues,
        ),
        source: { rules: "2024" },
      },
      effects: [],
      flags: importFlags(characterId, data.background.sourceId),
    });
  }
  return items;
}
