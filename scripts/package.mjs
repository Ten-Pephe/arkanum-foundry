import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";

const { id, version } = JSON.parse(readFileSync("module.json", "utf8"));
const archive = `release/${id}-${version}.zip`;
const files = ["module.json", "dist", "lang", "templates", "LICENSE", "THIRD-PARTY-NOTICES.md", "README.md"];

mkdirSync("release", { recursive: true });
rmSync(archive, { force: true });
execFileSync("zip", ["-qr", archive, ...files], { stdio: "inherit" });
console.log(archive);
