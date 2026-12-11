const damage = (critical: boolean) => ({
  critical: { allow: critical, bonus: "" },
  includeBase: true,
  onSave: "half",
  parts: [],
});

const TYPE_FIELDS: Record<string, () => Record<string, unknown>> = {
  attack: () => ({
    attack: {
      ability: "",
      bonus: "",
      critical: { threshold: null },
      flat: false,
      type: { value: "", classification: "" },
    },
    damage: damage(true),
  }),
  save: () => ({ damage: damage(false), save: { ability: [], dc: { calculation: "initial", formula: "" } } }),
  damage: () => ({ damage: damage(false) }),
  heal: () => ({
    healing: {
      number: null,
      denomination: null,
      bonus: "",
      types: [],
      custom: { enabled: false, formula: "" },
      scaling: { mode: "", number: null, formula: "" },
    },
  }),
  utility: () => ({ roll: { formula: "", name: "", prompt: false, visible: false } }),
  check: () => ({ check: { ability: "", associated: [], dc: { calculation: "", formula: "" } } }),
  cast: () => ({ spell: { uuid: null, properties: [], challenge: {}, level: null, spellbook: true } }),
  enchant: () => ({
    enchant: { self: false },
    restrictions: { allowMagical: false, type: "", categories: [], properties: [] },
  }),
  summon: () => ({
    profiles: [],
    summon: { mode: "", prompt: true },
    bonuses: {},
    creatureSizes: [],
    creatureTypes: [],
    match: {},
  }),
  forward: () => ({ activity: { id: "" } }),
  transform: () => ({ profiles: [], transform: { mode: "cr", preset: "" }, settings: null }),
  teleport: () => ({ teleport: { value: "", units: "ft" } }),
};

function baseFields(): Record<string, unknown> {
  return {
    img: null,
    sort: 0,
    activation: { type: "action", value: null, condition: "", override: false },
    consumption: { targets: [], scaling: { allowed: false, max: "" }, spellSlot: true },
    description: { chatFlavor: "" },
    duration: { concentration: false, value: "", units: "inst", special: "", override: false },
    effects: [],
    range: { units: "self", special: "", override: false },
    target: {
      template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
      affects: { count: "", type: "", choice: false, special: "" },
      prompt: true,
      override: false,
    },
    uses: { spent: 0, max: "", recovery: [] },
  };
}

function activityClass(type: string) {
  return class {
    source: Record<string, unknown>;
    constructor(data: Record<string, unknown>) {
      this.source = { ...baseFields(), ...TYPE_FIELDS[type]!(), ...data };
    }
    toObject() {
      return structuredClone(this.source);
    }
  };
}

(globalThis as any).CONFIG.DND5E.activityTypes = Object.fromEntries(
  Object.keys(TYPE_FIELDS).map((type) => [type, { documentClass: activityClass(type) }]),
);

(globalThis as any).CONFIG.DND5E.abilities = Object.fromEntries(
  ["str", "dex", "con", "int", "wis", "cha"].map((key) => [key, { label: key, abbreviation: key }]),
);
(globalThis as any).CONFIG.Dice = { D20Roll: { ADV_MODE: { NORMAL: 0, ADVANTAGE: 1, DISADVANTAGE: -1 } } };
