import assert from "node:assert/strict";
import { test } from "node:test";
import timers from "node:timers/promises";
import { listAgents } from "../src/rex.ts";

const block = {
  host_id: "local",
  window_id: "window",
  block_id: "pane",
  label: "Build",
  flavor: "com.superlogical.terminal.shell",
};
const fixture = {
  "whoami --json": { host_id: "local" },
  "ls --json --short=false": { sessions: [{ session_id: "sid", label: "Project" }] },
  "block ls -s sid --short=false --json": {
    blocks: [block, { ...block, host_id: "remote", block_id: "remote-pane" }],
  },
  "block call -s sid -b pane process": { foreground: { pid: 42, name: "codex" }, last_exit: null },
  "block call -s sid -b pane program_status": {
    records: [{ app: "codex", owner: { pid: 42 }, state: "working" }],
  },
};

function mockRex(overrides = {}) {
  const replies = { ...fixture, ...overrides };
  return async (file, [flag, ...args], options) => {
    assert.match(file, /^\/Applications\/Rex\.app\/.*\/rex$/);
    assert.equal(flag, "--autostart=false");
    assert.ok(options.timeout > 0);
    assert.equal(options.env.REX_BLOCK, undefined);
    assert.equal(options.env.REX_SESSION, undefined);
    assert.equal(options.env.REX_SERVER, undefined);
    const command = args.join(" ");
    assert.ok(Object.hasOwn(replies, command), command);
    return { stdout: JSON.stringify(replies[command]) };
  };
}

test("reports the local working Codex with its session and pane, skipping remote panes", async () => {
  assert.deepEqual(await listAgents(mockRex()), [
    { name: "Codex", state: "working", sessionId: "sid", session: "Project",
      windowId: "window", blockId: "pane", block: "Build", pid: 42 },
  ]);
});

test("a reachable Rex with no sessions returns no agents", async () => {
  assert.deepEqual(await listAgents(mockRex({ "ls --json --short=false": { sessions: [] } })), []);
});

test("a shell without reports is not an agent", async () => {
  assert.deepEqual(await listAgents(mockRex({
    "block call -s sid -b pane process": { foreground: { pid: 10, name: "zsh" } },
    "block call -s sid -b pane program_status": { records: [] },
  })), []);
});

for (const records of [[], [{ owner: { pid: 7 }, state: "working" }]]) {
  test("missing or unrelated reports leave Codex unknown: " + JSON.stringify(records), async () => {
    const [agent] = await listAgents(mockRex({ "block call -s sid -b pane program_status": { records } }));
    assert.equal(agent.state, "unknown");
  });
}

for (const [problem, expected] of [
  [{ code: "ENOENT" }, /not found/i],
  [{ killed: true }, /timed out/i],
  [{ code: 1 }, /connect/i],
]) {
  test("a failed Rex call reports the cause " + JSON.stringify(problem), async () => {
    await assert.rejects(listAgents(async () => { throw Object.assign(new Error("private output"), problem); }), expected);
  });
}

test("invalid JSON and missing fields do not masquerade as an empty list", async () => {
  await assert.rejects(listAgents(async () => ({ stdout: "not JSON" })), /invalid/i);
  await assert.rejects(listAgents(mockRex({ "ls --json --short=false": {} })), /invalid/i);
});

test("non-terminal blocks do not receive unsupported process calls", async () => {
  const agents = await listAgents(mockRex({
    "block ls -s sid --short=false --json": {
      blocks: [{ ...block, flavor: "custom", block_id: "custom-app" }],
    },
  }));
  assert.deepEqual(agents, []);
});

function delayedRex(sessionCount, panesPerSession) {
  const sessions = Array.from({ length: sessionCount }, (_, i) => ({ session_id: "s" + i }));
  const stats = { active: 0, peak: 0, cancelled: 0, started: 0 };
  const json = (body) => ({ stdout: JSON.stringify(body) });
  const run = async (_file, [, ...args], { signal }) => {
    const [operation, method, , sessionId, , blockId] = args;
    stats.started++;
    stats.peak = Math.max(stats.peak, ++stats.active);
    try {
      await timers.setTimeout(blockId?.endsWith("-1") ? 2000 : 3000, undefined, { signal });
    } finally {
      stats.active--;
      if (signal?.aborted) stats.cancelled++;
    }
    if (operation === "whoami") return json({ host_id: "local" });
    if (operation === "ls") return json({ sessions });
    if (method === "ls") {
      const blocks = Array.from({ length: panesPerSession }, (_, i) => ({ ...block, block_id: sessionId + "-" + i }));
      return json({ blocks });
    }
    if (args.at(-1) === "process") return json({ foreground: { name: "codex", pid: 42 } });
    return json({ records: [{ owner: { pid: 42 }, state: "working" }] });
  };
  return { run, stats };
}

async function advance(t, seconds) {
  for (let i = 0; i < seconds; i++) {
    t.mock.timers.tick(1000);
    await timers.setImmediate();
  }
}

for (const [sessions, panes] of [[1, 8], [4, 2]]) {
  test(`refreshes 8 panes in Rex order before the deadline (sessions: ${sessions})`, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { run, stats } = delayedRex(sessions, panes);
    const refresh = listAgents(run);
    await advance(t, 20);
    const agents = await refresh;
    assert.ok(stats.peak > 1 && stats.peak <= 4);
    assert.deepEqual(agents.map(agent => agent.blockId), Array.from({ length: 8 }, (_, i) =>
      "s" + Math.floor(i / panes) + "-" + (i % panes)));
  });
}

test("an expired refresh cancels outstanding CLI calls without publishing a partial list", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { run, stats } = delayedRex(1, 100);
  const timeout = assert.rejects(listAgents(run), /timed out/i);
  await advance(t, 20);
  assert.ok(stats.cancelled > 0);
  assert.equal(stats.active, 0);
  const started = stats.started;
  await advance(t, 10);
  assert.equal(stats.started, started);
  await timeout;
});
