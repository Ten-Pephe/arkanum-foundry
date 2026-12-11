import type { CharacterExport } from "../export/schema.js";
import type { MappedCharacter } from "../mapper/index.js";
import { enrichContext, enrichItems, type EnrichFailure } from "../enrich/adapter.js";
import { installDdbRuntime, type DdbVendor } from "../enrich/runtime.js";

export interface EnrichedCharacter extends MappedCharacter {
  enriched: string[];
  needsDdbImporter: string[];
  failed: EnrichFailure[];
}

let vendor: Promise<DdbVendor> | null = null;

function loadVendor(): Promise<DdbVendor> {
  vendor ??= import("../enrich/vendor.js").then((loaded: DdbVendor) => {
    installDdbRuntime(loaded, CONFIG, (moduleId, key) => game.settings.get(moduleId, key));
    return loaded;
  });
  return vendor;
}

function moduleActive(id: string): boolean {
  return game.modules.get(id)?.active === true;
}

export async function enrichMapped(
  mapped: MappedCharacter,
  data: CharacterExport,
): Promise<EnrichedCharacter> {
  const unchanged = { ...mapped, enriched: [], needsDdbImporter: [], failed: [] };
  let loaded: DdbVendor;
  try {
    loaded = await loadVendor();
  } catch (error) {
    vendor = null;
    console.warn("arkanum-importer | ddb-importer rules could not be loaded", error);
    return unchanged;
  }
  const context = enrichContext(data, moduleActive("midi-qol") && moduleActive("ddb-importer"));
  const result = await enrichItems(mapped.items, data, context, loaded);
  if (result.failed.length > 0) console.warn("arkanum-importer | ddb-importer rules failed", result.failed);
  const enriched = new Set(result.enriched);
  return {
    actor: mapped.actor,
    items: result.items,
    withoutRules: mapped.withoutRules.filter((name) => !enriched.has(name)),
    enriched: result.enriched,
    needsDdbImporter: result.needsDdbImporter,
    failed: result.failed,
  };
}
