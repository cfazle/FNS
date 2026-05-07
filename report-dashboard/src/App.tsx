import React, { useEffect, useMemo, useState } from "react";
import "./input.css";
import { Check, X, Clock, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// Define types for tests and specs
type TestItem = { title?: string; fullTitle?: string; state?: string; duration?: number; err?: any };
type SpecEntry = {
  runId?: string;
  timestamp?: string;
  environment?: string;
  specName?: string;
  totalTests?: number;
  passed?: number;
  failed?: number;
  duration?: number;
  tests?: TestItem[];
  [k: string]: any;
};
type DashboardData = {
  results?: any[];
  byEnv?: Record<string, Record<string, SpecEntry>>;
  envSummary?: Record<string, any>;
  stats?: any;
  totalTests?: number;
  passRate?: string;
  avgDuration?: string;
  recentActivity?: any[];
  cypressInfo?: { browser: string; cypressVersion: string };
  updatedAt?: string;
  lastRun?: string | null;
  specs?: string[];
  history?: SpecEntry[]; // ✅ add this line
};

// Define which environments are shown
const ENVIRONMENTS = ["STAGING", "FQT", "SIT", "PROD"];

export default function App() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [apiPort, setApiPort] = useState<number | null>(null);
  const [expandedEnv, setExpandedEnv] = useState<string | null>(null);
  const [expandedActivity, setExpandedActivity] = useState<boolean>(false);
  const [detailsModalOpen, setDetailsModalOpen] = useState<boolean>(false);
  const [modalJson, setModalJson] = useState<any>(null);
  const [modalTitle, setModalTitle] = useState<string>("");
  const [lastRunDate, setLastRunDate] = useState<string>("");

  // Calendar filter state
  const [calendarStart, setCalendarStart] = useState<Date | null>(null);
  const [calendarEnd, setCalendarEnd] = useState<Date | null>(null);

  const [pdfEnvironments, setPdfEnvironments] = useState<string[]>([...ENVIRONMENTS]);

  const isManualRefresh = React.useRef(false);

  // 2️⃣ DATA FETCH FUNCTION


  // 3️⃣ REFRESH HANDLER  ✅ PUT IT HERE
  const refreshData = () => {
    window.location.reload();
  };


  useEffect(() => {
    fetch("/server-port.json")
      .then((res) => res.json())
      .then((p) => { if (p && p.port) setApiPort(p.port); })
      .catch((err) => console.error("Failed to load server-port.json:", err));
  }, []);

  /* ==================== 🔹 Keep calendar end in sync with "now" ==================== */
  useEffect(() => {
    if (calendarEnd === null) {
      setCalendarEnd(new Date());
    }
  }, [data]);

  const utcToET = (utcString: string | undefined | null) => {
    if (!utcString) return "";
    const date = new Date(utcString);
    const options: Intl.DateTimeFormatOptions = {
      timeZone: "America/New_York",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    };
    const parts = new Intl.DateTimeFormat("en-US", options).formatToParts(date);
    const obj: Record<string, string> = {};
    parts.forEach((p) => { if (p.type !== "literal") obj[p.type] = p.value; });
    return `${obj.year}-${obj.month}-${obj.day}T${obj.hour}:${obj.minute}`;
  };

  const toDateTimeLocal = (d: Date) => {
    const pad = (n: number) => n.toString().padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const formatET = (d: Date | null) =>
    d
      ? new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(d)
      : "N/A";

  const normalizeLastRun = (dashboardData: DashboardData | any) => {
    if (!dashboardData) return dashboardData;

    if ((!dashboardData.lastRun || dashboardData.lastRun === "N/A") && Array.isArray(dashboardData.results) && dashboardData.results.length) {
      const timestamps = dashboardData.results
        .map((r: any) => r.timestamp)
        .filter(Boolean)
        .sort();
      dashboardData.lastRun = timestamps.length ? timestamps[timestamps.length - 1] : "N/A";
    }

    if (!dashboardData.history) {
      dashboardData.history = dashboardData.results ?? [];
    }

    return dashboardData;
  };

  // const fetchDashboardData = async () => {
  //   if (!apiPort) return;
  //   try {
  //     const res = await fetch(`http://localhost:${apiPort}/data/cypress-all-test-results.json`);
  //     const json = normalizeLastRun(await res.json());
  //     setData(json);
  //     setLastRunDate(utcToET(json.lastRun));
  //   } catch (err) {
  //     console.error("Failed to fetch dashboard data:", err);
  //   }
  // };

  const fetchDashboardData = async () => {
    if (!apiPort) return;

    try {
      isManualRefresh.current = true; // 🔑 block WS overwrite

      const res = await fetch(
        `http://localhost:${apiPort}/data/cypress-all-test-results.json`,
        { cache: "no-store" } // 🔑 force fresh fetch
      );

      const json = normalizeLastRun(await res.json());
      setData(json);
      setLastRunDate(utcToET(json.lastRun));

      console.log("FETCH EXECUTED AT", new Date().toISOString());
    } catch (err) {
      console.error("Failed to fetch dashboard data:", err);
    } finally {
      setTimeout(() => {
        isManualRefresh.current = false;
      }, 500); // allow WS again
    }
  };


  useEffect(() => {
    fetchDashboardData();

    let ws: WebSocket | null = null;
    if (apiPort) {
      ws = new WebSocket(`ws://localhost:${apiPort}/`);

      // ws.onmessage = (evt) => {
      //   if (isManualRefresh.current) return;
      //   const payload = JSON.parse(evt.data);
      //   const merged = normalizeLastRun(payload.data ?? payload);
      //   setData(merged);
      //   setLastRunDate(utcToET(merged.lastRun));
      //   setCalendarEnd(prev => prev ?? new Date());
      // };

      ws.onmessage = (evt) => {
        if (isManualRefresh.current) return;

        const payload = JSON.parse(evt.data);

        // 🔥 Only update dashboard when full data arrives
        if (payload.type === "file-update" && payload.data) {
          const merged = normalizeLastRun(payload.data);

          setData({ ...merged }); // force new reference
          setLastRunDate(utcToET(merged.lastRun));
          setCalendarEnd(prev => prev ?? new Date());
        }

        // Ignore live-log messages
      };

    }

    return () => ws?.close();
  }, [apiPort]);

  /* ==================== 🔹 Auto-initialize calendar from data ==================== */

  const calendarInitialized = React.useRef(false);
  useEffect(() => {
    if (!data?.history?.length || calendarInitialized.current) return;

    const timestamps = data.history
      .map(r => r.timestamp)
      .filter(Boolean)
      .map(ts => new Date(ts as string))
      .filter(d => !isNaN(d.getTime()));

    if (!timestamps.length) return;

    const minDate = new Date(Math.min(...timestamps.map(d => d.getTime())));
    const maxDate = new Date(Math.max(...timestamps.map(d => d.getTime())));

    //  Only auto-set if user hasn't touched calendar yet
    setCalendarStart(prev => prev ?? minDate);
    setCalendarEnd(prev => prev ?? maxDate);
    //setCalendarStart(minDate);
    //setCalendarEnd(maxDate);

    calendarInitialized.current = true; //  only once


  }, [data]);


  /* ==================== 🔹 Calendar-aware results ==================== */
  const calendarResults = useMemo(() => {
    if (!data?.history) return [];

    const now = Date.now();

    // 🔑 Normalize date logic
    const start = calendarStart?.getTime() ?? null;
    const end =
      calendarEnd?.getTime() ??
      calendarStart?.getTime() ??
      now;

    return data.history.filter(r => {
      if (!r.timestamp) return false;

      const t = new Date(r.timestamp).getTime();

      // 🚫 never include future runs
      if (t > now) return false;

      // 📅 enforce calendar window
      if (start && t < start) return false;
      if (end && t > end) return false;

      return true;
    });
  }, [data?.history, calendarStart, calendarEnd]);

  const lastFilteredRun = useMemo(() => {
    if (!calendarResults.length) return "";
    return utcToET(
      calendarResults
        .map(r => r.timestamp)
        .filter(Boolean)
        .sort()
        .slice(-1)[0]
    );
  }, [calendarResults]);


  /* ==================== Build byEnv from filtered results ==================== */
  // const byEnv = useMemo((): Record<string, Record<string, SpecEntry>> => {
  //   const map: Record<string, Record<string, SpecEntry>> = {};

  //   calendarResults.forEach((r: any) => {
  //     const env = (r.environment ?? "UNKNOWN").toString();
  //     const spec = r.specName || (r.specs && r.specs[0]) || "unknown";

  //     if (!map[env]) map[env] = {};

  //     map[env][spec] = {
  //       runId: r.runId,
  //       timestamp: r.timestamp,
  //       environment: env,
  //       specName: spec,
  //       totalTests: r.totalTests,
  //       passed: r.passed,
  //       failed: r.failed,
  //       duration: r.duration,
  //       tests: r.tests || []
  //     };
  //   });

  //   return map;
  // }, [calendarResults]);


  const byEnv = useMemo((): Record<string, Record<string, SpecEntry[]>> => {
    const map: Record<string, Record<string, SpecEntry[]>> = {};

    calendarResults.forEach((r: any) => {
      const env = (r.environment ?? "UNKNOWN").toString();
      const spec = r.specName || (r.specs && r.specs[0]) || "unknown";

      if (!map[env]) map[env] = {};
      if (!map[env][spec]) map[env][spec] = [];

      map[env][spec].push({
        runId: r.runId,
        timestamp: r.timestamp,
        environment: env,
        specName: spec,
        totalTests: r.totalTests,
        passed: r.passed,
        failed: r.failed,
        duration: r.duration,
        tests: r.tests || []
      });
    });

    return map;
  }, [calendarResults]);



  const summaryStats = useMemo(() => {
    const totalTests = calendarResults.reduce(
      (sum, r: any) => sum + (r.totalTests ?? 0),
      0
    );

    const passed = calendarResults.reduce(
      (sum, r: any) => sum + (r.passed ?? 0),
      0
    );

    const failed = calendarResults.reduce(
      (sum, r: any) => sum + (r.failed ?? 0),
      0
    );

    const avgDuration =
      calendarResults.length > 0
        ? calendarResults.reduce(
          (sum, r: any) => sum + (r.duration ?? 0),
          0
        ) / calendarResults.length
        : 0;

    const passRate =
      totalTests > 0 ? ((passed / totalTests) * 100).toFixed(1) : "0.0";

    return {
      totalTests,
      passed,
      failed,
      passRate,
      avgDuration: avgDuration.toFixed(1),
    };
  }, [calendarResults]);



  const envList = ENVIRONMENTS;

  const openSpecModal = (env: string, spec: string) => {
    const specObj = byEnv?.[env]?.[spec];
    setModalTitle(specObj ? `${env} → ${spec}` : `Spec: ${spec} (no data)`);
    setModalJson(specObj ?? { message: "No details available" });
    setDetailsModalOpen(true);
  };

  const downloadJson = (obj: any, filename = "run.json") => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // const formatError = (err: any) => {
  //   if (!err) return "";
  //   try {
  //     const json = typeof err === "string" ? JSON.parse(err) : err;
  //     return json.message ?? JSON.stringify(err);
  //   } catch { return JSON.stringify(err); }
  // };

  const formatError = (err: any) => {
    if (!err) return "N/A";

    // Hide empty error objects
    if (typeof err === "object" && Object.keys(err).length === 0) {
      return "N/A";
    }

    try {
      if (typeof err === "string") return err;

      return err.message ?? "N/A";
    } catch {
      return "N/A";
    }
  };


  const generatePdf = () => {
    if (!data) return;

    const doc = new jsPDF();
    let yOffset = 10;

    /* ==================== REPORT HEADER ==================== */
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("NMS Test Execution Report", 10, yOffset);
    yOffset += 8;

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Report Period: ${formatET(calendarStart)} to ${formatET(calendarEnd)} (ET)`,
      10,
      yOffset
    );
    yOffset += 6;

    doc.text(`Generated On: ${formatET(new Date())} (ET)`, 10, yOffset);
    yOffset += 10;

    /* ==================== OVERALL SUMMARY ==================== */
    doc.setFontSize(14);
    doc.text("Overall Summary", 10, yOffset);
    yOffset += 6;

    doc.setFontSize(11);
    doc.text(`Total Runs (Filtered): ${calendarResults.length}`, 10, yOffset);
    yOffset += 6;
    doc.text(`Total Tests (Filtered): ${summaryStats.totalTests}`, 10, yOffset);
    yOffset += 6;
    doc.text(`Pass Rate: ${summaryStats.passRate}%`, 10, yOffset);
    yOffset += 6;
    doc.text(`Avg Duration: ${summaryStats.avgDuration}s`, 10, yOffset);
    yOffset += 12;

    /* ==================== PER-ENVIRONMENT ==================== */
    pdfEnvironments.forEach((env) => {
      const specsObj = byEnv?.[env] ?? {};
      const specRunsList = Object.values(specsObj); // SpecEntry[][]

      if (!specRunsList.length) return;

      // ===== ENV TIME WINDOW =====
      const envTimes = specRunsList
        .flatMap((runs) => runs.map((r) => r.timestamp))
        .filter(Boolean)
        .map((t) => new Date(t as string).getTime());

      const envStart = envTimes.length ? new Date(Math.min(...envTimes)) : null;
      const envEnd = envTimes.length ? new Date(Math.max(...envTimes)) : null;

      // ===== ENV SUMMARY STATS =====
      const totalTests = specRunsList.reduce(
        (sum, runs) => sum + runs.reduce((a, r) => a + (r.totalTests ?? 0), 0),
        0
      );

      const passedTests = specRunsList.reduce(
        (sum, runs) => sum + runs.reduce((a, r) => a + (r.passed ?? 0), 0),
        0
      );

      const failedTests = specRunsList.reduce(
        (sum, runs) => sum + runs.reduce((a, r) => a + (r.failed ?? 0), 0),
        0
      );

      const passRate = totalTests ? (passedTests / totalTests) * 100 : 0;

      // ===== ENV SUMMARY HEADER =====
      const PAGE_HEIGHT = doc.internal.pageSize.height;
      const PAGE_MARGIN = 10;

      if (yOffset + 20 > PAGE_HEIGHT - PAGE_MARGIN) {
        doc.addPage();
        yOffset = PAGE_MARGIN;
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(14);
      yOffset += 4; // extra spacing above summary
      doc.text(`${env} Summary`, 10, yOffset);
      yOffset += 6;

      if (envStart && envEnd) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.text(
          `Time Window: ${formatET(envStart)} to ${formatET(envEnd)} (ET)`,
          10,
          yOffset
        );
        yOffset += 5;

        const hours =
          Math.round(((envEnd.getTime() - envStart.getTime()) / 36e5) * 10) / 10;
        doc.text(`Window Length: ${hours} hours`, 10, yOffset);
        yOffset += 5;
      }

      // ===== PASS / FAIL BAR =====
      const barWidth = 100;
      doc.setFillColor(200, 255, 200);
      doc.rect(10, yOffset, barWidth * (passRate / 100), 6, "F");
      doc.setFillColor(255, 200, 200);
      doc.rect(
        10 + barWidth * (passRate / 100),
        yOffset,
        barWidth * ((100 - passRate) / 100),
        6,
        "F"
      );

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(
        `Pass Rate: ${passRate.toFixed(1)}%  Total: ${totalTests}`,
        10,
        yOffset + 12
      );
      yOffset += 18;

      // ===== SPEC RUN DETAILS =====
      doc.setFontSize(14);
      if (yOffset + 14 > PAGE_HEIGHT - PAGE_MARGIN) {
        doc.addPage();
        yOffset = PAGE_MARGIN;
      }
      doc.text(`${env} Runs`, 10, yOffset);
      yOffset += 6;

      Object.entries(specsObj).forEach(([specName, runs]) => {
        runs.forEach((run) => {
          // ===== Extra spacing before spec header =====
          yOffset += 4;

          // ===== Page break if near bottom =====
          if (yOffset + 14 > PAGE_HEIGHT - PAGE_MARGIN) {
            doc.addPage();
            yOffset = PAGE_MARGIN;
          }

          doc.setFontSize(12);
          doc.setFont("helvetica", "bold");
          doc.text(
            `Spec: ${specName} — Timestamp: ${utcToET(run.timestamp)} — Total: ${run.totalTests ?? 0
            }, Passed: ${run.passed ?? 0}, Failed: ${run.failed ?? 0}`,
            10,
            yOffset
          );

          // ===== Move down before table starts =====
          yOffset += 12;


          if (run.tests?.length) {
            // ===== Page break if table might overflow =====
            if (yOffset + run.tests.length * 6 > PAGE_HEIGHT - PAGE_MARGIN) {
              doc.addPage();
              yOffset = PAGE_MARGIN;
            }

            const testRows = run.tests.map((t) => [
              t.title ?? "",
              t.state ?? "",
              t.duration ?? 0,
              formatError(t.err),
            ]);

            autoTable(doc, {
              startY: yOffset,
              head: [["Test Case", "Status", "Duration(ms)", "Reason"]],
              body: testRows,
              theme: "grid",
              headStyles: { fillColor: [100, 149, 237] },
              bodyStyles: { fontSize: 9 },
              didParseCell: (data) => {
                if (data.section === "body" && data.column.index === 1) {
                  const val = String(data.cell.raw ?? "");
                  if (val === "passed") data.cell.styles.fillColor = [200, 255, 200];
                  else if (val === "failed") data.cell.styles.fillColor = [255, 200, 200];
                }
              },
            });

            // ===== Update yOffset after table =====
            yOffset = (doc as any).lastAutoTable?.finalY ?? yOffset + 10;
          } else {
            yOffset += 6;
          }
        });
      });
    });

    doc.save("NMS_Report.pdf");
  };


  if (!data) return <div className="p-6">Loading dashboard...</div>;

  return (
    <div className="p-6 font-sans">
      {/* Container for top section */}
      {/* Top bar container */}
      <div className="relative max-w-4xl mx-auto mb-4">
        {/* Title on top-left */}
        <h1 className="text-2xl font-bold absolute left-0 top-0">
          NMS Monitoring Dashboard
        </h1>

        {/* Refresh button centered */}
        <div className="flex justify-center">
          <button
            className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
            onClick={refreshData}
          >
            Refresh
          </button>
        </div>
      </div>


      {/* Top summary */}
      <div className="flex flex-col md:flex-row gap-4 mb-6 flex-wrap">

        {/* Date/Time Picker Card */}
        <div className="bg-white shadow rounded p-4 flex-[2] min-w-[380px]">
          <div className="flex flex-col md:flex-row gap-4 flex-wrap">
            {/* Start Date/Time */}
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1">Start Date/Time:</label>
              <input
                type="datetime-local"
                value={calendarStart ? toDateTimeLocal(calendarStart) : ""}
                onChange={(e) => setCalendarStart(e.target.value ? new Date(e.target.value) : null)}
                className="border p-2 rounded w-full"
              />
            </div>

            {/* End Date/Time */}
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1">End Date/Time:</label>
              <input
                type="datetime-local"
                max={toDateTimeLocal(new Date())}
                value={calendarEnd ? toDateTimeLocal(calendarEnd) : ""}
                onChange={(e) =>
                  setCalendarEnd(e.target.value ? new Date(e.target.value) : null)
                }
                className="border p-2 rounded w-full"
              />

            </div>
          </div>
        </div>

        {/* Total Runs */}
        <div className="bg-white shadow rounded flex-1 min-w-[150px] p-2 h-20 flex flex-col justify-center">
          <div className="text-sm text-gray-500">Total Runs</div>
          <div className="text-lg font-bold">{calendarResults.length}</div>
        </div>

        {/* Total Tests */}
        <div className="bg-white shadow rounded flex-1 min-w-[150px] p-2 h-20 flex flex-col justify-center">
          <div className="text-sm text-gray-500">Total Tests</div>
          <div className="text-xl font-bold">{summaryStats.totalTests ?? 0}</div>
        </div>

        {/* Pass Rate */}
        <div className="bg-white shadow rounded flex-1 min-w-[150px] p-2 h-20 flex flex-col justify-center">
          <div className="text-sm text-gray-500">Pass Rate</div>
          <div className="text-xl font-bold">{summaryStats.passRate ?? "0.0"}%</div>
        </div>

        {/* Avg Duration */}
        <div className="bg-white shadow rounded flex-1 min-w-[150px] p-2 h-20 flex flex-col justify-center">
          <div className="text-sm text-gray-500">Avg Duration</div>
          <div className="text-xl font-bold">{summaryStats.avgDuration ?? "0.0"}s</div>
        </div>

      </div>


      {/* PDF Export */}
      <div className="mb-6 p-4 bg-gray-50 rounded shadow flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold">Include Environments:</span>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={pdfEnvironments.length === envList.length} onChange={(e) => setPdfEnvironments(e.target.checked ? [...envList] : [])} />
            All
          </label>
          {envList.map((env) => (
            <label key={env} className="flex items-center gap-1">
              <input type="checkbox" checked={pdfEnvironments.includes(env)} onChange={(e) => {
                if (e.target.checked) setPdfEnvironments([...pdfEnvironments, env]);
                else setPdfEnvironments(pdfEnvironments.filter(en => en !== env));
              }} />
              {env}
            </label>
          ))}
        </div>
        <button className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700" onClick={generatePdf}>
          Download PDF
        </button>
      </div>

      {/* Environment Breakdown */}
      <h2 className="text-xl font-semibold mb-2">Environment Breakdown</h2>
      <div className="flex gap-4 mb-6 flex-wrap">
        {envList.map((env) => {
          const specsObj = byEnv?.[env] ?? {};
          const specRuns = Object.values(specsObj); // SpecEntry[][]

          const totalTests = specRuns.reduce(
            (sum, runs) => sum + runs.reduce((a, r) => a + (r.totalTests ?? 0), 0),
            0
          );

          const totalsPassed = specRuns.reduce(
            (sum, runs) => sum + runs.reduce((a, r) => a + (r.passed ?? 0), 0),
            0
          );

          const totalsFailed = specRuns.reduce(
            (sum, runs) => sum + runs.reduce((a, r) => a + (r.failed ?? 0), 0),
            0
          );

          const totalDuration = specRuns.reduce(
            (sum, runs) => sum + runs.reduce((a, r) => a + (r.duration ?? 0), 0),
            0
          );

          const runCount = specRuns.reduce((s, r) => s + r.length, 0) || 1;
          const avgDur = totalDuration / runCount;

          const passPercent = totalTests ? ((totalsPassed / totalTests) * 100).toFixed(1) : "0.0";
          const failPercent = totalTests ? ((totalsFailed / totalTests) * 100).toFixed(1) : "0.0";
          const isExpanded = expandedEnv === env;

          return (
            <div key={env} className="bg-white shadow rounded w-[300px] cursor-pointer mb-4">
              <div className="p-4" onClick={() => setExpandedEnv(isExpanded ? null : env)}>
                <div className="flex items-center justify-between">
                  <div className="font-bold">{env}</div>
                  <div className="text-sm text-gray-500">
                    {Object.keys(specsObj).length} specs
                  </div>
                </div>
                <div className="text-sm">Pass Rate: {passPercent}%</div>
                <div className="text-sm">Avg Duration: {avgDur.toFixed(1)}s</div>

                <div className="mt-2 text-sm flex items-center gap-2 relative">
                  <div className="w-full h-3 bg-gray-200 rounded overflow-hidden">
                    <div className="h-3 bg-green-400" style={{ width: `${passPercent}%` }} />
                    <div className="h-3 bg-red-400 absolute left-0" style={{ width: `${failPercent}%` }} />
                  </div>
                  <span className="text-xs">
                    {totalsPassed} passed / {totalsFailed} failed
                  </span>
                </div>
              </div>

              {isExpanded && (
                <div className="p-2 border-t border-gray-200 text-sm space-y-2 max-h-72 overflow-y-auto">
                  {Object.entries(specsObj).map(([spec, runs]) => {
                    const passed = runs.reduce((s, r) => s + (r.passed ?? 0), 0);
                    const failed = runs.reduce((s, r) => s + (r.failed ?? 0), 0);
                    const lastRun = runs[runs.length - 1];

                    return (
                      <div
                        key={spec}
                        className={`p-2 rounded border ${failed > 0 ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"
                          } flex items-center justify-between`}
                      >
                        <div>
                          <div className="font-medium">
                            <button
                              className="underline text-slate-600 hover:text-teal-500"
                              onClick={() => openSpecModal(env, spec)}
                            >
                              {spec}
                            </button>
                          </div>
                          <div className="text-xs text-gray-600">
                            Last Run: {lastRun?.timestamp ? formatET(new Date(lastRun.timestamp)) : "—"}
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            {passed + failed} tests — {passed} passed / {failed} failed
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {/* Recent Activity */}
      <div className="mt-6">
        <h2
          className="text-xl font-semibold mb-2 cursor-pointer flex items-center gap-2"
          onClick={() => setExpandedActivity(!expandedActivity)}
        >
          Recent Activity {expandedActivity ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </h2>

        {expandedActivity && (
          <div className="grid grid-cols-1 gap-3">
            {envList.map((env) => {
              const specsObj = byEnv?.[env] ?? {};

              // Flatten all runs across all specs for this environment
              const allRuns = Object.values(specsObj).flat();

              // Calculate totals
              const totals = {
                totalTests: allRuns.reduce((sum, r) => sum + (r.totalTests ?? 0), 0),
                passed: allRuns.reduce((sum, r) => sum + (r.passed ?? 0), 0),
                failed: allRuns.reduce((sum, r) => sum + (r.failed ?? 0), 0),
              };

              return (
                <div key={env} className="p-3 bg-white shadow rounded flex flex-col gap-2">
                  <div className="font-medium text-gray-700">{env}</div>
                  {allRuns.length ? (
                    <>
                      {allRuns.map((run, idx) => (
                        <div
                          key={idx}
                          className={`p-2 rounded border ${(run.failed ?? 0) > 0 ? 'border-red-200 bg-red-50' : 'border-green-200 bg-green-50'
                            } flex justify-between items-center`}
                        >
                          <div>
                            <div className="text-sm font-semibold">{run.specName}</div>
                            <div className="text-xs text-gray-500 mt-1">
                              Timestamp: {utcToET(run.timestamp)}
                            </div>
                            <div className="text-xs text-gray-500 mt-1">
                              {(run.totalTests ?? 0)} tests — {run.passed ?? 0} passed / {run.failed ?? 0} failed
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              className="px-3 py-1 text-sm bg-white border rounded hover:bg-gray-100 transition"
                              onClick={() => openSpecModal(env, run.specName ?? "")} // ✅ fallback for undefined
                            >
                              <Clock size={14} /> Details
                            </button>
                            <button
                              className="px-3 py-1 text-sm bg-white border rounded hover:bg-gray-100 transition"
                              onClick={() => downloadJson(run, `${env}-${run.specName}.json`)}
                            >
                              <ExternalLink size={14} /> Download
                            </button>
                          </div>
                        </div>
                      ))}
                    </>
                  ) : (
                    <div className="text-xs text-gray-500">No recent runs</div>
                  )}

                  <div className="text-sm text-gray-600 mt-1">
                    Totals: {totals.totalTests} tests — {totals.passed} passed / {totals.failed} failed
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>


      {/* Details Modal */}
      {
        detailsModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded p-4 w-full max-w-3xl max-h-[90vh] overflow-auto">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">{modalTitle}</h3>
                <button className="text-red-500" onClick={() => setDetailsModalOpen(false)}>Close</button>
              </div>
              <pre className="text-xs bg-gray-100 p-2 rounded overflow-auto">{JSON.stringify(modalJson, null, 2)}</pre>
            </div>
          </div>
        )
      }
    </div >
  );
}
