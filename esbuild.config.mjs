import { rmSync } from "node:fs";
import * as esbuild from "esbuild";
import { ddbEsbuildPlugin } from "./build/ddb-resolve.mjs";

const options = {
  entryPoints: { "arkanum-importer": "src/foundry/module.ts" },
  bundle: true,
  splitting: true,
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  chunkNames: "chunks/[name]-[hash]",
  format: "esm",
  platform: "browser",
  target: "es2022",
  sourcemap: !process.argv.includes("--release"),
  keepNames: true,
  minify: process.argv.includes("--release"),
  plugins: [ddbEsbuildPlugin],
  logLevel: "warning",
};

if (process.argv.includes("--watch")) {
  const context = await esbuild.context(options);
  await context.watch();
} else {
  rmSync("dist", { recursive: true, force: true });
  await esbuild.build(options);
}
