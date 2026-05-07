// debug-inspect-reports.js
const fs = require('fs');
const path = require('path');
const glob = require('glob');

const dashboardDataDir = path.join(__dirname, 'report-dashboard', 'src', 'data');
const environments = ['STAGING','FQT','SIT','PROD'];

function inspect() {
  const summary = [];
  environments.forEach(env => {
    const pattern = path.join(dashboardDataDir, `report-${env.toLowerCase()}-*.json`);
    const files = glob.sync(pattern);
    files.forEach(fp => {
      try {
        const raw = fs.readFileSync(fp, 'utf8');
        const json = JSON.parse(raw);
        // gather quick info
        const resultCount = Array.isArray(json.results) ? json.results.length : 0;
        const examples = [];
        if (resultCount > 0) {
          const suite = json.results[0];
          // collect keys present at top level of suite
          examples.push({
            suiteKeys: Object.keys(suite || {}),
            hasSuiteFile: !!(suite && suite.file),
            hasSuiteTests: Array.isArray(suite.tests) && suite.tests.length > 0,
            hasNestedSuites: Array.isArray(suite.suites) && suite.suites.length > 0,
          });
          // inspect first test if present
          if (suite.tests && suite.tests.length) {
            examples.push({ firstTestKeys: Object.keys(suite.tests[0] || {}), firstTestFile: suite.tests[0].file || null });
          } else if (suite.suites && suite.suites.length) {
            const s2 = suite.suites[0];
            examples.push({ nestedSuiteKeys: Object.keys(s2 || {}), nestedFirstTestFile: (s2.tests && s2.tests[0] && s2.tests[0].file) || null });
          }
        }
        summary.push({ file: fp, resultCount, examples });
      } catch (e) {
        summary.push({ file: fp, error: String(e) });
      }
    });
  });

  console.log('--- report files summary ---');
  console.dir(summary, { depth: 5 });
  // also write debug file
  try { fs.writeFileSync(path.join(dashboardDataDir, 'merge-debug-summary.json'), JSON.stringify(summary, null, 2)); }
  catch(e){ console.error('failed to write debug file', e); }
}

inspect();
