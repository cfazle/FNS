export interface TestResult {
  name: string;
  [key: string]: any;
}

export interface TestRun {
  stats: {
    suites: number;
    tests: number;
    passes: number;
    pending: number;
    failures: number;
    start?: string;
    end?: string;
    duration?: number; // milliseconds
  };
  environment?: string;
  startedAt?: string;
  results?: TestResult[];
}

export interface ProcessedStats {
  total: number;
  passed: number;
  failed: number;
  pending: number;
  duration: number; // in seconds
}

// ----------------- PROCESS MULTI-ENV RESULTS -----------------
export function processTestResults(data: TestRun[] | any): ProcessedStats {
  const runs: TestRun[] = Array.isArray(data) ? data : [data];

  let total = 0;
  let passed = 0;
  let failed = 0;
  let pending = 0;
  let duration = 0;

  runs.forEach((run) => {
    const stats = run.stats;
    if (stats) {
      total += stats.tests || 0;
      passed += stats.passes || 0;
      failed += stats.failures || 0;
      pending += stats.pending || 0;
      duration += stats.duration || 0;
    }
  });

  const durationInSeconds = Math.round(duration / 1000);

  return {
    total,
    passed,
    failed,
    pending,
    duration: durationInSeconds,
  };
}

// ----------------- GET DASHBOARD DATA GROUPED BY ENV -----------------
export function getDashboardData(rawData: TestRun[]): Record<string, ProcessedStats> {
  const envMap: Record<string, TestRun[]> = {};

  rawData.forEach(run => {
    const env = run.environment || "Unknown";
    if (!envMap[env]) envMap[env] = [];
    envMap[env].push(run);
  });

  const dashboardData: Record<string, ProcessedStats> = {};
  Object.entries(envMap).forEach(([env, runs]) => {
    dashboardData[env] = processTestResults(runs);
  });

  return dashboardData;
}




