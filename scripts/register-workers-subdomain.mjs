import fs from "node:fs";
import path from "node:path";

const accountId = "f484fa199f4b19ae0aa2fe29f35c6e34";
const configPath = path.join(
  process.env.USERPROFILE ?? "",
  "AppData/Roaming/xdg.config/.wrangler/config/default.toml",
);
const config = fs.readFileSync(configPath, "utf8");
const tokenMatch = config.match(/oauth_token = "([^"]+)"/);

if (!tokenMatch) {
  console.error("ERROR: Wrangler OAuth token not found. Run: npx wrangler login");
  process.exit(1);
}

const token = tokenMatch[1];
const headers = {
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
};

const getResponse = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/subdomain`,
  { headers },
);
const getJson = await getResponse.json();

if (getJson.success) {
  console.log(`EXISTING:${getJson.result.subdomain}`);
  process.exit(0);
}

const subdomain = "athlete-houze";
const putResponse = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/subdomain`,
  {
    method: "PUT",
    headers,
    body: JSON.stringify({ subdomain }),
  },
);
const putJson = await putResponse.json();

if (!putJson.success) {
  console.error("ERROR:", JSON.stringify(putJson.errors ?? putJson));
  process.exit(1);
}

console.log(`REGISTERED:${putJson.result.subdomain}`);
