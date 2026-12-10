/**
 * One timeout for every wait that depends on the staging backend (Render free tier: cold starts of
 * 30-50 s, add-to-cart / checkout steps of 15-40 s under load). Override with PW_SERVER_TIMEOUT_MS.
 * Short optional probes (isVisible with 1-5 s) keep their own small values.
 */
export const SERVER_TIMEOUT = Number(process.env.PW_SERVER_TIMEOUT_MS || 60_000);
