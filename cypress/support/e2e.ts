// @ts-nocheck
/// <reference types="cypress" />

import "./commands";

// after(() => {
//   try {
//     const specFile = Cypress.spec?.name || "unknown-spec";
//     const env = Cypress.env("ENV") || "STAGING";

//     const runner = Cypress.mocha?.getRunner?.();
//     if (!runner?.suite) return;

//     const testResults: any[] = [];

//     // runner.suite.suites.forEach((suite: any) => {
//     //   suite.tests.forEach((t: any) => {
//     //     testResults.push({
//     //       title: t.title,
//     //       fullTitle: t.fullTitle,
//     //       state: t.state,
//     //       duration: t.duration || 0,
//     //     });
//     //   });
//     // });

//     // ✅ Recursive suite traversal
//     const collectTests = (suite: any) => {
//       suite.tests?.forEach((t: any) => {
//         testResults.push({
//           title: t.title,
//           fullTitle: t.fullTitle(),
//           state: t.state,
//           duration: t.duration || 0,
//         });
//       });

//       suite.suites?.forEach((childSuite: any) => {
//         collectTests(childSuite);
//       });
//     };

//     collectTests(runner.suite);

//     const totalTests = testResults.length;
//     const passed = testResults.filter(t => t.state === "passed").length;
//     const failed = testResults.filter(t => t.state === "failed").length;
//     const duration = testResults.reduce((s, t) => s + (t.duration || 0), 0);

//     const runSummary = {
//       runId: `${Date.now()}-${env}-${specFile}`,
//       timestamp: new Date().toISOString(),
//       environment: env,
//       browserName: Cypress.browser?.name || "Electron",
//       cypressVersion: Cypress.version,
//       spec: specFile,
//       totalTests,
//       passed,
//       failed,
//       duration,
//       avgDuration: totalTests ? +(duration / totalTests).toFixed(1) : 0,
//       testResults,
//     };

//     cy.task("appendResults", {
//       filePath: "report-dashboard/src/data/cypress-all-test-results.json",
//       runSummary,
//     });
//   } catch (err) {
//     console.error("❌ Failed to append Cypress results:", err);
//   }
// });

