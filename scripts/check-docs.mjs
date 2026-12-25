import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = ["README.md", "store/README.md", "CHANGELOG.md", "THIRD_PARTY_NOTICES.md"];
const japanese = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const failures = [];
for (const file of files) {
  const lines = readFileSync(join(root, file), "utf8").split("\n");
  for (const [index, line] of lines.entries()) {
    if (japanese.test(line)) failures.push(`${file}:${index + 1}: ${line}`);
  }
}
if (failures.length) {
  console.error("Public documents must be in English:\n" + failures.join("\n"));
  process.exit(1);
}
