#!/usr/bin/env node
/**
 * Redacted summary of a wrangler tail JSON capture.
 * Prints outcome, method, path (query stripped), cpu/wall time only.
 * Never prints headers, cookies, bodies, or identifiers.
 */
import fs from "node:fs";

const file = process.argv[2] || ".tail-evidence-step3.jsonl";
let raw = fs.readFileSync(file);
let text =
  raw[0] === 0xff && raw[1] === 0xfe ? raw.toString("utf16le") : raw.toString("utf8");
if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

// wrangler --format json emits pretty-printed JSON objects; split by brace depth.
const events = [];
let depth = 0;
let buf = "";
let inString = false;
let escaped = false;
for (const ch of text) {
  if (depth > 0) buf += ch;
  if (inString) {
    if (escaped) escaped = false;
    else if (ch === "\\") escaped = true;
    else if (ch === '"') inString = false;
    continue;
  }
  if (ch === '"') inString = true;
  else if (ch === "{") {
    if (depth === 0) buf = "{";
    depth++;
  } else if (ch === "}") {
    depth--;
    if (depth === 0) {
      try {
        events.push(JSON.parse(buf));
      } catch {}
      buf = "";
    }
  }
}
console.log("events:", events.length);
if (events.length && process.argv.includes("--shape")) {
  const e = events[0];
  console.log("top keys:", Object.keys(e).join(","));
  if (e.event) console.log("event keys:", Object.keys(e.event).join(","));
}
for (const e of events) {
  const req = e.event && e.event.request ? e.event.request : {};
  let path = "-";
  try {
    path = new URL(req.url).pathname;
  } catch {}
  const cpu = e.cpuTimeMs ?? e.cpuTime ?? "n/a";
  const wall = e.wallTimeMs ?? e.wallTime ?? "n/a";
  console.log(
    [e.outcome, req.method || "-", path, `cpu=${cpu}ms`, `wall=${wall}ms`].join(" "),
  );
}
