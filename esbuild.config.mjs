import * as esbuild from "esbuild";

const options = {
  entryPoints: ["src/foundry/module.ts"],
  bundle: true,
  outfile: "dist/arkanum-importer.mjs",
  format: "esm",
  platform: "browser",
  target: "es2022",
  sourcemap: true,
  keepNames: true,
};

if (process.argv.includes("--watch")) {
  const context = await esbuild.context(options);
  await context.watch();
} else {
  await esbuild.build(options);
}
