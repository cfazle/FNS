import express from "express";
import path from "path";
import fs from "fs/promises";
import http from "http";
import { WebSocketServer } from "ws";
import chokidar from "chokidar";
import net from "net";
import cors from "cors";

// -------------------- Types --------------------
interface TestStats {
  start?: string;
  duration?: number;
  passes?: number;
  failures?: number;
  tests?: number;
  pending?: number;
  cypressVersion?: string;
}

interface TestResult {
  title: string;
  fullTitle: string;
  state: "passed" | "failed" | "pending";
  duration?: number;
  file?: string;
  err?: any;
}

interface TestRun {
  runId?: string;
  environment?: string;
  specs?: string[];
  totalTests?: number;
  passed?: number;
  failed?: number;
  duration?: number;
  avgDuration?: number;
  testResults?: TestResult[];
  browserName?: string;
  cypressVersion?: string;
  timestamp?: string;
  stats?: TestStats;
}

interface EnvSummaryEntry {
  runs: number;
  tests: number;
  passes: number;
  failures: number;
  duration?: number;
  avgDuration?: string;
  passRate?: string;
  specs?: string[];
}

interface DashboardData {
  results: TestRun[];
  envSummary: Record<string, EnvSummaryEntry>;
  stats?: TestStats;
  totalTests?: number;
  passRate?: string;
  avgDuration?: string;
  recentActivity?: TestRun[];
  cypressInfo?: { browser: string; cypressVersion: string };
  lastRun?: string | null;
  updatedAt?: string;
}

// -------------------- Paths & Ports --------------------
const __dirnameSafe = path.resolve();
const DATA_FILE = path.join(
  __dirnameSafe,
  "report-dashboard",
  "src",
  "data",
  "cypress-all-test-results.json"
);
const PORT_FILE = path.join(__dirnameSafe, "server-port.json");
const DEFAULT_PORT = 8082;

// -------------------- Helpers --------------------
async function readTestData(): Promise<DashboardData> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    return JSON.parse(raw) as DashboardData;
  } catch {
    return { results: [], envSummary: {} };
  }
}

async function findAvailablePort(basePort: number): Promise<number> {
  const maxPort = basePort + 20;
  for (let port = basePort; port <= maxPort; port++) {
    const available = await new Promise<boolean>((resolve) => {
      const tester = net
        .createServer()
        .once("error", () => resolve(false))
        .once("listening", () => tester.close(() => resolve(true)))
        .listen(port);
    });
    if (available) return port;
  }
  throw new Error(`No available ports between ${basePort} and ${maxPort}`);
}

async function writePortFile(port: number) {
  try {
    await fs.writeFile(PORT_FILE, JSON.stringify({ port }), "utf8");
  } catch (err) {
    console.error("❌ Failed to write server-port.json:", err);
  }
}

// -------------------- Aggregate Data --------------------
function aggregateDashboardData(data: DashboardData): DashboardData {
  const results: TestRun[] = Array.isArray(data.results) ? data.results : [];

  const envSummary: Record<string, EnvSummaryEntry> = {};
  let totalTests = 0;
  let totalPasses = 0;
  let totalFailures = 0;
  let totalDuration = 0;

  results.forEach((run) => {
    const env = run.environment || "Unknown";

    const tr: TestResult[] = Array.isArray(run.testResults) ? run.testResults : [];

    run.totalTests = tr.length;
    run.passed = tr.filter((t) => t.state === "passed").length;
    run.failed = tr.filter((t) => t.state === "failed").length;
    run.duration = tr.reduce((acc, t) => acc + (t.duration || 0), 0);
    run.avgDuration = run.totalTests ? run.duration / run.totalTests : 0;

    if (!Array.isArray(run.specs)) run.specs = [];

    if (!envSummary[env]) {
      envSummary[env] = {
        runs: 0,
        tests: 0,
        passes: 0,
        failures: 0,
        duration: 0,
        specs: []
      };
    }

    envSummary[env].runs++;
    envSummary[env].tests += run.totalTests;
    envSummary[env].passes += run.passed;
    envSummary[env].failures += run.failed;
    envSummary[env].duration = (envSummary[env].duration || 0) + (run.duration || 0);

    run.specs.forEach((s) => {
      if (!envSummary[env].specs!.includes(s)) envSummary[env].specs!.push(s);
    });

    totalTests += run.totalTests;
    totalPasses += run.passed;
    totalFailures += run.failed;
    totalDuration += run.duration || 0;
  });

  // Compute passRate & avgDuration per env
  Object.keys(envSummary).forEach((key) => {
    const entry = envSummary[key];
    entry.passRate = entry.tests ? ((entry.passes / entry.tests) * 100).toFixed(1) : "0.0";
    entry.avgDuration = entry.runs ? ((entry.duration || 0) / entry.runs).toFixed(1) : "0.0";
  });

  const recentActivity = results.slice(-10).reverse();

  const lastRun = results[results.length - 1] || null;

  return {
    results,
    envSummary,
    stats: lastRun?.stats,
    totalTests,
    passRate: totalTests ? ((totalPasses / totalTests) * 100).toFixed(1) : "0.0",
    avgDuration: results.length ? (totalDuration / results.length).toFixed(1) : "0.0",
    recentActivity,
    cypressInfo: {
      browser: lastRun?.browserName || "N/A",
      cypressVersion: lastRun?.cypressVersion || "N/A"
    },
    lastRun: lastRun?.timestamp || null,
    updatedAt: new Date().toISOString()
  };
}

// -------------------- Server --------------------
async function startServer() {
  const app = express();
  app.use(cors({ origin: "*", methods: ["GET", "POST"], allowedHeaders: ["Content-Type"] }));
  app.use(express.json());
  app.use(express.static(path.join(__dirnameSafe, "report-dashboard", "src", "data")));

  app.get("/api/get-test-results", async (_req, res) => {
    const rawData = await readTestData();
    const data = aggregateDashboardData(rawData);
    res.json(data);
  });

  app.post("/api/generate-report-summary", async (_req, res) => {
    const rawData = await readTestData();
    const data = aggregateDashboardData(rawData);
    res.json(data);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  wss.on("connection", async (ws) => {
    console.log("✅ WebSocket client connected");
    const rawData = await readTestData();
    const data = aggregateDashboardData(rawData);
    ws.send(JSON.stringify({ type: "file-update", data }));
  });

  function broadcast(obj: any) {
    const message = JSON.stringify(obj);
    wss.clients.forEach((client) => {
      if (client.readyState === 1) client.send(message);
    });
  }

  const watcher = chokidar.watch(DATA_FILE, { ignoreInitial: true });
  watcher.on("change", async () => {
    console.log("📡 Test data changed — broadcasting update");
    const rawData = await readTestData();
    const data = aggregateDashboardData(rawData);
    broadcast({ type: "file-update", data });
  });

  const PORT = await findAvailablePort(DEFAULT_PORT);
  await writePortFile(PORT);
  server.listen(PORT, () => {
    console.log(`✅ Dashboard server running at http://localhost:${PORT}`);
    console.log(`🔗 WebSocket active at ws://localhost:${PORT}/`);
  });
}

// -------------------- Run --------------------
startServer().catch((err) => console.error("❌ Failed to start server:", err));
