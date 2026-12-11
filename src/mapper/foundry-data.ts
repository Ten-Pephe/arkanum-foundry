export const MODULE_ID = "arkanum-importer";

export interface ImportFlags {
  characterId: string;
  sourceId: string;
  imported: true;
}

export interface FoundryItemData {
  _id: string;
  name: string;
  type: string;
  img?: string;
  system: Record<string, unknown>;
  effects: Record<string, unknown>[];
  flags: Record<string, unknown>;
}

export interface FoundryActorData {
  name: string;
  type: "character";
  img?: string;
  system: Record<string, unknown>;
  prototypeToken: Record<string, unknown>;
  flags: Record<string, unknown>;
}

export function importFlags(characterId: string, sourceId: string): Record<string, unknown> {
  const flags: ImportFlags = { characterId, sourceId, imported: true };
  return { [MODULE_ID]: flags };
}
