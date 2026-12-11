export const MINIMUM_FOUNDRY_GENERATION = 14;
export const MINIMUM_DND5E_VERSION = "6.0.3";

export type Compatibility = { ok: true } | { ok: false; reason: "foundry" | "system" | "systemVersion" };

export function isNewerOrEqual(version: string, minimum: string): boolean {
  const parts = (value: string) => value.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const current = parts(version);
  const required = parts(minimum);
  for (let index = 0; index < Math.max(current.length, required.length); index++) {
    const difference = (current[index] ?? 0) - (required[index] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return true;
}

export function checkCompatibility(
  foundryGeneration: number,
  systemId: string,
  systemVersion: string,
): Compatibility {
  if (foundryGeneration < MINIMUM_FOUNDRY_GENERATION) return { ok: false, reason: "foundry" };
  if (systemId !== "dnd5e") return { ok: false, reason: "system" };
  if (!isNewerOrEqual(systemVersion, MINIMUM_DND5E_VERSION)) return { ok: false, reason: "systemVersion" };
  return { ok: true };
}
