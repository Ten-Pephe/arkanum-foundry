import type { CharacterExport, ExportItem } from "../export/schema.js";
import { MODULE_ID, type FoundryItemData } from "../mapper/foundry-data.js";
import type { DdbVendor } from "./runtime.js";

type Activity = Record<string, any> & { _id: string; type: string };

export interface EnrichContext {
  classNames: ReadonlyMap<string, { klass: string; subKlass: string | null }>;
  species: string | null;
  acIsFinal: boolean;
  scaleValues: ReadonlySet<string>;
  midiAutomations: boolean;
  behaviorTypes: ReadonlySet<string> | null;
}

export interface EnrichFailure {
  name: string;
  error: string;
}

export interface EnrichResult {
  items: FoundryItemData[];
  enriched: string[];
  needsDdbImporter: string[];
  failed: EnrichFailure[];
}

const DDB_ONLY_ACTIVITY = /^Unknown Activity Type: /;

const FINAL_AC = new Set(["flat", "natural", "custom"]);

const FINAL_KEYS = [
  /^system\.abilities\.\w+\.(value|proficient)$/,
  /^system\.skills\.\w+\.value$/,
  /^system\.tools\.\w+\.value$/,
  /^system\.attributes\.movement\.(speeds\.\w+|bonus|walk|fly|swim|climb|burrow)$/,
  /^system\.attributes\.senses\./,
  /^system\.attributes\.init\./,
  /^system\.attributes\.hp\./,
  /^system\.traits\.size$/,
  /^system\.bonuses\.(mwak|rwak|msak|rsak)\.(attack|damage)$/,
  /^system\.rolls\.(attack|damage)\.\w+\.bonus$/,
];

const FINAL_AC_KEY = /^system\.attributes\.ac\.(bonus|flat|calc|formula|armor|base|shield|cover)$/;

function titleCase(identifier: string): string {
  return identifier
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function enrichContext(
  data: CharacterExport,
  options: {
    midiAutomations: boolean;
    behaviorTypes: ReadonlySet<string> | null;
    scaleValues?: ReadonlySet<string>;
  },
): EnrichContext {
  const classNames = new Map<string, { klass: string; subKlass: string | null }>();
  for (const entry of data.classes) {
    const klass = titleCase(entry.identifier);
    classNames.set(entry.identifier, { klass, subKlass: entry.subclass?.name ?? null });
    if (entry.subclass) classNames.set(entry.subclass.identifier, { klass, subKlass: entry.subclass.name });
  }
  return {
    classNames,
    species: data.species?.name ?? null,
    acIsFinal: FINAL_AC.has(data.character.ac.calc),
    ...options,
    scaleValues: options.scaleValues ?? new Set(),
  };
}

function enricherClass(item: ExportItem, vendor: DdbVendor): any {
  switch (item.kind) {
    case "spell":
      return vendor.DDBSpellEnricher;
    case "feature":
      switch (item.origin) {
        case "class":
        case "subclass":
          return vendor.DDBClassFeatureEnricher;
        case "species":
          return vendor.DDBSpeciesTraitEnricher;
        case "background":
          return vendor.DDBBackgroundEnricher;
        case "feat":
          return vendor.DDBFeatEnricher;
        case "other":
          return vendor.DDBGenericEnricher;
      }
      return null;
    default:
      return vendor.DDBItemEnricher;
  }
}

function classOf(item: ExportItem, context: EnrichContext): { klass?: string; subKlass?: string } {
  if (item.kind !== "feature" || !item.originIdentifier) return {};
  const names = context.classNames.get(item.originIdentifier);
  if (!names) return {};
  return names.subKlass ? { klass: names.klass, subKlass: names.subKlass } : { klass: names.klass };
}

function createParser(
  data: FoundryItemData,
  item: ExportItem,
  context: EnrichContext,
  enricher: any,
  vendor: DdbVendor,
): any {
  const parser = Object.create(vendor.DDBActivityFactoryMixin.prototype);
  return Object.assign(parser, {
    data,
    name: item.name,
    originalName: item.name,
    is2014: false,
    is2024: true,
    legacy: false,
    isAction: false,
    forceDefaultActionBuild: true,
    ddbDefinition: { name: item.name, isHomebrew: false, snippet: "", description: "" },
    ddbData: null,
    rawCharacter: null,
    ddbCharacter: null,
    useMidiAutomations: context.midiAutomations,
    enricher,
    activityGenerator: vendor.DDBBasicActivity,
    documentType: data.type,
    type: data.type,
    activityTypes: [],
    activities: [],
    additionalActivities: [],
    notifier: null,
    usesOnActivity: false,
    ignoreActivityGeneration: false,
    _multiSaveGenerated: false,
    _checkGenerated: false,
    _inheritedActivityDescriptions: new Set<string>(),
    species: context.species
      ? { fullRaceName: context.species, baseRaceName: context.species, groupName: context.species }
      : null,
    ...classOf(item, context),
  });
}

const CARRIED_FIELDS = [
  "damage",
  "save",
  "healing",
  "attack",
  "roll",
  "activation",
  "consumption",
  "range",
  "target",
  "duration",
  "uses",
];

function retyped(
  parser: any,
  base: Activity | undefined,
  type: string,
  options: Record<string, any>,
): Activity | null {
  const generated = parser.getActivity({ typeOverride: type, name: base?.name || null }, options);
  if (!generated) return null;
  const activity = generated.data as Activity;
  if (!base) return activity;
  for (const field of CARRIED_FIELDS) {
    if (field in activity && field in base && !(field in ((options["data"] as object | undefined) ?? {})))
      activity[field] = base[field];
  }
  activity["sort"] = base["sort"];
  return activity;
}

const filled = (value: unknown): boolean =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== "";

function keepArkanumNumbers(activity: Activity, base: Activity | undefined): void {
  if (!base || base.type !== activity.type) return;
  if (filled(base["damage"]?.parts) && activity["damage"])
    activity["damage"].parts = structuredClone(base["damage"].parts);
  if ((filled(base["healing"]?.number) || filled(base["healing"]?.bonus)) && "healing" in activity) {
    activity["healing"] = structuredClone(base["healing"]);
  }
  if (filled(base["save"]?.ability) && activity["save"]) activity["save"] = structuredClone(base["save"]);
  if (base["attack"] && activity["attack"]) {
    activity["attack"].ability = base["attack"].ability;
    activity["attack"].bonus = base["attack"].bonus;
  }
}

async function applyPrimaryActivities(parser: any, enricher: any): Promise<Activity[]> {
  const system = parser.data.system as { activities?: Record<string, Activity> };
  const activities = system.activities ?? {};
  const hint = enricher.activity as Record<string, any> | null;
  const hintType: string | null = enricher.type ?? hint?.type ?? null;

  if (enricher.stopDefaultActivity || hintType === "none") {
    system.activities = {};
    return Object.values(activities);
  }

  const entries = Object.values(activities);
  const [first, ...rest] = entries;
  const options = { ...(hint?.options ?? {}) };
  let primary = first;
  const needsPrimary = !first && (hint !== null || hintType !== null || parser.data.type === "spell");
  if ((hintType && first && first.type !== hintType) || needsPrimary) {
    primary = retyped(parser, first, hintType ?? "utility", options) ?? first;
  }
  if (!primary) return [];

  const dropRest = (enricher.additionalActivities ?? []).length > 0 && !enricher.keepParsedActivities;
  const ordered = dropRest ? [primary] : [primary, ...rest];
  const snapshots = new Map(ordered.map((activity) => [activity, structuredClone(activity)]));
  const firstSnapshot = first ? structuredClone(first) : undefined;
  const updated: Record<string, Activity> = {};
  for (const [index, activity] of ordered.entries()) {
    const overridden =
      index === 0 || hint?.["primaryOnly"] !== true
        ? ((await enricher.applyActivityOverride(activity)) as Activity)
        : activity;
    keepArkanumNumbers(overridden, index === 0 ? firstSnapshot : snapshots.get(activity));
    updated[overridden._id] = overridden;
  }
  system.activities = updated;
  return dropRest ? rest : [];
}

function dedupeConsumption(result: FoundryItemData): void {
  for (const activity of Object.values((result.system["activities"] ?? {}) as Record<string, Activity>)) {
    const targets = activity["consumption"]?.targets;
    if (!Array.isArray(targets)) continue;
    const seen = new Set<string>();
    activity["consumption"].targets = targets.filter((target: { type?: string; target?: string }) => {
      const key = `${target.type}:${target.target ?? ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
}

function keepArkanumActivitiesWhenNoneLeft(result: FoundryItemData, base: FoundryItemData): void {
  const left = Object.keys((result.system["activities"] ?? {}) as object);
  const original = (base.system["activities"] ?? {}) as Record<string, Activity>;
  if (left.length === 0 && Object.keys(original).length > 0)
    result.system["activities"] = structuredClone(original);
}

function keepArkanumUses(result: FoundryItemData, base: FoundryItemData): void {
  const uses = base.system["uses"] as { max?: string } | undefined;
  if (filled(uses?.max)) result.system["uses"] = structuredClone(uses);
}

function neutralizePassiveEffects(result: FoundryItemData, context: EnrichContext): void {
  const isFinal = (key: string) =>
    FINAL_KEYS.some((pattern) => pattern.test(key)) || (context.acIsFinal && FINAL_AC_KEY.test(key));
  result.effects = result.effects.filter((effect: Record<string, any>) => {
    if (!effect["transfer"] || effect["disabled"]) return true;
    const holder = effect["system"]?.changes ? effect["system"] : effect;
    const changes = (holder.changes ?? []) as { key: string }[];
    const kept = changes.filter((change) => !isFinal(String(change.key)));
    if (kept.length === changes.length) return true;
    holder.changes = kept;
    return kept.length > 0 || (effect["statuses"] ?? []).length > 0;
  });
}

function carryNumbersToAdded(parser: any, before: ReadonlySet<string>, dropped: Activity[]): void {
  const added = Object.values((parser.data.system.activities ?? {}) as Record<string, Activity>).filter(
    (activity) => !before.has(activity._id),
  );
  for (const base of dropped) {
    const sameType = added.filter((activity) => activity.type === base.type);
    if (sameType.length === 1) keepArkanumNumbers(sameType[0]!, base);
  }
}

async function applyEffects(parser: any, enricher: any): Promise<void> {
  if (enricher.clearAutoEffects) parser._clearAutoEffects();
  parser.data.effects ??= [];
  parser.data.effects.push(...(await enricher.createEffects()));
  enricher.createDefaultEffects();
  parser._activityEffectLinking();
  parser._activityBehaviorNaming();
  parser._activityDisplayDefaults();
}

function baseSave(data: FoundryItemData): Activity["save"] | null {
  const activities = Object.values((data.system["activities"] ?? {}) as Record<string, Activity>);
  return (
    activities.find((activity) => activity.type === "save" && filled(activity["save"]?.ability))?.["save"] ??
    null
  );
}

export function fillEmptySaves(result: FoundryItemData, base: FoundryItemData, defaultAbility: string): void {
  const save = baseSave(base);
  for (const activity of Object.values((result.system["activities"] ?? {}) as Record<string, Activity>)) {
    const dc = activity["save"]?.dc;
    if (activity.type !== "save" || !dc || filled(dc.calculation) || filled(dc.formula)) continue;
    if (save) activity["save"] = { ...activity["save"], ability: [...save.ability], dc: { ...save.dc } };
    else if (result.type === "spell" && activity["save"].ability?.join() !== defaultAbility) {
      activity["save"].dc = { calculation: "spellcasting", formula: "" };
    } else
      throw new Error(
        `ddb rule needs a save DC that the export does not have (${activity["name"] || "save"})`,
      );
  }
}

function dropUnknownBehaviors(result: FoundryItemData, known: ReadonlySet<string> | null): void {
  if (!known) return;
  for (const activity of Object.values((result.system["activities"] ?? {}) as Record<string, Activity>)) {
    if (Array.isArray(activity["behaviors"])) {
      activity["behaviors"] = activity["behaviors"].filter((behavior: { type?: string }) =>
        known.has(behavior.type ?? ""),
      );
    }
  }
}

function scaleReferences(data: unknown): string[] {
  const found = JSON.stringify(data).match(/@scale\.[\w-]+\.[\w-]+/g) ?? [];
  return [...new Set(found.map((reference) => reference.slice("@scale.".length)))];
}

function isPlainData(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (["string", "boolean"].includes(typeof value)) return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isPlainData);
  if (typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return (proto === Object.prototype || proto === null) && Object.values(value as object).every(isPlainData);
}

export async function enrichItem(
  data: FoundryItemData,
  item: ExportItem,
  context: EnrichContext,
  vendor: DdbVendor,
): Promise<FoundryItemData | null> {
  const Enricher = enricherClass(item, vendor);
  if (!Enricher) return null;
  const enricher = new Enricher({ activityGenerator: vendor.DDBBasicActivity });
  const parser = createParser(structuredClone(data), item, context, enricher, vendor);
  await enricher.load({ ddbParser: parser });
  if (!enricher.loadedEnricher) return null;

  const dropped = await applyPrimaryActivities(parser, enricher);
  const before = new Set(Object.keys(parser.data.system.activities ?? {}));
  await enricher.addAdditionalActivities(parser);
  carryNumbersToAdded(parser, before, dropped);
  await applyEffects(parser, enricher);
  await enricher.addDocumentOverride();
  parser._finaliseActivityDescriptions();
  await enricher.cleanup();

  const result = parser.data as FoundryItemData;
  keepArkanumActivitiesWhenNoneLeft(result, data);
  keepArkanumUses(result, data);
  dedupeConsumption(result);
  fillEmptySaves(result, data, Object.keys(CONFIG.DND5E.abilities ?? {})[0] ?? "str");
  dropUnknownBehaviors(result, context.behaviorTypes);
  neutralizePassiveEffects(result, context);
  const missingScales = scaleReferences(result).filter((key) => !context.scaleValues.has(key));
  if (missingScales.length > 0) {
    throw new Error(
      `ddb rule uses scale values the imported classes do not have: ${missingScales.join(", ")}`,
    );
  }
  if (!isPlainData(result)) throw new Error("enriched item is not plain data");
  return { ...result, flags: { ...result.flags, [MODULE_ID]: data.flags[MODULE_ID] } };
}

function sourceIdOf(data: FoundryItemData): string | null {
  const flags = data.flags[MODULE_ID] as { sourceId?: string } | undefined;
  return flags?.sourceId ?? null;
}

export async function enrichItems(
  items: FoundryItemData[],
  data: CharacterExport,
  context: EnrichContext,
  vendor: DdbVendor,
): Promise<EnrichResult> {
  const sources = new Map(data.items.map((item) => [item.sourceId, item]));
  const enriched: string[] = [];
  const needsDdbImporter: string[] = [];
  const failed: EnrichFailure[] = [];
  const result: FoundryItemData[] = [];
  for (const item of items) {
    const sourceId = sourceIdOf(item);
    const source = sourceId ? sources.get(sourceId) : undefined;
    if (!source) {
      result.push(item);
      continue;
    }
    try {
      const next = await enrichItem(item, source, context, vendor);
      if (next) enriched.push(source.name);
      result.push(next ?? item);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (DDB_ONLY_ACTIVITY.test(message)) needsDdbImporter.push(source.name);
      else failed.push({ name: source.name, error: message });
      result.push(item);
    }
  }
  return { items: result, enriched, needsDdbImporter, failed };
}
