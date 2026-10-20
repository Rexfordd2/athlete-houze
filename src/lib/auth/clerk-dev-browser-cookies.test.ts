import { readFileSync } from "node:fs";
import path from "node:path";
import { getCookieSuffix } from "@clerk/shared/keys";
import { describe, expect, it } from "vitest";
import {
  DEV_BROWSER_COPY_COOKIE,
  clerkCookieSuffix,
  devBrowserCopyCookie,
  isDevelopmentPublishableKey,
  repairDevBrowserCookies,
} from "./clerk-dev-browser-cookies";

const SUFFIX = "w22SKxKx";
const SUFFIXED = `__clerk_db_jwt_${SUFFIX}`;
const TOKEN = "dvb_aaa.bbb.ccc";
const SESSION = "__session=s1; __session_w22SKxKx=s1; __client_uat=1; __client_uat_w22SKxKx=1";

describe("Clerk dev-browser cookie repair", () => {
  it("leaves a request carrying both dev-browser cookies unchanged", () => {
    const header = `${SESSION}; __clerk_db_jwt=${TOKEN}; ${SUFFIXED}=${TOKEN}`;
    const repair = repairDevBrowserCookies(header, SUFFIX);
    expect(repair.repaired).toBe("none");
    expect(repair.cookieHeader).toBe(header);
    expect(repair.currentToken).toBe(TOKEN);
    expect(repair.refreshCopy).toBe(true);
  });

  it("restores the suffixed cookie when the SDK has only rewritten the plain one", () => {
    const repair = repairDevBrowserCookies(`${SESSION}; __clerk_db_jwt=${TOKEN}`, SUFFIX);
    expect(repair.repaired).toBe("sibling");
    expect(repair.cookieHeader).toContain(`${SUFFIXED}=${TOKEN}`);
    expect(repair.cookieHeader).toContain(SESSION);
  });

  it("restores the plain cookie when only the suffixed one has been written", () => {
    const repair = repairDevBrowserCookies(`${SESSION}; ${SUFFIXED}=${TOKEN}`, SUFFIX);
    expect(repair.repaired).toBe("sibling");
    expect(repair.cookieHeader).toContain(`__clerk_db_jwt=${TOKEN}`);
  });

  it("restores both from the app-owned copy when the SDK has deleted both", () => {
    const repair = repairDevBrowserCookies(
      `${SESSION}; ${DEV_BROWSER_COPY_COOKIE}=${TOKEN}`,
      SUFFIX,
    );
    expect(repair.repaired).toBe("copy");
    expect(repair.cookieHeader).toContain(`__clerk_db_jwt=${TOKEN}`);
    expect(repair.cookieHeader).toContain(`${SUFFIXED}=${TOKEN}`);
    expect(repair.refreshCopy).toBe(false);
  });

  it("does nothing for a first visit with no dev browser at all", () => {
    const repair = repairDevBrowserCookies(SESSION, SUFFIX);
    expect(repair).toEqual({
      cookieHeader: SESSION,
      repaired: "none",
      currentToken: null,
      refreshCopy: false,
    });
    expect(repairDevBrowserCookies(null, SUFFIX).repaired).toBe("none");
  });

  it("only refreshes the copy when the browser holds a different token", () => {
    const same = repairDevBrowserCookies(
      `__clerk_db_jwt=${TOKEN}; ${SUFFIXED}=${TOKEN}; ${DEV_BROWSER_COPY_COOKIE}=${TOKEN}`,
      SUFFIX,
    );
    expect(same.refreshCopy).toBe(false);
    const rotated = repairDevBrowserCookies(
      `__clerk_db_jwt=new.tok.en; ${SUFFIXED}=new.tok.en; ${DEV_BROWSER_COPY_COOKIE}=${TOKEN}`,
      SUFFIX,
    );
    expect(rotated.refreshCopy).toBe(true);
    expect(rotated.currentToken).toBe("new.tok.en");
  });

  it("ignores values that are not token-shaped instead of copying them", () => {
    const repair = repairDevBrowserCookies(`__clerk_db_jwt=a b,c`, SUFFIX);
    expect(repair.repaired).toBe("none");
    expect(repair.currentToken).toBeNull();
  });

  it("writes the copy as an HttpOnly, Lax, root-scoped cookie", () => {
    expect(devBrowserCopyCookie(TOKEN, true)).toBe(
      `${DEV_BROWSER_COPY_COOKIE}=${TOKEN}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax; Secure`,
    );
    expect(devBrowserCopyCookie(TOKEN, false)).not.toContain("Secure");
  });

  it("derives the same cookie suffix as Clerk", async () => {
    for (const key of ["pk_test_cHJvbW90ZWQtc3BhbmllbC00MDA2LmNsZXJrLmFjY291bnRzLmRldiQ", "pk_test_x"]) {
      expect(await clerkCookieSuffix(key)).toBe(await getCookieSuffix(key));
    }
  });

  it("applies to development keys only", () => {
    expect(isDevelopmentPublishableKey("pk_test_abc")).toBe(true);
    expect(isDevelopmentPublishableKey("pk_live_abc")).toBe(false);
    expect(isDevelopmentPublishableKey(undefined)).toBe(false);
  });

  it("is wired into the middleware ahead of Clerk and gated on development keys", () => {
    const source = readFileSync(path.join(process.cwd(), "src/middleware.ts"), "utf8");
    expect(source).toMatch(/isDevelopmentPublishableKey\(publishableKey\)/);
    expect(source).toMatch(/clerkEdgeMiddleware\(clerkRequest, event\)/);
    expect(source).not.toMatch(/clerkEdgeMiddleware\(request,/);
  });
});
