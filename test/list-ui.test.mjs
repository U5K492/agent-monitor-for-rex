import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compileFunction } from "node:vm";
import ts from "typescript";
import { searchAgents } from "../src/search.ts";
import { isWaiting, statusLabel } from "../src/status.ts";

const { outputText } = ts.transpileModule(readFileSync(new URL("../src/list-agents.tsx", import.meta.url), "utf8"), {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

const waiting = { name: "Codex", state: "reply", blockId: "wait", windowId: "tab", session: "demo", block: "shell" };
const working = { ...waiting, state: "working", blockId: "work" };

function render(response, launchContext, utils = {}) {
  const jsx = (type, props) => ({ type, ...props });
  const modules = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: { useState: (value) => [value, () => {}] },
    "@raycast/api": {
      List: { Item: "item", EmptyView: "empty", Section: "section" },
      Icon: {},
      Keyboard: { Shortcut: { Common: {} } },
      environment: {},
      Action: "action",
      ActionPanel: "panel",
      useNavigation: () => ({}),
    },
    "@raycast/utils": { usePromise: () => response, ...utils },
    "./agent-icon": { agentIcon: () => "icon" },
    "./focus": {
      focusAgent: async () => {
        throw new Error("Pane disappeared");
      },
    },
    "./search": { searchAgents },
    "./status": { isWaiting, statusLabel },
  };
  const exports = {};
  compileFunction(outputText, ["require", "exports"])((id) => modules[id], exports);
  return exports.default({ launchContext });
}

function find(view, type) {
  if (Array.isArray(view)) return view.flatMap((child) => find(child, type));
  if (!view || typeof view !== "object") return [];
  return view.type === type ? [view] : find(view.children, type);
}

test("waiting-only launches label the section and preserve the requested pane without overriding the root title", () => {
  const view = render({ data: [working, waiting] }, { waitingOnly: true, blockId: "wait" });
  assert.equal(view.navigationTitle, undefined);
  assert.equal(find(view, "section")[0].title, "Waiting Agents");
  assert.deepEqual(
    find(view, "item").map((item) => item.id),
    ["wait"],
  );
  assert.equal(view.selectedItemId, "wait");
});

test("loading and failed refreshes hide stale results and let users retry after failure", () => {
  let refreshed = false;
  const stale = {
    data: [waiting],
    revalidate: () => {
      refreshed = true;
    },
  };
  const loading = render({ ...stale, isLoading: true });
  assert.equal(loading.isLoading, true);
  assert.equal(find(loading, "item").length, 0);
  assert.equal(find(loading, "empty").length, 0);
  const failed = render({ ...stale, error: new Error("Disconnected") });
  assert.equal(find(failed, "item").length, 0);
  const [empty] = find(failed, "empty");
  assert.equal(empty.description, "Disconnected");
  find(empty.actions, "action")[0].onAction();
  assert.equal(refreshed, true);
});

test("a focus error reaches the foreground failure toast", async () => {
  let message;
  const view = render({ data: [working] }, undefined, {
    showFailureToast: (error) => {
      message = error.message;
    },
  });
  const [item] = find(view, "item");
  const [focus] = item.actions.children;
  await focus.type(focus).onAction();
  assert.equal(message, "Pane disappeared");
});
