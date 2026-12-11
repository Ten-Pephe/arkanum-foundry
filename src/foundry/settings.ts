import { MODULE_ID } from "../mapper/foundry-data.js";
import type { Connection } from "./client.js";

export const SETTING_BASE_URL = "baseUrl";
export const SETTING_TOKEN = "token";
export const SETTING_DDB_RULES = "ddbRules";

export function registerSettings(): void {
  game.settings.register(MODULE_ID, SETTING_BASE_URL, {
    name: "ARKANUM.Settings.BaseUrl.Name",
    hint: "ARKANUM.Settings.BaseUrl.Hint",
    scope: "user",
    config: true,
    type: String,
    default: "",
  });
  game.settings.register(MODULE_ID, SETTING_TOKEN, {
    name: "ARKANUM.Settings.Token.Name",
    hint: "ARKANUM.Settings.Token.Hint",
    scope: "user",
    config: true,
    type: String,
    default: "",
  });
  game.settings.register(MODULE_ID, SETTING_DDB_RULES, {
    name: "ARKANUM.Settings.DdbRules.Name",
    hint: "ARKANUM.Settings.DdbRules.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });
}

export function useDdbRules(): boolean {
  return game.settings.get(MODULE_ID, SETTING_DDB_RULES) !== false;
}

export function readConnection(): Connection {
  return {
    baseUrl: game.settings.get(MODULE_ID, SETTING_BASE_URL) ?? "",
    token: game.settings.get(MODULE_ID, SETTING_TOKEN) ?? "",
  };
}
