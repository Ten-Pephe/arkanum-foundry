import type * as Vendor from "./vendor.js";

export type DdbVendor = typeof Vendor;

const DDB_MODULE_ID = "ddb-importer";

const SETTING_OVERRIDES: Record<string, unknown> = {
  "add-ddb-snippets-to-activities": false,
};

export function initialDdbConfig(): Record<string, unknown> {
  return {
    MACROS: { spell: {}, gm: {}, item: {}, feat: {} },
    CAPTURED_ERRORS: [],
    KNOWN: {
      CHECKED_DIRS: new Set(),
      FILES: new Set(),
      DIRS: new Set(),
      LOOKUPS: new Map(),
      TOKEN_LOOKUPS: new Map(),
      AVATAR_LOOKUPS: new Map(),
      FORGE: { TARGET_URL_PREFIX: {}, TARGETS: {} },
    },
    ICONS: {},
    TABLES: {},
    SRD_LOAD: {
      mapLoaded: { "2014": false, "2024": false },
      iconMap: { "2014": [], "2024": [] },
      packsLoaded: {},
      packs: {},
    },
    DEV: { enabled: false },
    EFFECT_CONFIG: { MODULES: { installedModules: null, configured: false } },
    POPUPS: { json: null, web: null },
    META: { matches: new Map(), results: new Map(), inFlight: new Map() },
    NATIVE: {
      journalBundles: new Map(),
      rulebookSources: new Set(),
      importedSpellIds: new Set(),
      importedItemIds: new Set(),
      importedMonsterIds: new Set(),
    },
    PATREON: { tiers: null, tiersLocal: null, tier: null, tierLocal: null },
  };
}

export function settingDefaults(vendor: DdbVendor): Record<string, unknown> {
  const all = vendor.SETTINGS.GET_ALL_SETTINGS() as Record<string, { default?: unknown }>;
  const defaults = Object.fromEntries(Object.entries(all).map(([key, setting]) => [key, setting.default]));
  return { ...defaults, ...SETTING_OVERRIDES };
}

export function installDdbRuntime(
  vendor: DdbVendor,
  config: { DDBI?: unknown },
  readSetting: (moduleId: string, key: string) => unknown,
  installedSetting: (key: string) => unknown = () => undefined,
): void {
  config.DDBI ??= initialDdbConfig();
  vendor.logger.setLevelOverride("ERR");
  const defaults = settingDefaults(vendor);
  vendor.utils.getSetting = (key: string, moduleId: string = DDB_MODULE_ID): unknown => {
    if (moduleId !== DDB_MODULE_ID) return readSetting(moduleId, key);
    if (key in SETTING_OVERRIDES) return SETTING_OVERRIDES[key];
    return installedSetting(key) ?? defaults[key];
  };
}
