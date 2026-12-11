import { MODULE_ID } from "../mapper/foundry-data.js";
import { fetchCharacterList } from "./client.js";
import { findImportedActor, importCharacter, importFile, type ImportOutcome } from "./importer.js";
import { errorMessageKey } from "./messages.js";
import { pickerRows, reportSections, type PickerRow, type ReportSection } from "./picker-model.js";
import { readConnection } from "./settings.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

type PickerState =
  { status: "loading" } | { status: "error"; message: string } | { status: "ready"; rows: PickerRow[] };

export class CharacterPicker extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-picker`,
    classes: [MODULE_ID],
    window: { title: "ARKANUM.Picker.Title", icon: "fa-solid fa-dragon", resizable: true },
    position: { width: 480, height: 560 },
    actions: {
      import: CharacterPicker.#onImport,
      refresh: CharacterPicker.#onRefresh,
      settings: CharacterPicker.#onSettings,
      importFile: CharacterPicker.#onImportFile,
    },
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/picker.hbs`, scrollable: [".rows"] } };

  #state: PickerState = { status: "loading" };
  #busy = new Set<string>();
  #target: any;

  constructor(options: { target?: any } = {}) {
    super(options);
    this.#target = options.target ?? null;
  }

  async _prepareContext(): Promise<Record<string, unknown>> {
    const state =
      this.#state.status === "ready"
        ? { ...this.#state, rows: this.#state.rows.map((row) => ({ ...row, busy: this.#busy.has(row.id) })) }
        : this.#state;
    return { state, targetName: this.#target?.name ?? null };
  }

  async _onFirstRender(): Promise<void> {
    await this.#load();
  }

  async #load(): Promise<void> {
    this.#state = { status: "loading" };
    this.render();
    const result = await fetchCharacterList(readConnection());
    this.#state = result.ok
      ? {
          status: "ready",
          rows: pickerRows(result.value, (id) => findImportedActor(id)?.name ?? null),
        }
      : { status: "error", message: game.i18n.localize(errorMessageKey(result.error)) };
    this.render();
  }

  static async #onRefresh(this: CharacterPicker): Promise<void> {
    await this.#load();
  }

  static #onSettings(): void {
    game.settings.sheet?.render({ force: true, tab: MODULE_ID });
  }

  static async #onImport(this: CharacterPicker, _event: Event, target: HTMLElement): Promise<void> {
    const characterId = target.dataset.characterId;
    if (!characterId || this.#busy.has(characterId)) return;
    this.#busy.add(characterId);
    this.render();
    const outcome = await importCharacter(characterId, this.#target);
    this.#busy.delete(characterId);
    await this.#finish(outcome);
  }

  static async #onImportFile(this: CharacterPicker): Promise<void> {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      await this.#finish(await importFile(await file.text(), this.#target));
    });
    input.click();
  }

  async #finish(outcome: ImportOutcome): Promise<void> {
    if (!outcome.ok) {
      if (outcome.error.kind === "invalid") console.warn(`${MODULE_ID} |`, outcome.error.issues);
      ui.notifications.error(game.i18n.localize(errorMessageKey(outcome.error)));
      this.render();
      return;
    }
    ui.notifications.info(
      game.i18n.format(outcome.created ? "ARKANUM.Import.Created" : "ARKANUM.Import.Updated", {
        name: outcome.actor.name,
      }),
    );
    const sections = reportSections(outcome);
    if (sections.length > 0) await showReport(outcome.actor.name, sections);
    if (this.#target) {
      await this.close();
      return;
    }
    await this.#load();
  }
}

async function showReport(actorName: string, sections: readonly ReportSection[]): Promise<void> {
  const escape = foundry.utils.escapeHTML ?? ((text: string) => text);
  const content = sections
    .map((section) => {
      const list = section.names.map((name) => `<li>${escape(name)}</li>`).join("");
      return `<p>${game.i18n.localize(section.intro)}</p>${list ? `<ul>${list}</ul>` : ""}`;
    })
    .join("");
  await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.format("ARKANUM.Report.Title", { name: actorName }) },
    content,
    ok: { label: "OK" },
  });
}
