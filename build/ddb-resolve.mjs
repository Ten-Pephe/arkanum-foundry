import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DDB_SRC = path.join(ROOT, "vendor/ddb-importer/src");
const SHIMS = path.join(ROOT, "build/ddb-shims");

const REDIRECTS = new Map([
  [path.join(DDB_SRC, "lib/_module"), path.join(SHIMS, "lib.ts")],
  [path.join(DDB_SRC, "config/_module"), path.join(SHIMS, "config.ts")],
]);

const STUBBED_DIRS = ["parser/companions/", "muncher/", "apps/", "updater/", "hooks/"].map((dir) =>
  path.join(DDB_SRC, dir),
);

const ALLOWED = ["SRDItemSummonTable", "_vengefulServants", "_titans", "_wonders"].map((name) =>
  path.join(DDB_SRC, "parser/companions/types", name),
);

const STUBBED_FILES = [
  "CompendiumHelper",
  "DDBItemImporter",
  "DDBProxy",
  "PatreonHelper",
  "FileHelper",
  "DDBCompendiumFolders",
  "Iconizer",
  "ImageSnipper",
  "DDBRunContext",
  "Secrets",
  "DDBEffectImporter",
].map((name) => path.join(DDB_SRC, "lib", name));

export const STUB_NAMESPACE = "ddb-stub";

export const STUB_SOURCE = `
const make = (name) => new Proxy(function () {}, {
  get: (target, key) => {
    if (key === "__esModule") return false;
    if (key === "then") return undefined;
    if (key === "prototype") return target.prototype;
    if (key === Symbol.toPrimitive) return () => "[stub " + name + "]";
    return make(name + "." + String(key));
  },
  apply: () => undefined,
  construct: () => make(name + "()"),
});
module.exports = make("ddb");
`;

const withoutExtension = (file) => file.replace(/\.(ts|js|mjs)$/, "");

export function resolveDdbImport(importer, request) {
  if (!request.startsWith(".")) return null;
  if (!importer.startsWith(DDB_SRC + path.sep) && !importer.startsWith(SHIMS + path.sep)) return null;
  const target = withoutExtension(path.resolve(path.dirname(importer), request));
  const redirect = REDIRECTS.get(target);
  if (redirect) return { path: redirect, stub: false };
  if (ALLOWED.includes(target)) return null;
  if (STUBBED_DIRS.some((dir) => target.startsWith(dir)) || STUBBED_FILES.includes(target)) {
    return { path: target, stub: true };
  }
  return null;
}

export const ddbEsbuildPlugin = {
  name: "ddb-importer-shims",
  setup(build) {
    build.onResolve({ filter: /^\./ }, (args) => {
      const resolved = resolveDdbImport(args.importer, args.path);
      if (!resolved) return undefined;
      return resolved.stub ? { path: resolved.path, namespace: STUB_NAMESPACE } : { path: resolved.path };
    });
    build.onLoad({ filter: /.*/, namespace: STUB_NAMESPACE }, () => ({
      contents: STUB_SOURCE,
      loader: "js",
    }));
  },
};
