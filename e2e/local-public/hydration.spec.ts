import { expect, test } from "@playwright/test";
import path from "node:path";

const ARTIFACTS = "/opt/cursor/artifacts";

function watchHydration(page: import("@playwright/test").Page) {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/hydration|did not match|Minified React error #418|#423|#425/i.test(text)) {
      problems.push(text);
    }
  });
  return problems;
}

test("public home, football flow, and sign-in stay hydrated", async ({ page }, testInfo) => {
  const problems = watchHydration(page);
  const width = page.viewportSize()?.width ?? 0;

  await page.goto("/", { waitUntil: "networkidle" });
  const homeLink = page.getByRole("link").first();
  await expect(homeLink).toBeVisible();
  await homeLink.focus();
  await page.keyboard.press("Tab");
  await page.screenshot({
    path: path.join(ARTIFACTS, `public-home-${width}.png`),
    fullPage: false,
  });

  await page.goto("/football", { waitUntil: "networkidle" });
  const control = page.getByRole("button").or(page.getByRole("textbox")).or(page.getByRole("link")).first();
  await expect(control).toBeVisible();
  await control.focus();
  const textbox = page.getByRole("textbox").first();
  if (await textbox.count()) {
    await textbox.click();
    await textbox.fill("A");
    await textbox.press("Backspace");
  } else {
    await page.keyboard.press("Tab");
  }
  await page.screenshot({
    path: path.join(ARTIFACTS, `public-football-${width}.png`),
    fullPage: false,
  });

  await page.goBack();
  await page.goto("/sign-in", { waitUntil: "domcontentloaded" });
  const signInControl = page.getByRole("textbox").or(page.getByRole("button")).or(page.getByRole("link")).first();
  await expect(signInControl).toBeVisible();
  await signInControl.focus();
  await page.keyboard.press("Tab");
  await page.screenshot({
    path: path.join(ARTIFACTS, `public-sign-in-${width}.png`),
    fullPage: false,
  });

  if (width === 1440) {
    await page.context().setOffline(true);
    await page.goto("/football", { waitUntil: "commit" }).catch(() => undefined);
    await page.context().setOffline(false);
    await page.goto("/football", { waitUntil: "networkidle" });
    await expect(page.getByRole("link").or(page.getByRole("button")).first()).toBeVisible();
  }

  expect(problems, testInfo.title).toEqual([]);
});
