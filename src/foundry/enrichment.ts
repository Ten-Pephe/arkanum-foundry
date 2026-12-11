import type { CharacterExport } from "../export/schema.js";
import type { FoundryItemData } from "../mapper/foundry-data.js";
import type { MappedCharacter } from "../mapper/index.js";
import { scaleKeys } from "../mapper/actor.js";
import { enrichContext, enrichItems, type EnrichFailure } from "../enrich/adapter.js";
import { installDdbRuntime, type DdbVendor } from "../enrich/runtime.js";

export interface EnrichmentReport {
  unavailable: boolean;
  needsDdbImporter: string[];
  failed: string[];
}

export interface EnrichedCharacter extends MappedCharacter {
  enrichment: EnrichmentReport;
}

export const NO_ENRICHMENT: EnrichmentReport = { unavailable: false, needsDdbImporter: [], failed: [] };

let vendor: Promise<DdbVendor> | null = null;

function moduleActive(id: string): boolean {
  return game.modules.get(id)?.active === true;
}

function ddbImporterSetting(key: string): unknown {
  if (!moduleActive("ddb-importer")) return undefined;
  try {
    return game.settings.get("ddb-importer", key);
  } catch {
    return undefined;
  }
}

function loadVendor(): Promise<DdbVendor> {
  vendor ??= import("../enrich/vendor.js").then((loaded: DdbVendor) => {
    installDdbRuntime(
      loaded,
      CONFIG,
      (moduleId, key) => game.settings.get(moduleId, key),
      ddbImporterSetting,
    );
    return loaded;
  });
  return vendor;
}

function validationError(item: FoundryItemData): string | null {
  try {
    new Item.implementation(structuredClone(item), { strict: true });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export async function enrichMapped(
  mapped: MappedCharacter,
  data: CharacterExport,
): Promise<EnrichedCharacter> {
  let loaded: DdbVendor;
  try {
    loaded = await loadVendor();
  } catch (error) {
    vendor = null;
    console.warn("arkanum-importer | ddb-importer rules could not be loaded", error);
    return { ...mapped, enrichment: { ...NO_ENRICHMENT, unavailable: true } };
  }
  const context = enrichContext(data, {
    midiAutomations: false,
    behaviorTypes: new Set(Object.keys(CONFIG.DND5E.activityBehaviorTypes ?? {})),
    scaleValues: scaleKeys(data),
  });
  const result = await enrichItems(mapped.items, data, context, loaded);
  const failed: EnrichFailure[] = [...result.failed];
  const enriched = new Set(result.enriched);
  const items = result.items.map((item, index) => {
    const base = mapped.items[index]!;
    if (item === base) return item;
    const error = validationError(item);
    if (!error) return item;
    failed.push({ name: item.name, error });
    enriched.delete(item.name);
    return base;
  });
  if (failed.length > 0) console.warn("arkanum-importer | ddb-importer rules not applied", failed);
  return {
    actor: mapped.actor,
    items,
    withoutRules: mapped.withoutRules.filter((name) => !enriched.has(name)),
    enrichment: {
      unavailable: false,
      needsDdbImporter: result.needsDdbImporter,
      failed: failed.map((failure) => failure.name),
    },
  };
}
