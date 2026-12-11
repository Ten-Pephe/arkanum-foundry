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

export interface ReportSection {
  intro: string;
  names: string[];
}

export function reportSections(outcome: {
  withoutRules: readonly string[];
  enrichment: { unavailable: boolean; needsDdbImporter: readonly string[]; failed: readonly string[] };
}): ReportSection[] {
  const sections: ReportSection[] = [];
  if (outcome.enrichment.unavailable) sections.push({ intro: "ARKANUM.Report.RulesUnavailable", names: [] });
  if (outcome.withoutRules.length > 0) {
    sections.push({ intro: "ARKANUM.Report.Intro", names: [...outcome.withoutRules] });
  }
  if (outcome.enrichment.needsDdbImporter.length > 0) {
    sections.push({
      intro: "ARKANUM.Report.NeedsDdbImporter",
      names: [...outcome.enrichment.needsDdbImporter],
    });
  }
  if (outcome.enrichment.failed.length > 0) {
    sections.push({ intro: "ARKANUM.Report.RulesFailed", names: [...outcome.enrichment.failed] });
  }
  return sections;
}
