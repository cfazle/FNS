/**
 * runAllEnvs.js — Production Version (No Mochawesome)
 * Rolling 72-hour window, live streaming, stable
 */

const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const express = require("express");
const WebSocket = require("ws");
require("dotenv").config();

// ---------------- CONFIG ----------------
const environments = ["FQT", "STAGING", "SIT", "PROD"];

const specFiles = [
  "ccr.spec.cy.ts",
  "niws.spec.cy.ts",
  "aidap.spec.cy.ts",
  "nms-api.spec.cy.ts",
  "xml-query.spec.cy.ts",
  "nds.spec.cy.ts",
  "tfr-api.spec.cy.ts",
];

const DASHBOARD_PORT = 5173;
const API_PORT = 8082;

const ONE_HOUR = 60 * 60 * 1000;
const HISTORY_WINDOW_MS = 72 * ONE_HOUR;

const dashboardDataDir = path.join(__dirname, "report-dashboard", "src", "data");
const dashboardFile = path.join(dashboardDataDir, "cypress-all-test-results.json");

// ---------------- CRASH PROTECTION ----------------
process.on("unhandledRejection", err => {
  console.error("UNHANDLED REJECTION:", err);
});

process.on("uncaughtException", err => {
  console.error("UNCAUGHT EXCEPTION:", err);
});

// ---------------- INIT ----------------
if (!fs.existsSync(dashboardDataDir)) {
  fs.mkdirSync(dashboardDataDir, { recursive: true });
}

// ---------------- PRUNE OLD DATA ----------------
function pruneOldData(data) {
  if (!data || !data.results) return data;

  const cutoff = Date.now() - HISTORY_WINDOW_MS;

  data.results = data.results.filter(r =>
    new Date(r.timestamp).getTime() >= cutoff
  );

  if (data.history) {
    data.history = data.history.filter(r =>
      new Date(r.timestamp).getTime() >= cutoff
    );
  }

  if (data.recentActivity) {
    data.recentActivity = data.recentActivity.filter(r =>
      new Date(r.timestamp).getTime() >= cutoff
    );
  }

  return data;
}

// ---------------- SAFE READ ----------------
function readDashboardSafe() {
  try {
    if (!fs.existsSync(dashboardFile)) return null;

    let data = JSON.parse(fs.readFileSync(dashboardFile, "utf8"));

    data = pruneOldData(data);

    return data;
  } catch (e) {
    console.warn("⚠️ Failed to read/prune dashboard file");
    return null;
  }
}

// ---------------- APPEND RESULTS ----------------

function appendResultsInternal(newRun, env) {
  let data = readDashboardSafe() || {
    results: [],
    recentActivity: [],
    envSummary: {},
    stats: {},
    totalTests: 0,
    passRate: "0.0",
    avgDuration: "0.0",
    updatedAt: null,
  };

  // Deduplicate: only append if not already exists
  const exists = data.results.some(r =>
    r.runId === newRun.runId ||
    (r.environment === env && r.specs?.[0] === newRun.specs?.[0])
  );
  if (exists) return;

  data.results.push(newRun);

  // Update envSummary
  const envSum = data.envSummary[env] || { runs: 0, tests: 0, passes: 0, failures: 0, pending: 0, duration: 0 };
  envSum.runs += 1;
  envSum.tests += newRun.totalTests || 0;
  envSum.passes += newRun.passed || 0;
  envSum.failures += newRun.failed || 0;
  envSum.duration += newRun.duration || 0;
  envSum.passRate = envSum.tests > 0 ? ((envSum.passes / envSum.tests) * 100).toFixed(1) : "0.0";
  envSum.avgDuration = envSum.tests > 0 ? (envSum.duration / envSum.tests).toFixed(1) : "0.0";
  data.envSummary[env] = envSum;

  // Update global stats
  const allRuns = data.results.length;
  const totalTests = data.results.reduce((sum, r) => sum + (r.totalTests || 0), 0);
  const totalPasses = data.results.reduce((sum, r) => sum + (r.passed || 0), 0);
  const totalFailures = data.results.reduce((sum, r) => sum + (r.failed || 0), 0);
  const totalDuration = data.results.reduce((sum, r) => sum + (r.duration || 0), 0);

  data.stats = { runs: allRuns, tests: totalTests, passes: totalPasses, failures: totalFailures, pending: 0, duration: totalDuration };
  data.totalTests = totalTests;
  data.passRate = totalTests > 0 ? ((totalPasses / totalTests) * 100).toFixed(1) : "0.0";
  data.avgDuration = totalTests > 0 ? (totalDuration / totalTests).toFixed(1) : "0.0";
  data.updatedAt = new Date().toISOString();

  fs.writeFileSync(dashboardFile, JSON.stringify(data, null, 2));
}

// ---------------- API + WEBSOCKET ----------------
async function startApiServer() {
  const app = express();
  app.use(express.json());
  app.use(require("cors")());
  app.use("/data", express.static(dashboardDataDir));

  const server = app.listen(API_PORT, () =>
    console.log(`📡 API Server running at http://localhost:${API_PORT}`)
  );

  const wss = new WebSocket.Server({ server });
  const clients = new Set();

  wss.on("connection", ws => {
    clients.add(ws);
    const data = readDashboardSafe();
    if (data) ws.send(JSON.stringify({ type: "file-update", data }));
    ws.on("close", () => clients.delete(ws));
  });

  return { broadcast: payload => clients.forEach(ws => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(payload))) };
}

// ---------------- RUN CYPRESS ----------------
function runCypressLive(env, spec, api) {
  return new Promise((resolve, reject) => {
    console.log(`🚀 Running Cypress → ENV=${env}, SPEC=${spec}`);

    const cmd = ["npx", "cypress", "run", "--env", `ENV=${env},SPEC_NAME=${spec}`, "--spec", `cypress/e2e/${spec}`];
    const proc = spawn(cmd[0], cmd.slice(1), { shell: true });

    proc.on("error", err => { console.error("❌ Failed to start Cypress:", err); reject(err); });

    let buffer = "";
    proc.stdout.on("data", data => {
      buffer += data.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop();
      lines.forEach(line => {
        if (line.trim()) api.broadcast({ type: "live-log", env, spec, line: line.trim() });
      });
    });

    proc.on("close", async (code) => {
      console.log(`🔚 Cypress finished: ${env} / ${spec} (code=${code})`);

      const data = readDashboardSafe();
      const exists = data?.results?.some(r => r.specs?.includes(spec) && r.environment === env);

      if (!exists) {
        console.warn(`⚠️ Missing results for ${spec} → injecting fallback`);
        appendResultsInternal({
          runId: `${Date.now()}-${spec}`,
          timestamp: new Date().toISOString(),
          environment: env,
          browserName: "unknown",
          cypressVersion: "unknown",
          totalTests: 0,
          passed: 0,
          failed: 1,
          duration: 0,
          avgDuration: 0,
          testResults: [],
          specs: [spec],
        }, env);
      }

      resolve();
    });
  });
}

// ---------------- MAIN LOOP ----------------

async function main() {
  const api = await startApiServer();

  console.log("🚀 Starting Dashboard…");
  spawn("npm", ["run", "dev"], { cwd: path.join(__dirname, "report-dashboard"), stdio: "inherit", shell: true });

  while (true) {
    console.log("🔁 Starting full environment/spec cycle...");
    for (const env of environments) {
      for (const spec of specFiles) {
        try { await runCypressLive(env, spec, api); }
        catch (e) { console.error(`❌ Error (${env}, ${spec}):`, e.message); }
      }
    }
    console.log("⏳ Waiting 1 hour before next cycle...\n");
    await new Promise(resolve => setTimeout(resolve, ONE_HOUR));
  }
}

main();







