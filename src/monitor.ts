import { listAgents, type Agent } from "./rex.ts";
import { waitingFirst } from "./status.ts";

export type Snapshot =
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "ready"; agents: Agent[] };

export function widgetRows(agents: Agent[], focus: (agent: Agent) => Promise<void>) {
  return [...agents].sort(waitingFirst).slice(0, 12).map((agent) => ({
    id: agent.blockId,
    agent,
    focus: () => focus(agent),
  }));
}

export function monitor(publish: (snapshot: Snapshot) => void, load = listAgents) {
  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function refresh() {
    let snapshot: Snapshot;
    try {
      snapshot = { status: "ready", agents: await load() };
    } catch (error) {
      snapshot = { status: "failed", message: error instanceof Error ? error.message : "Rex unavailable." };
    }
    if (!active) return;
    publish(snapshot);
    timer = setTimeout(refresh, 10000);
  }
  void refresh();
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
