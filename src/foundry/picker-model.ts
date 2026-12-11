import type { CharacterList } from "../export/schema.js";

export interface PickerRow {
  id: string;
  name: string;
  summary: string;
  portrait: string | null;
  actorName: string | null;
}

export function pickerRows(
  list: CharacterList,
  importedActorName: (characterId: string) => string | null,
): PickerRow[] {
  return [...list.characters]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((character) => ({
      id: character.id,
      name: character.name || "—",
      summary: character.classes ? `${character.level} · ${character.classes}` : String(character.level),
      portrait: character.portrait,
      actorName: importedActorName(character.id),
    }));
}
