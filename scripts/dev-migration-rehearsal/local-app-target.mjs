/** Loopback identity checks for the local application database. No credentials. */

export const LOCAL_APP_DATABASE = "athlete_houze_transfer_dev";
export const LOCAL_APP_PORT = 55440;
export const LOCAL_APP_CONTAINER = "houze-transfer-app-db";

export function assertLocalAppAdminUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Local application database URL is not a URL");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("Local application database requires postgres");
  }
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error("Local application database must be loopback");
  }
  if (url.port !== String(LOCAL_APP_PORT)) {
    throw new Error("Local application database must use its dedicated loopback port");
  }
  if (decodeURIComponent(url.pathname) !== `/${LOCAL_APP_DATABASE}`) {
    throw new Error("Local application database name is not athlete_houze_transfer_dev");
  }
  if (url.username !== "postgres" || !url.password || url.search || url.hash) {
    throw new Error("Local application database URL must be the loopback admin user without query parameters");
  }
  return url;
}
