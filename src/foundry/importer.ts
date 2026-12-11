import type { ClientError } from "./client.js";
import { fetchCharacterExport } from "./client.js";
import { parseCharacterExport, type CharacterExport } from "../export/schema.js";
import { mapExport, planUpdate, type ExistingItem } from "../mapper/index.js";
import { MODULE_ID } from "../mapper/foundry-data.js";
import { uploadPortrait } from "./portrait.js";
import { enrichMapped, NO_ENRICHMENT, type EnrichmentReport } from "./enrichment.js";
import { readConnection, useDdbRules } from "./settings.js";

export type ImportOutcome =
  | { ok: true; actor: any; withoutRules: string[]; enrichment: EnrichmentReport; created: boolean }
  | { ok: false; error: ClientError | { kind: "write"; message: string } };

export function importedCharacterId(actor: any): string | null {
  return actor?.getFlag?.(MODULE_ID, "characterId") ?? null;
}

export function findImportedActor(characterId: string): any {
  return (
    game.actors.find((actor: any) => importedCharacterId(actor) === characterId && actor.isOwner) ?? null
  );
}

async function applyUpdate(
  actor: any,
  mapped: ReturnType<typeof mapExport>,
  characterId: string,
  portrait: string | null,
): Promise<void> {
  const snapshot = actor.toObject();
  const currentItems: ExistingItem[] = snapshot.items;
  const plan = planUpdate(mapped, currentItems, characterId, Object.keys(snapshot.system?.tools ?? {}));
  try {
    await actor.update(portrait ? { ...plan.actorUpdate, img: portrait } : plan.actorUpdate);
    if (plan.deleteIds.length > 0) await actor.deleteEmbeddedDocuments("Item", plan.deleteIds);
    await actor.createEmbeddedDocuments("Item", plan.createItems, { keepId: true });
  } catch (error) {
    await restore(actor, snapshot, plan.deleteIds);
    throw error;
  }
}

async function restore(actor: any, snapshot: any, importedIds: readonly string[]): Promise<void> {
  const present = new Set(actor.items.map((item: any) => item.id));
  const partial = actor.items
    .filter((item: any) => item.getFlag(MODULE_ID, "imported"))
    .map((item: any) => item.id);
  if (partial.length > 0) await actor.deleteEmbeddedDocuments("Item", partial);
  const original = snapshot.items.filter(
    (item: any) => importedIds.includes(item._id) || !present.has(item._id),
  );
  if (original.length > 0) await actor.createEmbeddedDocuments("Item", original, { keepId: true });
  await actor.update(
    { name: snapshot.name, img: snapshot.img, system: snapshot.system, flags: snapshot.flags },
    { diff: false, recursive: false },
  );
}

export async function importCharacter(characterId: string, target: any = null): Promise<ImportOutcome> {
  const result = await fetchCharacterExport(readConnection(), characterId);
  if (!result.ok) return { ok: false, error: result.error };
  return importExport(result.value, target);
}

export async function importFile(text: string, target: any = null): Promise<ImportOutcome> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: { kind: "invalid", issues: ["file is not JSON"] } };
  }
  const parsed = parseCharacterExport(json);
  if (parsed.ok) return importExport(parsed.value, target);
  if (parsed.reason === "unsupportedVersion") {
    return { ok: false, error: { kind: "unsupportedVersion", version: parsed.version } };
  }
  return { ok: false, error: { kind: "invalid", issues: parsed.issues } };
}

async function importExport(data: CharacterExport, target: any): Promise<ImportOutcome> {
  const portrait = await uploadPortrait(data.source.characterId, data.character.portrait);
  const base = mapExport(data, portrait);
  const mapped = useDdbRules() ? await enrichMapped(base, data) : { ...base, enrichment: NO_ENRICHMENT };
  const report = { withoutRules: mapped.withoutRules, enrichment: mapped.enrichment };
  const existing = target ?? findImportedActor(data.source.characterId);

  try {
    if (!existing) {
      const actor = await Actor.implementation.create(
        { ...mapped.actor, items: mapped.items },
        { keepId: true },
      );
      return { ok: true, actor, ...report, created: true };
    }
    await applyUpdate(existing, mapped, data.source.characterId, portrait);
    return { ok: true, actor: existing, ...report, created: false };
  } catch (error) {
    return {
      ok: false,
      error: { kind: "write", message: error instanceof Error ? error.message : String(error) },
    };
  }
}
