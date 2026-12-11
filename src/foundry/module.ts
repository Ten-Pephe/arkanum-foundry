import { MODULE_ID } from "../mapper/foundry-data.js";
import { checkCompatibility } from "./compatibility.js";
import { importedCharacterId } from "./importer.js";
import { CharacterPicker } from "./picker.js";
import { registerSettings } from "./settings.js";

const COMPATIBILITY_MESSAGE = {
  foundry: "ARKANUM.Compatibility.Foundry",
  system: "ARKANUM.Compatibility.System",
  systemVersion: "ARKANUM.Compatibility.SystemVersion",
} as const;

let enabled = false;

function openPicker(target: any = null): void {
  new CharacterPicker({ target }).render({ force: true });
}

Hooks.once("init", () => {
  const compatibility = checkCompatibility(game.release.generation, game.system.id, game.system.version);
  if (!compatibility.ok) {
    Hooks.once("ready", () =>
      ui.notifications.error(game.i18n.localize(COMPATIBILITY_MESSAGE[compatibility.reason])),
    );
    return;
  }
  enabled = true;
  registerSettings();
  game.modules.get(MODULE_ID).api = { openPicker };
});

Hooks.on("renderActorDirectory", (_app: unknown, html: HTMLElement) => {
  if (!enabled || !game.user.can("ACTOR_CREATE")) return;
  if (html.querySelector(`.${MODULE_ID}-open`)) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = `${MODULE_ID}-open`;
  button.innerHTML = `<i class="fa-solid fa-dragon"></i> ${game.i18n.localize("ARKANUM.Directory.Button")}`;
  button.addEventListener("click", () => openPicker());
  (html.querySelector(".header-actions") ?? html.querySelector(".directory-header") ?? html).append(button);
});

Hooks.on("getHeaderControlsActorSheetV2", (sheet: any, controls: any[]) => {
  if (!enabled) return;
  const actor = sheet.document;
  if (!actor?.isOwner || !importedCharacterId(actor)) return;
  controls.push({
    icon: "fa-solid fa-dragon",
    label: "ARKANUM.Sheet.Update",
    action: `${MODULE_ID}-update`,
    onClick: () => openPicker(actor),
  });
});
