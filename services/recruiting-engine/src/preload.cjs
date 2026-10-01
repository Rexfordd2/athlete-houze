"use strict";

/**
 * Redirect `server-only` to a no-op so shared recruiting-board modules can run
 * in this plain Node service (tsx loads them via CommonJS).
 */
const Module = require("node:module");
const path = require("node:path");

const stubPath = path.join(__dirname, "stubs", "server-only.cjs");
const originalResolveFilename = Module._resolveFilename;

Module._resolveFilename = function resolveServerOnlyStub(
  request,
  parent,
  isMain,
  options,
) {
  if (request === "server-only") {
    return stubPath;
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};
