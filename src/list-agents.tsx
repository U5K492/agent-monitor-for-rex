import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { useEffect, useState } from "react";
import { listAgents, type Agent } from "./rex";

type Snapshot =
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "ready"; agents: Agent[] };

export default function ListAgents() {
  const [snapshot, setSnapshot] = useState<Snapshot>({ status: "loading" });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setSnapshot({ status: "loading" });
    listAgents().then(
      (agents) => {
        if (active) setSnapshot({ status: "ready", agents });
      },
      (error: unknown) => {
        if (active) setSnapshot({ status: "failed", message: error instanceof Error ? error.message : "Rex unavailable." });
      },
    );
    return () => {
      active = false;
    };
  }, [revision]);

  const actions = (
    <ActionPanel>
      <Action
        title="Refresh Agents"
        icon={Icon.ArrowClockwise}
        shortcut={{ modifiers: ["cmd"], key: "r" }}
        onAction={() => setRevision((value) => value + 1)}
      />
    </ActionPanel>
  );

  return (
    <List isLoading={snapshot.status === "loading"} filtering={false}>
      {snapshot.status === "failed" && (
        <List.EmptyView icon={Icon.ExclamationMark} title="Unable to Load Agents" description={snapshot.message} actions={actions} />
      )}
      {snapshot.status === "ready" && snapshot.agents.length === 0 && (
        <List.EmptyView title="No Local Agents" description="Start an agent in Rex, then refresh." actions={actions} />
      )}
      {snapshot.status === "ready" && snapshot.agents.map((agent) => (
        <List.Item
          key={agent.blockId}
          id={agent.blockId}
          title={agent.name}
          subtitle={agent.session + " / " + agent.block}
          accessories={[{ text: agent.state }]}
          actions={actions}
        />
      ))}
    </List>
  );
}
