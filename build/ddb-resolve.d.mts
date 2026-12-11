import type { Plugin } from "esbuild";

export declare const DDB_SRC: string;
export declare const ddbEsbuildPlugin: Plugin;
export declare function resolveDdbImport(
  importer: string,
  request: string,
): { path: string; stub: boolean } | null;
