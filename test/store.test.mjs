import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("Store export contains screenshots and user instructions without development files or private assets", (t) => {
  const output = mkdtempSync(join(tmpdir(), "rex-export-"));
  t.after(() => rmSync(output, { recursive: true }));
  const build = () => execFileSync(process.execPath, ["scripts/export-store.mjs", output], { stdio: "pipe" });
  build();
  const read = (file) => readFileSync(join(output, file), "utf8");
  const manifest = JSON.parse(read("package.json"));
  assert.equal(manifest.version, undefined);
  assert.equal(manifest.scripts.test, undefined);
  assert.doesNotMatch(read("README.md"), /npm |git clone/);
  assert.match(read("CHANGELOG.md"), /\{PR_MERGE_DATE\}/);
  for (const name of ["README.md", "CHANGELOG.md", "THIRD_PARTY_NOTICES.md"]) {
    assert.doesNotMatch(read(name), /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, `${name} must be English`);
  }
  assert.ok(!readdirSync(output).includes("README.ja.md"));
  assert.deepEqual(readdirSync(join(output, "assets")).sort(), ["pi-favicon.svg", "rex.png", "terminal-robot.png"]);
  for (const name of ["LICENSE", "test", "scripts", ".github"]) assert.ok(!readdirSync(output).includes(name));
  assert.equal(readdirSync(join(output, "metadata")).length, 3);
  for (const number of [1, 2, 3]) {
    const png = readFileSync(join(output, "metadata", "screenshot-" + number + ".png"));
    assert.equal(png.readUInt32BE(16), 2000);
    assert.equal(png.readUInt32BE(20), 1250);
  }
  assert.throws(build, /Store output must be empty/);
});
