import "./_setup/ddb-mocks.js";
import "./_setup/dnd5e-activities";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as esbuild from "esbuild";
import { ddbEsbuildPlugin } from "../build/ddb-resolve.mjs";
import { exportItemSchema, type ExportItem } from "../src/export/schema.js";
import { mapItem } from "../src/mapper/items.js";
import { enrichItem, type EnrichContext } from "../src/enrich/adapter.js";
import { installDdbRuntime, type DdbVendor } from "../src/enrich/runtime.js";

const CACHE = path.resolve("node_modules/.cache/arkanum-test");
const LEAKS = [
  /ddb-importer/,
  /ddbifunc/,
  /"ddbMacro"/,
  /ItemMacro/,
  /macro\.execute/,
  /onUseMacroName/,
  /\[stub /,
];

interface Case {
  group: string;
  key: string;
  item: ExportItem;
  context: EnrichContext;
}

const spaced = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
const kebab = (key: string) => spaced(key).toLowerCase().replace(/ /g, "-");
const context = (overrides: Partial<EnrichContext> = {}): EnrichContext => ({
  classNames: new Map(),
  species: null,
  midiAutomations: false,
  behaviorTypes: new Set(["antimagic", "applyActiveEffect", "difficultTerrain"]),
  ...overrides,
});
const parse = (item: Record<string, unknown>) => exportItemSchema.parse(item);
const constructors = (group: Record<string, unknown>) =>
  Object.entries(group).filter(([key, value]) => typeof value === "function" && !key.startsWith("_"));

async function bundle(entry: string, name: string) {
  const outfile = path.join(CACHE, `${name}.mjs`);
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    outfile,
    logLevel: "error",
    plugins: [ddbEsbuildPlugin],
  });
  return import(pathToFileURL(outfile).href);
}

function cases(barrels: Record<string, Record<string, any>>): Case[] {
  const list: Case[] = [];
  for (const [key] of constructors(barrels["spell"]!)) {
    const item = parse({
      kind: "spell",
      sourceId: `spell:${key}`,
      name: spaced(key),
      level: 1,
      school: "evo",
      components: { vocal: true, somatic: true, material: false },
    });
    list.push({ group: "spell", key, item, context: context() });
  }
  for (const [group, enrichers] of Object.entries(barrels["class"]!)) {
    if (typeof enrichers !== "object" || enrichers === null) continue;
    const identifier = kebab(group);
    const classNames = new Map([[identifier, { klass: spaced(group), subKlass: null }]]);
    for (const [key] of constructors(enrichers)) {
      const item = parse({
        kind: "feature",
        sourceId: `class:${group}:${key}`,
        name: spaced(key),
        origin: "class",
        originIdentifier: identifier,
      });
      list.push({ group: `class/${group}`, key, item, context: context({ classNames }) });
    }
  }
  for (const [group, enrichers] of Object.entries(barrels["trait"]!)) {
    if (typeof enrichers !== "object" || enrichers === null) continue;
    for (const [key] of constructors(enrichers)) {
      const item = parse({
        kind: "feature",
        sourceId: `trait:${group}:${key}`,
        name: spaced(key),
        origin: "species",
      });
      list.push({ group: `trait/${group}`, key, item, context: context({ species: spaced(group) }) });
    }
  }
  for (const [key] of constructors(barrels["feat"]!)) {
    const item = parse({ kind: "feature", sourceId: `feat:${key}`, name: spaced(key), origin: "feat" });
    list.push({ group: "feat", key, item, context: context() });
  }
  for (const [key] of constructors(barrels["item"]!)) {
    const item = parse({
      kind: "equipment",
      sourceId: `item:${key}`,
      name: spaced(key),
      equipmentType: "wondrous",
    });
    list.push({ group: "item", key, item, context: context() });
  }
  return list;
}

function problems(data: unknown): string[] {
  const found: string[] = [];
  const json = JSON.stringify(data);
  if (JSON.stringify(JSON.parse(json)) !== json || !isPlain(data)) found.push("not JSON-safe");
  for (const leak of LEAKS) if (leak.test(json)) found.push(`leak ${leak.source}`);
  const activities = Object.values(((data as any).system?.activities ?? {}) as Record<string, any>);
  for (const activity of activities) {
    if (
      activity.type === "save" &&
      activity.save?.dc?.calculation === "" &&
      activity.save?.dc?.formula === ""
    ) {
      found.push(`save without DC: ${activity.name || activity._id}`);
    }
    if (activity.type === "save" && (activity.save?.ability ?? []).length === 0) {
      found.push(`save without ability: ${activity.name || activity._id}`);
    }
  }
  return found;
}

function isPlain(value: unknown): boolean {
  if (value === null || ["string", "number", "boolean"].includes(typeof value)) return true;
  if (Array.isArray(value)) return value.every(isPlain);
  if (typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  return Object.values(value as object).every((entry) => entry === undefined || isPlain(entry));
}

describe.skipIf(!process.env["SWEEP"])("sweep of every ddb-importer enricher", () => {
  it("records what each enricher does to a bare item", async () => {
    mkdirSync(CACHE, { recursive: true });
    const vendor: DdbVendor = await bundle("src/enrich/vendor.js", "ddb-vendor-sweep");
    const barrels = await bundle("tests/_setup/sweep-entry.js", "ddb-barrels");
    const config = (globalThis as any).CONFIG;
    const tally: Record<string, number> = {
      enriched: 0,
      unmatched: 0,
      needsDdbImporter: 0,
      failed: 0,
      flagged: 0,
    };
    const failures: Record<string, string[]> = {};
    const flagged: Record<string, string[]> = {};
    const only = process.env["SWEEP_ONLY"]?.split(",");
    const all = cases(barrels).filter((entry) => !only || only.includes(`${entry.group}/${entry.key}`));
    for (const entry of all) {
      delete config.DDBI;
      installDdbRuntime(vendor, config, () => undefined);
      const data = mapItem(entry.item, "chr_sweep");
      const label = `${entry.group}/${entry.key}`;
      try {
        const result = await enrichItem(data, entry.item, entry.context, vendor);
        if (!result) {
          tally["unmatched"]!++;
          continue;
        }
        tally["enriched"]!++;
        const issues = problems(result);
        if (only) console.log(JSON.stringify(result));
        if (issues.length > 0) {
          tally["flagged"]!++;
          flagged[label] = issues;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (only) console.error(label, error);
        const bucket = /^Unknown Activity Type/.test(message) ? "needsDdbImporter" : "failed";
        tally[bucket]!++;
        if (bucket === "failed") (failures[message.slice(0, 160)] ??= []).push(label);
      }
    }
    const report = { total: all.length, tally, failures, flagged };
    writeFileSync(path.join(CACHE, "sweep.json"), JSON.stringify(report, null, 1));
    console.log(JSON.stringify({ total: all.length, tally }, null, 1));
  }, 600_000);
});
