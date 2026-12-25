import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (process.argv.length !== 3) throw new Error("Usage: node scripts/export-store.mjs OUTPUT");
const output = resolve(process.argv[2]);
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
if (existsSync(output) && readdirSync(output).length) throw new Error("Store output must be empty");
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const save = (file, data) => writeFileSync(join(output, file), JSON.stringify(data, null, 2) + "\n");
const manifest = read("package.json");
const lock = read("package-lock.json");
if (manifest.version !== lock.packages[""].version) throw new Error("Package version mismatch");
delete manifest.version;
delete lock.version;
delete lock.packages[""].version;
delete manifest.scripts.test;
delete manifest.scripts.bundle;
const config = read("tsconfig.json");
config.include = ["src"];
mkdirSync(join(output, "assets"), { recursive: true });
save("package.json", manifest);
save("package-lock.json", lock);
save("tsconfig.json", config);
for (const file of [
  ".prettierrc",
  "eslint.config.js",
  "THIRD_PARTY_NOTICES.md",
  "assets/pi-favicon.svg",
  "assets/rex.png",
  "assets/terminal-robot.png",
]) {
  copyFileSync(file, join(output, file));
}
copyFileSync("store/README.md", join(output, "README.md"));
const changes = readFileSync("CHANGELOG.md", "utf8").replace(/^(## \[.+?\] - )\d{4}-\d{2}-\d{2}/m, "$1{PR_MERGE_DATE}");
writeFileSync(join(output, "CHANGELOG.md"), changes);
cpSync("src", join(output, "src"), { recursive: true });
mkdirSync(join(output, "metadata"));
for (const number of [1, 2, 3]) {
  const file = "metadata/screenshot-" + number + ".png";
  copyFileSync(file, join(output, file));
}
