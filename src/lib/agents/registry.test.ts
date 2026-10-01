import { describe, expect, it } from "vitest";
import { AGENT_IDS } from "@/lib/agents/types";
import { agentRegistry, listAgents } from "@/lib/agents/registry";

describe("agent registry", () => {
  it("contains all 13 required agents", () => {
    expect(AGENT_IDS).toHaveLength(13);
    expect(listAgents()).toHaveLength(13);

    for (const id of AGENT_IDS) {
      expect(agentRegistry[id]).toBeDefined();
      expect(agentRegistry[id]!.id).toBe(id);
    }
  });
});
