import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  OperatingPrivateDeliveryError,
  PRIVATE_TASK_DELIVERY_BODY,
  PRIVATE_TASK_DELIVERY_TITLE,
  createPrivateOperatingTaskDelivery,
  listPrivateOperatingTaskDeliveries,
  privateTaskDeliveryId,
} from "./private-delivery";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("private operating delivery contract", () => {
  it("derives one stable task_completion id from the job", () => {
    const jobId = "11111111-1111-4111-8111-111111111111";
    const first = privateTaskDeliveryId(jobId);
    const second = privateTaskDeliveryId(jobId.toUpperCase());
    expect(first).toMatch(UUID_RE);
    expect(second).toBe(first);
    expect(privateTaskDeliveryId("22222222-2222-4222-8222-222222222222")).not.toBe(first);
  });

  it("fails closed when operating jobs are disabled", async () => {
    const error = await createPrivateOperatingTaskDelivery(
      {} as never,
      {
        jobId: "11111111-1111-4111-8111-111111111111",
        athleteId: "22222222-2222-4222-8222-222222222222",
      },
      { env: {} },
    ).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(OperatingPrivateDeliveryError);
    expect(error).toMatchObject({ code: "disabled" });
  });

  it("does not trust a client actor id and does not publish or notify", () => {
    const raw = readFileSync(new URL("./private-delivery.ts", import.meta.url), "utf8");
    const source = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(raw).toContain("actorUserId must already be the internal user id");
    expect(source).toContain("operatingEvidenceBoundSql");
    expect(source).toContain("loadOperatingEvidenceFacts");
    expect(source).toContain("private_task_delivery_created");
    expect(source).toContain("task_completion");
    expect(source).toContain("athlete_and_guardian");
    expect(source).toContain("athlete_self");
    expect(source).toContain("guardian");
    expect(source).toContain("ON CONFLICT (id) DO NOTHING");
    expect(source).toContain("account_status = 'active'");
    expect(source).toContain(PRIVATE_TASK_DELIVERY_TITLE);
    expect(source).toContain(PRIVATE_TASK_DELIVERY_BODY);
    expect(source).not.toContain("operator_verified");
    expect(source).not.toContain("users.role");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toMatch(/insert\s+into\s+app_reports/i);
    expect(source).not.toContain("intelligence_snapshots");
    expect(source).not.toContain("nodemailer");
    expect(source).not.toContain("twilio");
    expect(source).not.toMatch(/\bsms\b/i);
    expect(typeof listPrivateOperatingTaskDeliveries).toBe("function");
  });
});
