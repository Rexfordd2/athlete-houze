import { allAgents } from "./definitions";
import type { AgentDefinition, AgentId } from "./types";

export const agentRegistry: Record<AgentId, AgentDefinition> = Object.fromEntries(
  allAgents.map((agent) => [agent.id, agent]),
) as Record<AgentId, AgentDefinition>;

export function getAgent(agentId: AgentId): AgentDefinition {
  const agent = agentRegistry[agentId];
  if (!agent) {
    throw new Error(`Unknown agent: ${agentId}`);
  }
  return agent;
}

export function listAgents(): AgentDefinition[] {
  return allAgents as unknown as AgentDefinition[];
}
