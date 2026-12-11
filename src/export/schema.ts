import { z } from "zod";

export const EXPORT_SCHEMA_VERSION = 1;

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export const abilitySchema = z.enum(ABILITIES);
export type Ability = z.infer<typeof abilitySchema>;

const SKILLS = [
  "acr",
  "ani",
  "arc",
  "ath",
  "dec",
  "his",
  "ins",
  "itm",
  "inv",
  "med",
  "nat",
  "prc",
  "prf",
  "per",
  "rel",
  "slt",
  "ste",
  "sur",
] as const;
export const skillSchema = z.enum(SKILLS);
export type Skill = z.infer<typeof skillSchema>;

const proficiencyLevelSchema = z.union([z.literal(0), z.literal(0.5), z.literal(1), z.literal(2)]);

const shortText = z.string().max(200);
const identifier = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(80);
const formula = z.string().max(200);

const damagePartSchema = z.object({
  number: z.number().int().min(0).nullable(),
  denomination: z.number().int().min(0).nullable(),
  bonus: formula.default(""),
  types: z.array(shortText).max(10),
  scaling: z
    .object({
      mode: z.enum(["whole", "half", ""]),
      number: z.number().int().min(0).default(1),
    })
    .optional(),
});
export type DamagePart = z.infer<typeof damagePartSchema>;

const activationSchema = z.object({
  type: z.enum(["action", "bonus", "reaction", "minute", "hour", "day", "special", "legendary", ""]),
  value: z.number().int().min(0).nullable().default(null),
  condition: shortText.default(""),
});

const rangeSchema = z.object({
  value: z.number().int().min(0).nullable().default(null),
  long: z.number().int().min(0).nullable().default(null),
  units: z.enum(["ft", "mi", "self", "touch", "spec", "any", ""]),
  special: shortText.default(""),
});

const targetSchema = z.object({
  template: z
    .object({
      type: z.enum(["sphere", "cone", "cube", "cylinder", "line", "radius", "square", "wall"]),
      size: z.number().min(0),
      width: z.number().min(0).nullable().default(null),
      height: z.number().min(0).nullable().default(null),
      units: z.enum(["ft", "mi"]).default("ft"),
    })
    .optional(),
  affects: z
    .object({
      type: z.enum(["creature", "ally", "enemy", "object", "space", "self", ""]),
      count: z.number().int().min(0).nullable().default(null),
      choice: z.boolean().default(false),
    })
    .optional(),
});

const durationSchema = z.object({
  value: z.number().int().min(0).nullable().default(null),
  units: z.enum([
    "inst",
    "turn",
    "round",
    "minute",
    "hour",
    "day",
    "month",
    "year",
    "perm",
    "spec",
    "disp",
    "dstr",
    "ucr",
    "",
  ]),
  concentration: z.boolean().default(false),
});

const usesSchema = z.object({
  max: formula,
  recovery: z
    .array(
      z.object({
        period: z.enum(["sr", "lr", "day", "dawn", "dusk", "turnStart", "turnEnd", "turn", "initiative"]),
        type: z.enum(["recoverAll", "formula", "loseAll"]).default("recoverAll"),
        formula: formula.default(""),
      }),
    )
    .max(5)
    .default([]),
});

const attackMechanicSchema = z.object({
  kind: z.literal("attack"),
  name: shortText.default(""),
  attackType: z.enum(["melee", "ranged"]),
  classification: z.enum(["weapon", "spell", "unarmed"]),
  ability: z.union([abilitySchema, z.literal("spellcasting"), z.literal("")]).default(""),
  bonus: formula.default(""),
  damage: z.array(damagePartSchema).max(10).default([]),
  includeBaseDamage: z.boolean().default(true),
});

const saveMechanicSchema = z.object({
  kind: z.literal("save"),
  name: shortText.default(""),
  abilities: z.array(abilitySchema).min(1).max(6),
  dc: z.object({
    calculation: z.union([abilitySchema, z.literal("spellcasting"), z.literal("flat")]),
    value: z.number().int().min(0).nullable().default(null),
  }),
  onSave: z.enum(["half", "none", "full"]).default("half"),
  damage: z.array(damagePartSchema).max(10).default([]),
});

const healMechanicSchema = z.object({
  kind: z.literal("heal"),
  name: shortText.default(""),
  healing: damagePartSchema,
});

const damageMechanicSchema = z.object({
  kind: z.literal("damage"),
  name: shortText.default(""),
  damage: z.array(damagePartSchema).min(1).max(10),
});

const utilityMechanicSchema = z.object({
  kind: z.literal("utility"),
  name: shortText.default(""),
  roll: z.object({ formula, name: shortText.default("") }).optional(),
});

export const mechanicSchema = z.discriminatedUnion("kind", [
  attackMechanicSchema,
  saveMechanicSchema,
  healMechanicSchema,
  damageMechanicSchema,
  utilityMechanicSchema,
]);
export type Mechanic = z.infer<typeof mechanicSchema>;

const itemBaseSchema = z.object({
  sourceId: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  localName: z.string().max(200).optional(),
  identifier: identifier.optional(),
  description: z.string().max(100_000).default(""),
  source: z
    .object({ book: shortText.default(""), page: shortText.default("") })
    .default({ book: "", page: "" }),
  activation: activationSchema.optional(),
  range: rangeSchema.optional(),
  target: targetSchema.optional(),
  duration: durationSchema.optional(),
  uses: usesSchema.optional(),
  mechanics: z.array(mechanicSchema).max(20).default([]),
});

const physicalSchema = z.object({
  quantity: z.number().int().min(0).default(1),
  weight: z.number().min(0).default(0),
  price: z
    .object({ value: z.number().min(0), denomination: z.enum(["pp", "gp", "ep", "sp", "cp"]) })
    .optional(),
  equipped: z.boolean().default(false),
  attunement: z.enum(["required", "optional", ""]).default(""),
  attuned: z.boolean().default(false),
  rarity: z.enum(["common", "uncommon", "rare", "veryRare", "legendary", "artifact", ""]).default(""),
  magical: z.boolean().default(false),
});

export const spellItemSchema = itemBaseSchema.extend({
  kind: z.literal("spell"),
  level: z.number().int().min(0).max(9),
  school: z.enum(["abj", "con", "div", "enc", "evo", "ill", "nec", "trs"]),
  components: z.object({
    vocal: z.boolean(),
    somatic: z.boolean(),
    material: z.boolean(),
    materials: shortText.default(""),
    cost: z.number().min(0).default(0),
    consumed: z.boolean().default(false),
  }),
  ritual: z.boolean().default(false),
  method: z.enum(["spell", "pact", "innate", "atwill", "ritual"]).default("spell"),
  prepared: z.enum(["unprepared", "prepared", "always"]).default("prepared"),
  ability: z.union([abilitySchema, z.literal("")]).default(""),
  sourceClass: identifier.optional(),
  higherLevels: z.object({ damage: z.array(damagePartSchema).max(10).default([]) }).optional(),
});

export const weaponItemSchema = itemBaseSchema.extend(physicalSchema.shape).extend({
  kind: z.literal("weapon"),
  weaponType: z.enum(["simpleM", "simpleR", "martialM", "martialR", "natural", "improv"]),
  baseItem: identifier.optional(),
  damage: damagePartSchema.extend({}).nullable(),
  versatile: damagePartSchema.nullable().default(null),
  properties: z.array(shortText).max(20).default([]),
  mastery: identifier.optional(),
  magicalBonus: z.number().int().min(0).max(10).default(0),
  reach: z.number().int().min(0).nullable().default(null),
});

export const equipmentItemSchema = itemBaseSchema.extend(physicalSchema.shape).extend({
  kind: z.literal("equipment"),
  equipmentType: z.enum([
    "light",
    "medium",
    "heavy",
    "shield",
    "clothing",
    "trinket",
    "ring",
    "rod",
    "wand",
    "wondrous",
  ]),
  baseItem: identifier.optional(),
  armor: z
    .object({
      value: z.number().int().min(0),
      dexCap: z.number().int().min(0).nullable().default(null),
      strength: z.number().int().min(0).nullable().default(null),
      stealthDisadvantage: z.boolean().default(false),
      magicalBonus: z.number().int().min(0).max(10).default(0),
    })
    .optional(),
});

export const gearItemSchema = itemBaseSchema.extend(physicalSchema.shape).extend({
  kind: z.enum(["consumable", "tool", "loot", "container"]),
  subtype: shortText.default(""),
  baseItem: identifier.optional(),
});

export const featureItemSchema = itemBaseSchema.extend({
  kind: z.literal("feature"),
  origin: z.enum(["class", "subclass", "species", "background", "feat", "other"]),
  originIdentifier: identifier.optional(),
  level: z.number().int().min(0).max(20).optional(),
  requirements: shortText.default(""),
  featCategory: z.enum(["origin", "general", "fightingStyle", "epicBoon", ""]).default(""),
});

export const exportItemSchema = z.discriminatedUnion("kind", [
  spellItemSchema,
  weaponItemSchema,
  equipmentItemSchema,
  gearItemSchema,
  featureItemSchema,
]);
export type ExportItem = z.infer<typeof exportItemSchema>;
export type SpellItem = z.infer<typeof spellItemSchema>;
export type WeaponItem = z.infer<typeof weaponItemSchema>;
export type EquipmentItem = z.infer<typeof equipmentItemSchema>;
export type GearItem = z.infer<typeof gearItemSchema>;
export type FeatureItem = z.infer<typeof featureItemSchema>;

const scaleValueSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("dice"),
    number: z.number().int().min(1).nullable().default(null),
    faces: z.number().int().min(2).max(100),
  }),
  z.object({ type: z.literal("number"), value: z.number() }),
  z.object({ type: z.literal("string"), value: shortText }),
  z.object({
    type: z.literal("distance"),
    value: z.number().min(0),
    units: z.enum(["ft", "mi", "m", "km"]).default("ft"),
  }),
]);
export type ScaleValue = z.infer<typeof scaleValueSchema>;

const scaleValuesSchema = z
  .record(identifier, scaleValueSchema)
  .refine((values) => Object.keys(values).length <= 40, "at most 40 scale values")
  .default({});

const classSchema = z.object({
  sourceId: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  identifier,
  level: z.number().int().min(1).max(20),
  hitDie: z.enum(["d6", "d8", "d10", "d12"]),
  hitDiceSpent: z.number().int().min(0).default(0),
  scaleValues: scaleValuesSchema,
  spellcasting: z
    .object({
      progression: z.enum(["none", "full", "half", "third", "pact", "artificer"]),
      ability: z.union([abilitySchema, z.literal("")]),
    })
    .optional(),
  subclass: z
    .object({
      sourceId: z.string().min(1).max(120),
      name: z.string().min(1).max(200),
      identifier,
      scaleValues: scaleValuesSchema,
      spellcasting: z
        .object({
          progression: z.enum(["none", "full", "half", "third", "pact", "artificer"]),
          ability: z.union([abilitySchema, z.literal("")]),
        })
        .optional(),
    })
    .optional(),
  description: z.string().max(100_000).default(""),
});
export type ExportClass = z.infer<typeof classSchema>;

const originSchema = z.object({
  sourceId: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  identifier,
  scaleValues: scaleValuesSchema,
  description: z.string().max(100_000).default(""),
});

const traitListSchema = z.array(shortText).max(60).default([]);

export const characterExportSchema = z.object({
  schemaVersion: z.literal(EXPORT_SCHEMA_VERSION),
  source: z.object({
    app: z.literal("arkanum"),
    characterId: z.string().min(1).max(120),
    updatedAt: z.string().datetime(),
    url: z.string().url().optional(),
    language: z.string().min(2).max(16).default("en"),
  }),
  rules: z.literal("2024"),
  character: z.object({
    name: z.string().min(1).max(200),
    portrait: z.string().max(2_000_000).nullable().default(null),
    abilities: z.record(
      abilitySchema,
      z.object({ score: z.number().int().min(1).max(30), saveProficient: z.boolean() }),
    ),
    skills: z.partialRecord(skillSchema, proficiencyLevelSchema).default({}),
    hp: z.object({ max: z.number().int().min(1) }),
    initiativeBonus: z.number().int().default(0),
    ac: z.object({
      calc: z.enum([
        "default",
        "natural",
        "flat",
        "unarmoredMonk",
        "unarmoredBarb",
        "draconic",
        "mage",
        "custom",
      ]),
      flat: z.number().int().min(0).nullable().default(null),
      formula: formula.default(""),
    }),
    movement: z.object({
      walk: z.number().int().min(0),
      fly: z.number().int().min(0).default(0),
      swim: z.number().int().min(0).default(0),
      climb: z.number().int().min(0).default(0),
      burrow: z.number().int().min(0).default(0),
      hover: z.boolean().default(false),
    }),
    senses: z
      .object({
        darkvision: z.number().int().min(0).default(0),
        blindsight: z.number().int().min(0).default(0),
        tremorsense: z.number().int().min(0).default(0),
        truesight: z.number().int().min(0).default(0),
      })
      .default({ darkvision: 0, blindsight: 0, tremorsense: 0, truesight: 0 }),
    size: z.enum(["tiny", "sm", "med", "lg", "huge", "grg"]).default("med"),
    creatureType: shortText.default("humanoid"),
    languages: traitListSchema,
    weaponProficiencies: traitListSchema,
    weaponMasteries: traitListSchema,
    armorProficiencies: traitListSchema,
    tools: z.partialRecord(z.string().max(40), proficiencyLevelSchema).default({}),
    resistances: traitListSchema,
    immunities: traitListSchema,
    vulnerabilities: traitListSchema,
    conditionImmunities: traitListSchema,
    currency: z
      .object({
        pp: z.number().int().min(0).default(0),
        gp: z.number().int().min(0).default(0),
        ep: z.number().int().min(0).default(0),
        sp: z.number().int().min(0).default(0),
        cp: z.number().int().min(0).default(0),
      })
      .default({ pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }),
    details: z
      .object({
        alignment: shortText.default(""),
        biography: z.string().max(100_000).default(""),
        appearance: z.string().max(10_000).default(""),
        age: shortText.default(""),
        height: shortText.default(""),
        weight: shortText.default(""),
        eyes: shortText.default(""),
        hair: shortText.default(""),
        skin: shortText.default(""),
        gender: shortText.default(""),
        faith: shortText.default(""),
        xp: z.number().int().min(0).default(0),
      })
      .default({
        alignment: "",
        biography: "",
        appearance: "",
        age: "",
        height: "",
        weight: "",
        eyes: "",
        hair: "",
        skin: "",
        gender: "",
        faith: "",
        xp: 0,
      }),
  }),
  classes: z.array(classSchema).min(1).max(12),
  species: originSchema.nullable(),
  background: originSchema.nullable(),
  items: z.array(exportItemSchema).max(2000),
});
export type CharacterExport = z.infer<typeof characterExportSchema>;

export const characterListSchema = z.object({
  characters: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        name: z.string().max(200),
        level: z.number().int().min(0).max(20),
        classes: z.string().max(200),
        portrait: z.string().max(2_000_000).nullable().default(null),
        updatedAt: z.string().datetime(),
      }),
    )
    .max(500),
});
export type CharacterList = z.infer<typeof characterListSchema>;

export type ParsedExport =
  | { ok: true; value: CharacterExport }
  | { ok: false; reason: "unsupportedVersion"; version: unknown }
  | { ok: false; reason: "invalid"; issues: string[] };

export function parseCharacterExport(input: unknown): ParsedExport {
  const version = (input as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (version !== EXPORT_SCHEMA_VERSION) return { ok: false, reason: "unsupportedVersion", version };
  const result = characterExportSchema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  return {
    ok: false,
    reason: "invalid",
    issues: result.error.issues.slice(0, 20).map((issue) => `${issue.path.join(".")}: ${issue.message}`),
  };
}
