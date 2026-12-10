// Runs the Postman collection with Newman and writes:
//   reports/logs/newman_<timestamp>.log   - readable run log (every request + assertion + summary)
//   reports/Team04_API_Automation_Report.html  - HTML Extra report
//   reports/Team04_API_Automation_Report.json  - raw Newman JSON report
// Usage: node scripts/run-api-tests.js              (1 iteration, default data)
//        node scripts/run-api-tests.js --ddt        (10 iterations from test_data_checkout.csv)
//        node scripts/run-api-tests.js --synthetic  (MED-84: Sprint 7 synthetic customers,
//              postman/data/medusa_synthetic_customers_newman.csv built by scripts/prepare_newman_dataset.py)
try { require("dotenv").config(); } catch (e) { /* dotenv optional */ }
const newman = require("newman");
const fs = require("fs");
const path = require("path");

const synthetic = process.argv.includes("--synthetic");
const ddt = synthetic || process.argv.includes("--ddt");
const dataFile = synthetic ? "medusa_synthetic_customers_newman.csv" : "test_data_checkout.csv";
const root = path.join(__dirname, "..");
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const logDir = path.join(root, "reports", "logs");
fs.mkdirSync(logDir, { recursive: true });
const logFile = path.join(logDir, `newman_${stamp}${synthetic ? "_synthetic" : ddt ? "_ddt" : ""}.log`);
const log = fs.createWriteStream(logFile);
const line = (s = "") => log.write(`${new Date().toISOString()}  ${s}\n`);

const options = {
  collection: path.join(root, "postman/collections/Team04_Medusa_API_Collection.postman_collection.json"),
  environment: path.join(root, "postman/environments/Medusa_Staging_Env.postman_environment.json"),
  reporters: ["cli", "htmlextra", "json"],
  reporter: {
    htmlextra: {
      export: path.join(root, "reports/Team04_API_Automation_Report.html"),
      title: `Team04 Medusa API Automation Report${synthetic ? " (DDT - Sprint 7 synthetic customers)" : ddt ? " (DDT)" : ""}`,
    },
    json: { export: path.join(root, "reports/Team04_API_Automation_Report.json") },
  },
};
// Optional SLA overrides (used by CI, where the free Render server answers slower from GitHub runners)
const envVar = [];
if (process.env.SLA_MS) envVar.push({ key: "slaMs", value: process.env.SLA_MS });
if (process.env.SLA_WRITE_MS) envVar.push({ key: "slaWriteMs", value: process.env.SLA_WRITE_MS });
// Admin credentials are never committed: they come from .env locally or the GitHub "staging" environment in CI
if (process.env.MEDUSA_ADMIN_EMAIL) envVar.push({ key: "adminEmail", value: process.env.MEDUSA_ADMIN_EMAIL });
if (process.env.MEDUSA_ADMIN_PASSWORD) envVar.push({ key: "adminPassword", value: process.env.MEDUSA_ADMIN_PASSWORD });
if (!process.env.MEDUSA_ADMIN_EMAIL || !process.env.MEDUSA_ADMIN_PASSWORD) {
  console.warn("WARNING: MEDUSA_ADMIN_EMAIL / MEDUSA_ADMIN_PASSWORD not set - admin requests will fail with 401.");
}
if (envVar.length) options.envVar = envVar;
if (ddt) options.iterationData = path.join(root, "postman/data", dataFile);
if (synthetic && !fs.existsSync(options.iterationData)) {
  console.error(`Missing ${path.relative(root, options.iterationData)} - run: python3 scripts/prepare_newman_dataset.py`);
  process.exit(1);
}

line(`=== Team04 Medusa API run started | mode: ${ddt ? `DDT (${dataFile})` : "single run"} ===`);
line(`Collection : ${path.basename(options.collection)}`);
line(`Environment: ${path.basename(options.environment)}`);
line(`SLA        : GET < ${process.env.SLA_MS || "env slaMs (2000)"} ms, POST/DELETE < ${process.env.SLA_WRITE_MS || "env slaWriteMs (5000)"} ms`);

let failures = 0;
newman.run(options)
  .on("beforeIteration", (err, a) => line(`\n----- Iteration ${a.cursor.iteration + 1}/${a.cursor.cycles} -----`))
  .on("request", (err, a) => {
    const req = a.request, res = a.response;
    if (err) return line(`ERROR  ${req.method} ${req.url.toString()} -> ${err.message}`);
    const name = (a.item && a.item.name) ? a.item.name : "  (script request)";
    line(`${String(name).padEnd(32)} ${String(req.method).padEnd(6)} ${req.url.toString()} -> ${res.code} ${res.status} (${res.responseTime} ms, ${res.responseSize} B)`);
  })
  .on("assertion", (err, a) => {
    if (err) { failures++; line(`    FAIL  ${a.assertion}  ->  ${err.message}`); }
    else line(`    PASS  ${a.assertion}`);
  })
  .on("console", (err, a) => line(`    console.${a.level}: ${(a.messages || []).join(" ")}`))
  .on("done", (err, summary) => {
    const s = summary.run.stats, t = summary.run.timings;
    line("\n=== Summary ===");
    for (const k of ["iterations", "requests", "testScripts", "prerequestScripts", "assertions"]) {
      line(`${k.padEnd(18)} executed: ${String(s[k].total).padStart(5)}   failed: ${s[k].failed}`);
    }
    line(`duration           ${((t.completed - t.started) / 1000).toFixed(1)} s, avg response ${Math.round(t.responseAverage)} ms`);
    summary.run.failures.forEach((f, i) =>
      line(`failure ${i + 1}: [${f.source && f.source.name}] ${f.error.test || ""} -> ${f.error.message} (iteration ${f.cursor.iteration + 1})`));
    line(err || summary.run.failures.length ? "RESULT: FAILED" : "RESULT: PASSED (0 failures)");
    log.end(() => {
      console.log(`\nLog file: ${path.relative(root, logFile)}`);
      process.exit(err || summary.run.failures.length ? 1 : 0);
    });
  });
