/// <reference types="cypress" />

import { parseStringPromise } from "xml2js";

const ENV = (Cypress.env("ENV") || "STAGING") as string;
const uid = Cypress.env("AIDAP_USER")!;
const password = Cypress.env("AIDAP_PASS")!;
const baseUrl = Cypress.env("AIDAP_URL")!;
const DEFAULT_TIMEOUT = 15000;

type TestRec = {
  title: string;
  state: "passed" | "failed" | string;
  timestamp: string;
  error?: string | null;
  environment: string;
};

interface AidapParams {
  account_id?: string;
  type?: string;
  active?: string;
  uid?: string;
  password?: string;
}

// Only include defined keys
function cleanParams(params: AidapParams) {
  return Object.fromEntries(Object.entries(params).filter(([_, v]) => v !== undefined));
}

function searchAidap(params: AidapParams, failOnStatusCode = true) {
  return cy.request({
    method: "POST",
    url: `${baseUrl}/aidap/api/v1/search`,
    form: true,
    body: cleanParams(params),
    failOnStatusCode,
    timeout: DEFAULT_TIMEOUT,
  }) as Cypress.Chainable<Cypress.Response<any>>;
}

function parseXml(resp: Cypress.Response<any>) {
  if (resp.headers["content-type"]?.includes("xml")) {
    return parseStringPromise(resp.body);
  }
  return Promise.resolve(resp.body);
}

describe("AIDAP API — Test Cases (Numbered)", () => {
  const env = ENV.toUpperCase();
  const runResults: TestRec[] = [];

  function record(title: string, resp: Cypress.Response<any>, passed: boolean, error: string | null = null) {
    runResults.push({
      title,
      timestamp: new Date().toISOString(),
      state: passed ? "passed" : "failed",
      environment: env,
      error,
    });
  }

  // --------------------------
  // Test Case 1
  it("Test Case 1: Fetch NOTAMs for JFK", () => {
    searchAidap({ uid, password, account_id: "JFK" }).then((resp: Cypress.Response<any>) => {
      parseXml(resp).then((body) => {
        const notams = body.notams?.notam;
        const ok = resp.status === 200 && Array.isArray(notams) && notams.length > 0;
        if (!ok) {
          console.log("RAW RESPONSE:", resp.body);
        }
        record("Test Case 1: Fetch NOTAM JFK", resp, ok, ok ? null : `Status ${resp.status}`);
        expect(ok, "Expected at least one NOTAM").to.be.true;
      });
    });
  });

  // --------------------------
  // Test Case 2
  it("Test Case 2: Multiple account_id values", () => {
    searchAidap({ uid, password, account_id: "JFK LAX ORD" }).then((resp: Cypress.Response<any>) => {
      parseXml(resp).then((body) => {
        const notams = body.notams?.notam;
        const ok = resp.status === 200 && Array.isArray(notams) && notams.length > 0;
        if (!ok) {
          console.log("RAW RESPONSE:", resp.body);
        }
        record("Test Case 2: Multiple account_id", resp, ok, ok ? null : `Status ${resp.status}`);
        expect(ok, "Expected at least one NOTAM").to.be.true;
      });
    });
  });

  // --------------------------
  // Test Case 3
  it("Test Case 3: type=D with active=y", () => {
    searchAidap({ uid, password, account_id: "JFK", type: "D", active: "y" }).then((resp: Cypress.Response<any>) => {
      parseXml(resp).then((body) => {
        const notams = body.notams?.notam;
        const ok = resp.status === 200 && Array.isArray(notams) && notams.length > 0;
        if (!ok) {
          console.log("RAW RESPONSE:", resp.body);
        }
        record("Test Case 3: type D active=y", resp, ok, ok ? null : `Status ${resp.status}`);
        expect(ok, "Expected at least one NOTAM").to.be.true;
      });
    });
  });

  // --------------------------
  // Test Case 4: Invalid credentials
  it("Test Case 4: Invalid credentials", () => {
    searchAidap({ uid, password: "badpassword", account_id: "JFK" }, false).then((resp: Cypress.Response<any>) => {
      const ok = resp.status === 400 || resp.status === 401;
      record("Test Case 4: Invalid credentials", resp, ok, ok ? null : `Status ${resp.status}`);
      expect(ok).to.be.true;
    });
  });

  // --------------------------
  // Negative Cases
  const negativeCases = [
    { desc: "Missing account_id", params: { uid, password } },
    { desc: "Empty account_id", params: { account_id: "", uid, password } },
    { desc: "Invalid characters", params: { account_id: "!@#$%", uid, password } },
    { desc: "Invalid type", params: { account_id: "JFK", type: "X", uid, password } },
    { desc: "Invalid active", params: { account_id: "JFK", active: "Z", uid, password } },
    { desc: "Empty body", params: {} },
    { desc: "Missing uid", params: { account_id: "JFK", password } },
    { desc: "Missing password", params: { account_id: "JFK", uid } },
  ];

  negativeCases.forEach(({ desc, params }, idx) => {
    it(`Test Case ${5 + idx}: Negative — ${desc}`, () => {
      searchAidap(params, false).then((resp: Cypress.Response<any>) => {
        const passed = resp.status >= 400;
        record(`Test Case ${5 + idx}: Negative — ${desc}`, resp, passed, passed ? null : `Status ${resp.status}`);
        expect(passed).to.be.true;
      });
    });
  });

  after(() => {
    cy.log(`AIDAP suite complete — ${runResults.length} tests executed`);
  });
});

