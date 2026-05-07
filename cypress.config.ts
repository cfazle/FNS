import { defineConfig } from "cypress";
import dotenv from "dotenv";
import axios from "axios";
import qs from "qs";
import fs from "fs";
import path from "path";
import { XMLParser } from "fast-xml-parser";
//import { any } from "node_modules/cypress/types/bluebird";
import { error } from "console";

dotenv.config({ path: ".env" });

const DASHBOARD_FILE = path.resolve(
  __dirname,
  "report-dashboard",
  "src",
  "data",
  "cypress-all-test-results.json"
);


if (!fs.existsSync(DASHBOARD_FILE)) {
  console.warn("⚠️ Dashboard file not created yet");
} else {
  console.log("✅ Dashboard updated");
}

/* =====================================================
   TypeScript Interfaces
===================================================== */

interface EnvSummaryEntry {
  runs: number;
  tests: number;
  passes: number;
  failures: number;
  pending: number;
  duration: number;
  passRate?: string;
  avgDuration?: string;
}

interface RunSummary {
  runId: string;
  timestamp: string;
  environment: string;
  browserName: string;
  cypressVersion: string;
  totalTests: number;
  passed: number;
  failed: number;
  duration: number;
  avgDuration: number;
  testResults: any[];
  specs?: string[];
}

interface DashboardData {
  results: RunSummary[];
  recentActivity: any[];
  cypressInfo: { browser: string; cypressVersion: string };
  envSummary: Record<string, EnvSummaryEntry>;
  stats: EnvSummaryEntry;
  totalTests: number;
  passRate: string;
  avgDuration: string;
  updatedAt: string;
}

/* =====================================================
   Helper Functions
===================================================== */

function getAidapConfig(env: string) {
  const cfg: Record<string, any> = {
    STAGING: { url: process.env.AIDAP_API_STAGING_URL, user: process.env.AIDAP_UID, pass: process.env.AIDAP_PASSWORD },
    FQT: { url: process.env.AIDAP_API_FQT_URL_BASE, user: process.env.AIDAP_UID, pass: process.env.AIDAP_PASSWORD },
    SIT: { url: process.env.AIDAP_API_SIT_URL_BASE, user: process.env.AIDAP_UID, pass: process.env.AIDAP_PASSWORD },
    PROD: { url: process.env.AIDAP_API_PROD_URL_BASE, user: process.env.AIDAP_UID, pass: process.env.AIDAP_PASSWORD },
  };
  if (!cfg[env]) throw new Error(`Unknown AIDAP environment: ${env}`);
  return cfg[env];
}

function getNmsBaseUrl(env: string) {
  const urls: Record<string, string | undefined> = {
    STAGING: process.env.NMS_API_STAGING_URL,
    FQT: process.env.NMS_API_FQT_URL,
    SIT: process.env.NMS_API_SIT_URL,
    PROD: process.env.NMS_API_PROD_URL,
  };
  if (!urls[env]) throw new Error(`❌ NMS base URL missing for ENV=${env}`);
  return urls[env]!;
}

/* =====================================================
   NIWS Endpoints (Single Source of Truth)
===================================================== */

const NIWS_ENDPOINTS: Record<string, string | undefined> = {
  STAGING: process.env.NIWS_API_STAGING_URL ? `${process.env.NIWS_API_STAGING_URL}/nmsniws/v1/soap/niws` : undefined,
  FQT: process.env.NIWS_API_FQT_URL ? `${process.env.NIWS_API_FQT_URL}/nmsniws/v1/soap/niws` : undefined,
  SIT: process.env.NIWS_API_SIT_URL ? `${process.env.NIWS_API_SIT_URL}/nmsniws/v1/soap/niws` : undefined,
  PROD: process.env.NIWS_API_PROD_URL ? `${process.env.NIWS_API_PROD_URL}/nmsniws/v1/soap/niws` : undefined,
};

/* =====================================================
   Shared Dashboard Writer (Node-only)
===================================================== */

function appendResultsInternal(runSummary: RunSummary, env: string, filePath?: string) {
  const target = filePath ? path.resolve(filePath) : DASHBOARD_FILE;
  fs.mkdirSync(path.dirname(target), { recursive: true });

  let data: DashboardData = {
    results: [],
    recentActivity: [],
    cypressInfo: { browser: "Unknown", cypressVersion: "Unknown" },
    envSummary: {},
    stats: { runs: 0, tests: 0, passes: 0, failures: 0, pending: 0, duration: 0 },
    totalTests: 0,
    passRate: "0.0",
    avgDuration: "0.0",
    updatedAt: new Date().toISOString(),
  };

  if (fs.existsSync(target)) {
    const raw = fs.readFileSync(target, "utf8").trim();
    if (raw) data = { ...data, ...JSON.parse(raw) };
  }

  data.results.push(runSummary);

  const envSummary: Record<string, EnvSummaryEntry> = {};
  for (const r of data.results) {
    const e = r.environment;
    if (!envSummary[e]) {
      envSummary[e] = { runs: 0, tests: 0, passes: 0, failures: 0, pending: 0, duration: 0 };
    }
    envSummary[e].runs++;
    envSummary[e].tests += r.totalTests;
    envSummary[e].passes += r.passed;
    envSummary[e].failures += r.failed;
    envSummary[e].duration += r.duration;
  }

  for (const v of Object.values(envSummary)) {
    v.passRate = v.tests ? ((v.passes / v.tests) * 100).toFixed(1) : "0.0";
    v.avgDuration = v.runs ? (v.duration / v.runs).toFixed(1) : "0.0";
  }

  data.envSummary = envSummary;
  data.stats = Object.values(envSummary).reduce(
    (a, b) => ({
      runs: a.runs + b.runs,
      tests: a.tests + b.tests,
      passes: a.passes + b.passes,
      failures: a.failures + b.failures,
      pending: 0,
      duration: a.duration + b.duration,
    }),
    { runs: 0, tests: 0, passes: 0, failures: 0, pending: 0, duration: 0 }
  );

  data.totalTests = data.stats.tests;
  data.passRate = data.stats.tests ? ((data.stats.passes / data.stats.tests) * 100).toFixed(1) : "0.0";
  data.avgDuration = data.stats.runs ? (data.stats.duration / data.stats.runs).toFixed(1) : "0.0";

  data.cypressInfo = {
    browser: runSummary.browserName || "unknown",
    cypressVersion: runSummary.cypressVersion || "unknown",
  };

  data.updatedAt = new Date().toISOString();
  fs.writeFileSync(target, JSON.stringify(data, null, 2), "utf8");
}

/* =====================================================
   Cypress Configuration
===================================================== */

export default defineConfig({
  e2e: {
    specPattern: "cypress/e2e/**/*.cy.{js,ts}",
    supportFile: "cypress/support/e2e.{js,ts}",

    //reporter: "mochawesome",
    reporter: "spec",
    reporterOptions: {
      reportDir: path.resolve(__dirname, "report-dashboard", "src", "data"),
      overwrite: true,
      html: false,
      json: true,
      timestamp: false,
    },

    setupNodeEvents(on, config) {
      const env = (config.env?.ENV || process.env.ENV || "STAGING").toUpperCase();
      console.log("🌎 Cypress ENV:", env);

      // --------------------- NMS ---------------------
      const nmsBaseUrl = getNmsBaseUrl(env);
      config.baseUrl = nmsBaseUrl;
      config.env.NMS_API_BASE = nmsBaseUrl;
      config.env.NMS_AUTH_URL = `${nmsBaseUrl}/v1/auth/token`;

      // --------------------- CCR ---------------------
      const CCR_URLS: Record<string, string | undefined> = {
        STAGING: process.env.CCR_API_STAGING_URL,
        FQT: process.env.CCR_API_FQT_URL,
        SIT: process.env.CCR_API_SIT_URL,
        PROD: process.env.CCR_API_PROD_URL,
      };
      config.env.CCR_URL = CCR_URLS[env];
      config.env.CCR_UID = process.env.CCR_UID;
      config.env.CCR_PASSWORD = process.env.CCR_PASSWORD;
      if (!config.env.CCR_URL) throw new Error(`❌ CCR URL missing for ENV=${env}`);

      // --------------------- XML QUERY ---------------------
      const XML_URLS: Record<string, string | undefined> = {
        STAGING: process.env.XML_QUERY_API_STAGING_URL,
        FQT: process.env.XML_QUERY_API_FQT_URL,
        SIT: process.env.XML_QUERY_API_SIT_URL,
        PROD: process.env.XML_QUERY_API_PROD_URL,
      };
      config.env.XML_QUERY_API_URL = XML_URLS[env];
      if (!config.env.XML_QUERY_API_URL) throw new Error(`❌ XML Query URL missing for ENV=${env}`);

      // --------------------- NIWS ---------------------
      config.env.NIWS_URL = NIWS_ENDPOINTS[env];
      config.env.NIWS_USER = process.env.NIWS_USER;
      config.env.NIWS_PASSWORD = process.env.NIWS_PASSWORD;
      if (!config.env.NIWS_URL) throw new Error(`❌ NIWS URL missing for ENV=${env}`);

      // --------------------- AIDAP ---------------------
      const aidap = getAidapConfig(env);
      config.env.AIDAP_URL = aidap.url;
      config.env.AIDAP_USER = aidap.user;
      config.env.AIDAP_PASS = aidap.pass;

      // --------------------- NDS ---------------------
      const ndsKeyMap: Record<string, string | undefined> = {
        STAGING: process.env.NDS_API_STAGING_KEY,
        FQT: process.env.NDS_API_FQT_KEY,
        PROD: process.env.NDS_API_PROD_KEY,
        SIT:  process.env.NDS_API_SIT_KEY,
      };
      const ndsUrlMap: Record<string, string | undefined> = {
        STAGING: process.env.NDS_API_STAGING_URL,
        FQT: process.env.NDS_API_FQT_URL,
        PROD: process.env.NDS_API_PROD_URL,
        SIT:  process.env.NDS_API_SIT_URL,
      };
      config.env.NDS_KEY = ndsKeyMap[env];
      config.env.NDS_URL = ndsUrlMap[env];
      if (!config.env.NDS_KEY || !config.env.NDS_URL) throw new Error(`❌ NDS config missing for ENV=${env}`);

      // --------------------- TFR ---------------------
      const tfrEndpoints: Record<string, any> = ["STAGING", "FQT", "SIT", "PROD"].reduce((acc, e) => {
        acc[e] = {
          baseUrl: process.env[`TFR_API_BASE_${e}`],
          authUrl: process.env[`TFR_AUTH_URL_${e}`],
          key: process.env[`TFR_API_KEY_${e}`],
          secret: process.env[`TFR_API_SECRET_${e}`],
        };
        return acc;
      }, {} as Record<string, any>);

      const tfr = tfrEndpoints[env];
      // if (!tfr || !tfr.baseUrl || !tfr.authUrl || !tfr.key || !tfr.secret) {
      //   throw new Error(`❌ TFR config missing for ENV=${env}!\n${JSON.stringify(tfr, null, 2)}`);
      // }

      if (tfr?.baseUrl && tfr?.authUrl && tfr?.key && tfr?.secret) {
        config.env.TFR_API_BASE = tfr.baseUrl;
        config.env.TFR_AUTH_URL = tfr.authUrl;
        config.env.TFR_API_KEY = tfr.key;
        config.env.TFR_API_SECRET = tfr.secret;
      } else {
        console.warn(`⚠️ TFR config not defined for ENV=${env} (skipping TFR setup)`);
      }
      // config.env.TFR_API_BASE = tfr.baseUrl;
      // config.env.TFR_AUTH_URL = tfr.authUrl;
      // config.env.TFR_API_KEY = tfr.key;
      // config.env.TFR_API_SECRET = tfr.secret;

      // --------------------- TASKS ---------------------
      on("task", {
        parseXml(xmlString: string) {
          const parser = new XMLParser({ ignoreAttributes: false });
          return parser.parse(xmlString);
        },

        async getBearerToken({ svc, env }: { svc: "NMS" | "TFR"; env?: string }) {
          const e = (env || config.env.ENV || "STAGING").toUpperCase();
          let authUrl: string, key: string, secret: string;

          switch (svc) {
            case "NMS":
              authUrl = config.env.NMS_AUTH_URL!;
              key = config.env.NMS_API_KEY!;
              secret = config.env.NMS_API_SECRET!;
              break;
            case "TFR":
              authUrl = config.env.TFR_AUTH_URL!;
              key = config.env.TFR_API_KEY!;
              secret = config.env.TFR_API_SECRET!;
              break;
            default:
              throw new Error(`❌ Unknown service requested: ${svc}`);
          }

          const resp = await axios.post(
            authUrl,
            qs.stringify({ grant_type: "client_credentials" }),
            { auth: { username: key, password: secret }, headers: { "Content-Type": "application/x-www-form-urlencoded" } }
          );

          return resp.data.access_token;
        },

        appendResults({ runSummary, filePath }) {
          appendResultsInternal(runSummary, env, filePath);
          return null;
        },

        // --------------------- NEW TASK ---------------------
        async makeLongPostApiRequest({ url, body, headers }) {
          try {
            const response = await axios.post(url, body, {
              headers,
              maxBodyLength: Infinity,
              validateStatus: () => true, // 🚨 CRITICAL: do not auto-throw on 4xx/5xx
            });

            return {
              status: response.status,
              headers: response.headers,
              body: response.data,
            };

          } catch (error: any) {
            return {
              status: error.response.status,
              headers: error.response.headers,
              body: error.response.data,
            };
          }

          throw error;
        },

        // For CCR spec
        resetTestResults() {
          console.log("🧹 Resetting test results...");
          // If you need to clear a JSON/CSV file or in-memory store, do it here
          // Example: reset a local file
          try {
            const filePath = path.resolve(__dirname, "report-dashboard/src/data/results.json");
            if (fs.existsSync(filePath)) fs.writeFileSync(filePath, JSON.stringify([]));
            return null;
          } catch (err) {
            console.error("Failed to reset test results:", err);
            throw err;
          }
        },

        // For NIWS spec
        recordTestResult({ testName, status }: { testName: string; status: string }) {
          console.log(`📌 Recording test result: ${testName} => ${status}`);
          // Optional: write to a file, append to JSON, or just log
          return null;
        },
      });

      // --------------------- AFTER SPEC ---------------------
      on("after:spec", (spec, results) => {
        if (!results) return;

        const testResults =
          results.tests?.map((t: any) => ({
            title: t.title.join(" "),
            state: t.state,
            duration: t.attempts?.[0]?.duration ?? 0,
            reason: t.displayError || "N/A",
            file: spec.name,
          })) ?? [];

        appendResultsInternal(
          {
            runId: `${Date.now()}`,
            timestamp: new Date().toISOString(),
            environment: env,
            browserName: config.browser?.name ?? "unknown",
            cypressVersion: "unknown",
            totalTests: results.stats?.tests ?? testResults.length,
            passed: results.stats?.passes ?? 0,
            failed: results.stats?.failures ?? 0,
            duration: results.stats?.duration ?? 0,
            avgDuration: (results.stats?.tests && results.stats.duration)
              ? results.stats.duration / results.stats.tests
              : 0,
            testResults,
            specs: [spec.name],
          },
          env
        );
      });

      return config;
    },
  },
});
