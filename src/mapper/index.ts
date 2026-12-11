import type { CharacterExport } from "../export/schema.js";
import { mapActor, mapClasses, mapOrigins } from "./actor.js";
import { MODULE_ID, type FoundryActorData, type FoundryItemData } from "./foundry-data.js";
import { hasRules, mapItem } from "./items.js";

export interface MappedCharacter {
  actor: FoundryActorData;
  items: FoundryItemData[];
  withoutRules: string[];
}

export function mapExport(data: CharacterExport, portraitPath: string | null): MappedCharacter {
  const characterId = data.source.characterId;
  return {
    actor: mapActor(data, portraitPath),
    items: [
      ...mapClasses(data),
      ...mapOrigins(data),
      ...data.items.map((item) => mapItem(item, characterId)),
    ],
    withoutRules: data.items.filter((item) => !hasRules(item)).map((item) => item.name),
  };
}

export interface ExistingItem {
  _id: string;
  type: string;
  flags?: Record<string, unknown>;
  system?: {
    uses?: { spent?: number };
    hd?: { spent?: number };
    activities?: Record<string, { uses?: { spent?: number } }>;
  };
}

export interface UpdatePlan {
  actorUpdate: Pick<FoundryActorData, "name" | "system" | "flags">;
  deleteIds: string[];
  createItems: FoundryItemData[];
}

function importedSourceId(item: ExistingItem, characterId: string): string | null {
  const flags = item.flags?.[MODULE_ID] as
    { characterId?: string; sourceId?: string; imported?: boolean } | undefined;
  if (!flags?.imported || flags.characterId !== characterId || !flags.sourceId) return null;
  return flags.sourceId;
}

function withPlayState(next: FoundryItemData, previous: ExistingItem | undefined): FoundryItemData {
  if (!previous?.system) return next;
  const system = { ...next.system };
  const usesSpent = previous.system.uses?.spent ?? 0;
  if (usesSpent > 0 && system.uses) system.uses = { ...(system.uses as object), spent: usesSpent };
  const hdSpent = previous.system.hd?.spent;
  if (hdSpent !== undefined && system.hd) system.hd = { ...(system.hd as object), spent: hdSpent };
  const previousActivities = previous.system.activities ?? {};
  if (system.activities) {
    system.activities = Object.fromEntries(
      Object.entries(system.activities as Record<string, Record<string, unknown>>).map(([id, activity]) => {
        const spent = previousActivities[id]?.uses?.spent ?? 0;
        return [id, spent > 0 ? { ...activity, uses: { ...(activity.uses as object), spent } } : activity];
      }),
    );
  }
  return { ...next, system };
}

function withRemovedTools(
  system: Record<string, unknown>,
  existingToolKeys: readonly string[],
): Record<string, unknown> {
  const tools = { ...(system.tools as Record<string, unknown>) };
  for (const key of existingToolKeys) tools[key] ??= { value: 0 };
  return { ...system, tools };
}

export function planUpdate(
  mapped: MappedCharacter,
  existingItems: readonly ExistingItem[],
  characterId: string,
  existingToolKeys: readonly string[] = [],
): UpdatePlan {
  const previousBySource = new Map<string, ExistingItem>();
  const deleteIds: string[] = [];
  for (const item of existingItems) {
    const sourceId = importedSourceId(item, characterId);
    if (sourceId === null) continue;
    previousBySource.set(`${item.type}:${sourceId}`, item);
    deleteIds.push(item._id);
  }
  const createItems = mapped.items.map((item) => {
    const sourceId = (item.flags[MODULE_ID] as { sourceId: string }).sourceId;
    return withPlayState(item, previousBySource.get(`${item.type}:${sourceId}`));
  });
  const { name, system, flags } = mapped.actor;
  return {
    actorUpdate: { name, system: withRemovedTools(system, existingToolKeys), flags },
    deleteIds,
    createItems,
  };
}
