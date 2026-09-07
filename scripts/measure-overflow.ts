/**
 * Layout measurement sweep across the routes that render without credentials.
 *
 * The accessibility spec measures the retained tool it can reach; this covers
 * the wider set of public routes in one pass so a clipped control or an
 * undersized target is found by measurement rather than by a bug report. The
 * measurement itself is shared with the spec — see
 * `e2e/helpers/measure-layout.ts` for why a document-level scroll check cannot
 * answer this question.
 *
 *   npm run build && npx next start --port 3100
 *   npm run measure:layout -- [--base http://127.0.0.1:3100] [path ...]
 */
import { chromium } from "@playwright/test";
import { measureLayout } from "../e2e/helpers/measure-layout";

/*
 * 200% zoom is expressed as CSS pixels, not as a device pixel ratio: a
 * 1280x1024 screen at 200% leaves a 640x512 CSS viewport, which is what the
 * last entry is. Setting `deviceScaleFactor` instead would change rendering
 * density without changing the layout being measured.
 */
const WIDTHS = [
  { name: "desktop 1440", width: 1440, height: 900 },
  { name: "tablet 768", width: 768, height: 1024 },
  { name: "phone 390", width: 390, height: 844 },
  { name: "small phone 320", width: 320, height: 640 },
  { name: "zoom 200% (1280x1024 screen)", width: 640, height: 512 },
];

/**
 * `targets: false` on the public story pages. The product decision keeps their
 * presentation as it is and fixes only confirmed responsive or navigation
 * defects, so they are measured for clipping but not held to the 44px target
 * size the retained tools are held to.
 */
const DEFAULT_ROUTES: { path: string; targets: boolean }[] = [
  { path: "/", targets: false },
  { path: "/football", targets: false },
  { path: "/investors", targets: false },
  { path: "/investor-deck", targets: false },
  { path: "/investor-package", targets: false },
  { path: "/ecosystem-demo", targets: false },
  { path: "/experience", targets: false },
  { path: "/demo", targets: false },
  { path: "/demo/walkthrough", targets: false },
  { path: "/opportunity-scan", targets: false },
  { path: "/portfolio-preview", targets: false },
  { path: "/founding-athlete", targets: false },
  { path: "/proof-sprint", targets: false },
  { path: "/recruiting-board", targets: false },
  { path: "/privacy", targets: false },
  { path: "/terms", targets: false },
  { path: "/dashboard/highlights", targets: true },
  { path: "/dashboard/highlights?source=x", targets: true },
  { path: "/dashboard/highlights?clip=removed-clip-id", targets: true },
  { path: "/dashboard/highlights?q=zzzz-no-such-athlete", targets: true },
];

async function main() {
  const args = process.argv.slice(2);
  let base = "http://127.0.0.1:3100";
  const paths: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--base") {
      base = args[i + 1] ?? base;
      i += 1;
      continue;
    }
    paths.push(args[i]!);
  }
  const routes =
    paths.length > 0
      ? paths.map((path) => ({ path, targets: true }))
      : DEFAULT_ROUTES;

  const browser = await chromium.launch();
  let problems = 0;

  for (const viewport of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const page = await context.newPage();

    for (const route of routes) {
      const response = await page.goto(`${base}${route.path}`, { waitUntil: "load" });
      const status = response?.status() ?? 0;
      const settled = page.url().replace(base, "");
      const measured = await measureLayout(page);
      const { overflow, clipped, docOverflow } = measured;
      const targets = route.targets ? measured.targets : [];

      const header = `${viewport.name} ${route.path}${
        settled === route.path ? "" : ` -> ${settled}`
      } [${status}]`;
      if (overflow.length === 0 && targets.length === 0 && clipped.length === 0) {
        console.log(`ok   ${header}`);
        continue;
      }
      problems += overflow.length + targets.length + clipped.length;
      console.log(`FAIL ${header} (a document scroll check would read ${docOverflow}px)`);
      for (const item of overflow) {
        console.log(`       overflow  ${item.detail}  ${item.label}`);
      }
      for (const item of clipped) {
        console.log(`       clipped   ${item.detail}  ${item.label}`);
      }
      for (const item of targets) {
        console.log(`       target    ${item.detail}  ${item.label}`);
      }
    }

    await context.close();
  }

  await browser.close();
  console.log(`\n${problems === 0 ? "No" : problems} measured problem(s).`);
  process.exitCode = problems === 0 ? 0 : 1;
}

void main();
