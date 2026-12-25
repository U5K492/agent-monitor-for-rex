import { execFile } from "node:child_process";
import { promisify } from "node:util";

const executable = "/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex";
export const execute = promisify(execFile);

export type Agent = {
  name: string;
  state: string;
  sessionId: string;
  session: string;
  windowId: string;
  blockId: string;
  block: string;
  pid: number;
};

type Row = Record<string, unknown>;

function invalid(): never {
  throw new Error("Invalid response from Rex.");
}

function row(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Row;
}

export function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.map(row) : invalid();
}

function id(value: unknown): string {
  return typeof value === "string" && value.length > 0 ? value : invalid();
}

function label(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value : fallback.slice(0, 8);
}

export async function invoke(run: typeof execute, ...args: string[]) {
  const env = { ...process.env };
  delete env.REX_SERVER;
  delete env.REX_SESSION;
  delete env.REX_BLOCK;
  delete env.REX_CLIENT;
  try {
    const { stdout } = await run(executable, ["--autostart=false", ...args], { env, timeout: 5000 });
    return stdout;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error("Rex CLI not found. Install Rex in Applications.");
    }
    if (error instanceof Error && "killed" in error && error.killed) throw new Error("Rex timed out.");
    if (error instanceof Error && "code" in error) throw new Error("Could not connect to Rex. Check that Rex is running.");
    throw error;
  }
}

export async function query(run: typeof execute, ...args: string[]) {
  const output = await invoke(run, ...args);
  try {
    return row(JSON.parse(output));
  } catch {
    invalid();
  }
}

const names = new Map([["codex", "Codex"], ["claude", "Claude Code"], ["pi", "Pi"]]);

function status(records: Row[], pid: number): string {
  const matching = records.filter((record) => record.owner && row(record.owner).pid === pid);
  const state = matching.length === 1 ? matching[0].state : undefined;
  return typeof state === "string" && ["working", "done", "idle", "error"].includes(state) ? state : "unknown";
}

export async function listAgents(run = execute, target?: Agent): Promise<Agent[]> {
  const rex = (...args: string[]) => query(run, ...args);
  const host = id((await rex("whoami", "--json")).host_id);
  const sessions = rows((await rex("ls", "--json", "--short=false")).sessions);
  const agents: Agent[] = [];
  for (const session of sessions) {
    const sessionId = id(session.session_id);
    if (target && target.sessionId !== sessionId) continue;
    const blocks = rows((await rex("block", "ls", "-s", sessionId, "--short=false", "--json")).blocks);
    for (const block of blocks) {
      if (block.flavor !== "com.superlogical.terminal.shell" || id(block.host_id) !== host) continue;
      const blockId = id(block.block_id);
      if (target && target.blockId !== blockId) continue;
      const call = (method: string) => rex("block", "call", "-s", sessionId, "-b", blockId, method);
      const process = await call("process");
      if (process.last_exit || process.foreground === null) continue;
      const foreground = row(process.foreground);
      const name = names.get(id(foreground.name));
      if (!name) continue;
      const pid = foreground.pid;
      if (typeof pid !== "number" || !Number.isSafeInteger(pid) || pid <= 0) invalid();
      const records = rows((await call("program_status")).records);
      agents.push({
        name,
        state: status(records, pid),
        sessionId,
        session: label(session.label, sessionId),
        windowId: id(block.window_id),
        blockId,
        block: label(block.label, blockId),
        pid,
      });
    }
  }
  return agents;
}
