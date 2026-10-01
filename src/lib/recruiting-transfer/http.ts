/**
 * HTTP receiver for POST /api/integrations/athlete-houze/recruiting-events.
 * Lost-ack simulation closes the socket only when development faults are on
 * and the server is bound to loopback.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import {
  RECRUITING_TRANSFER_ROUTE,
  parseRecruitingTransferEvent,
  verifyRecruitingTransferRequest,
} from "./contract";
import { commitRecruitingEvent, type BeginClient } from "./nil-receiver";

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 65_536) throw new Error("PAYLOAD_TOO_LARGE");
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const raw = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(raw),
  });
  res.end(raw);
}

export async function handleRecruitingTransferRequest(
  client: BeginClient,
  input: {
    method: string | undefined;
    url: string | undefined;
    rawBody: string;
    signatureHeader: string | null | undefined;
    timestampHeader: string | null | undefined;
    secret: string;
    nowMs?: number;
  },
): Promise<{ status: number; body: unknown }> {
  if (input.method !== "POST") return { status: 405, body: { error: "Method not allowed" } };
  const path = (input.url ?? "").split("?")[0];
  if (path !== RECRUITING_TRANSFER_ROUTE) {
    return { status: 404, body: { error: "Not found" } };
  }
  const auth = verifyRecruitingTransferRequest({
    rawBody: input.rawBody,
    signatureHeader: input.signatureHeader,
    timestampHeader: input.timestampHeader,
    secret: input.secret,
    nowMs: input.nowMs,
  });
  if (!auth.ok) return { status: 401, body: { error: "Unauthorized" } };
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(input.rawBody);
  } catch {
    return { status: 400, body: { error: "Invalid JSON" } };
  }
  const parsed = parseRecruitingTransferEvent(parsedJson);
  if (!parsed.ok) return { status: 400, body: { error: parsed.error } };
  const ack = await commitRecruitingEvent(client, parsed.event);
  return { status: 200, body: ack };
}

export async function startRecruitingReceiver(input: {
  client: BeginClient;
  secret: string;
  faults: boolean;
}): Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer(async (req, res) => {
    try {
      const rawBody = await readBody(req);
      const dropAck =
        input.faults &&
        req.headers["x-ah-dev-drop-ack"] === "1";
      if (dropAck) {
        const handled = await handleRecruitingTransferRequest(input.client, {
          method: req.method,
          url: req.url,
          rawBody,
          signatureHeader: header(req, "x-ah-signature"),
          timestampHeader: header(req, "x-ah-timestamp"),
          secret: input.secret,
        });
        if (handled.status !== 200) {
          sendJson(res, handled.status, handled.body);
          return;
        }
        req.socket.destroy();
        return;
      }
      const handled = await handleRecruitingTransferRequest(input.client, {
        method: req.method,
        url: req.url,
        rawBody,
        signatureHeader: header(req, "x-ah-signature"),
        timestampHeader: header(req, "x-ah-timestamp"),
        secret: input.secret,
      });
      sendJson(res, handled.status, handled.body);
    } catch (error) {
      const message = error instanceof Error ? error.message : "receiver error";
      sendJson(res, message === "PAYLOAD_TOO_LARGE" ? 413 : 500, {
        error: message === "PAYLOAD_TOO_LARGE" ? "Payload too large" : "Receiver error",
      });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  if (!address || address.address !== "127.0.0.1") {
    server.close();
    throw new Error("receiver must bind to 127.0.0.1");
  }
  return {
    url: `http://127.0.0.1:${address.port}${RECRUITING_TRANSFER_ROUTE}`,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

function header(req: IncomingMessage, name: string): string | null {
  const value = req.headers[name];
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}
