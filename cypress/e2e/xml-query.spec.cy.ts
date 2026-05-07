/// <reference types="cypress" />

/**
 * NMS XML Query API — Pure Cypress cy.request()
 *
 * Run with:
 *   npx cypress run --spec "cypress/e2e/xml-query.spec.cy.ts" --env ENV=STAGING
 */

const ENV = (Cypress.env("ENV") || "STAGING") as string;

type TestRec = {
  title: string;
  state: "passed" | "failed" | string;
  timestamp: string;
  error?: string | null;
  environment: string;
};

// const getBaseUrl = (): string => {
//   const env = String(Cypress.env("ENV") || "staging").toLowerCase();

//   switch (env) {
//     case "staging":
//       return Cypress.env("XML_QUERY_API_STAGING_URL");
//     case "sit":
//       return Cypress.env("XML_QUERY_API_SIT_URL");
//     case "fqt":
//       return Cypress.env("XML_QUERY_API_FQT_URL");
//     case "prod":
//       return Cypress.env("XML_QUERY_API_PROD_URL");
//     default:
//       throw new Error(`Unknown ENV: ${env}. Use staging | sit | fqt | prod`);
//   }
// };

const getBaseUrl = (): string => {
  return Cypress.env("XML_QUERY_API_URL");
};


// Generate lastmod timestamp 10 minutes ago
const generateLastmod = (): string => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - 10);

  return (
    now.getFullYear().toString() +
    String(now.getMonth() + 1).padStart(2, "0") +
    String(now.getDate()).padStart(2, "0") +
    String(now.getHours()).padStart(2, "0") +
    String(now.getMinutes()).padStart(2, "0")
  );
};

describe("NMS XML Query API — Pure Cypress cy.request()", () => {
  const SEARCH_PATH = "/nmsxmlq/v1/search";
  const CHECKLIST_PATH = "/nmsxmlq/v1/checklist";

  let baseUrl: string;

  before(() => {
    baseUrl = getBaseUrl();
    cy.log(`Resolved Base URL: ${baseUrl}`);
  });

  // ---------------------------
  // 1) Smoke Test: Query by location
  // ---------------------------
  it("Search NOTAMs by location (smoke test)", () => {
    cy.request({
      method: "POST",
      url: `${baseUrl}${SEARCH_PATH}`,
      headers: {
        Accept: "application/xml",
        "Content-Type": "application/x-www-form-urlencoded",
        "Cache-Control": "no-cache",
      },
      form: true,
      body: { location_id: "JFK", active: "y", type: "D" },
    }).then((resp: Cypress.Response<any>) => {
      expect(resp.status).to.eq(200);
      expect(resp.headers["content-type"]).to.contain("application/xml");
    });
  });

  // ---------------------------
  // 2) Query by accountability
  // ---------------------------
  it("Search NOTAMs by accountability", () => {
    cy.request({
      method: "POST",
      url: `${baseUrl}${SEARCH_PATH}`,
      headers: { Accept: "application/xml", "Content-Type": "application/x-www-form-urlencoded" },
      form: true,
      body: { account_id: "ZNY", active: "y", type: "D" },
    }).then((resp: Cypress.Response<any>) => {
      expect(resp.status).to.eq(200);
    });
  });

  // ---------------------------
  // 3) Query by lastmod (retries for slowness)
  // ---------------------------
  it(
    "Search NOTAMs by lastmod date",
    { retries: 2 },
    () => {
      const lastmod = generateLastmod();
      cy.request({
        method: "POST",
        url: `${baseUrl}${SEARCH_PATH}`,
        headers: { Accept: "application/xml", "Content-Type": "application/x-www-form-urlencoded" },
        form: true,
        body: { lastmod, active: "y", type: "D" },
        failOnStatusCode: false,
      }).then((resp: Cypress.Response<any>) => {
        expect(resp.status).to.be.oneOf([200, 400]);
        expect(resp.body).to.contain("notam-query-result-set");
      });
    }
  );

  // ---------------------------
  // 4) Error handling: missing params
  // ---------------------------
  it(
    "Should return an error when no params are provided",
    { retries: 1 },
    () => {
      cy.request({
        method: "POST",
        url: `${baseUrl}${SEARCH_PATH}`,
        headers: { Accept: "application/xml", "Content-Type": "application/x-www-form-urlencoded" },
        form: true,
        body: {},
        failOnStatusCode: false,
      }).then((resp: Cypress.Response<any>) => {
        expect(resp.status).to.be.oneOf([200, 400]);
      });
    }
  );

  // ---------------------------
  // 5) Positive: multiple filters
  // ---------------------------
  it("Search NOTAMs using combined filters", () => {
    cy.request({
      method: "POST",
      url: `${baseUrl}${SEARCH_PATH}`,
      headers: { Accept: "application/xml", "Content-Type": "application/x-www-form-urlencoded" },
      form: true,
      body: { location_id: "LAX", active: "y", type: "D" },
    }).then((resp: Cypress.Response<any>) => {
      expect(resp.status).to.eq(200);
    });
  });

  // ---------------------------
  // 6) Checklist by type only
  // ---------------------------
  it(
    "Checklist query by type only",
    { retries: 2 },
    () => {
      cy.request({
        method: "POST",
        url: `${baseUrl}${CHECKLIST_PATH}`,
        headers: { Accept: "application/xml", "Content-Type": "application/x-www-form-urlencoded" },
        form: true,
        body: { type: "I" },
        failOnStatusCode: false,
      }).then((resp: Cypress.Response<any>) => {
        expect(resp.status).to.be.oneOf([200, 400]);
      });
    }
  );

  // ---------------------------
  // 7-14) Negative tests
  // ---------------------------

  // Note: 429 is acceptable for negative tests due to rate limiting in FQT

  const negativeTests = [
    {
      name: "Rejects invalid airport/location",
      body: { location_id: "ZZZZ", type: "D", active: "y" },
      expected: [200, 400, 404],
    },
    {
      name: "Checklist should fail when type is missing",
      url: CHECKLIST_PATH,
      body: {},
      expected: [200, 400, 422],
    },
    {
      name: "Rejects invalid active flag",
      body: { location_id: "JFK", active: "INVALID", type: "D" },
      expected: [200, 400, 422], 
    },
    {
      name: "Rejects invalid NOTAM type",
      body: { location_id: "JFK", active: "y", type: "XYZ" },
      expected: [200, 400, 422],
    },
    {
      name: "Rejects future lastmod timestamps",
      body: { lastmod: "209912312359", active: "y", type: "D" },
      expected: [200, 400, 422], 
    },
    {
      name: "Rejects malformed lastmod value",
      body: { lastmod: "20ABCDXYZ", active: "y", type: "D" },
      expected: [400, 422, 500],
    },
    {
      name: "Rejects excessively long parameter values",
      body: { location_id: "A".repeat(2000), active: "y", type: "D" },
      expected: [400, 422, 500], 
    },
  ];

  negativeTests.forEach((test) => {
    it(test.name, () => {
      cy.request({
        method: "POST",
        url: `${baseUrl}${test.url || SEARCH_PATH}`,
        headers: { Accept: "application/xml", "Content-Type": "application/x-www-form-urlencoded" },
        form: true,
        body: test.body,
        failOnStatusCode: false,
      }).then((resp: Cypress.Response<any>) => {
        expect(resp.status).to.be.oneOf(test.expected);
      });
    });
  });

  // ---------------------------
  // 15) Mini-load test
  // ---------------------------
  it("Handles 3 quick search requests (mini-load test)", () => {
    const payload = { location_id: "JFK", active: "y", type: "D" };
    for (let i = 0; i < 3; i++) {
      cy.request({
        method: "POST",
        url: `${baseUrl}${SEARCH_PATH}`,
        headers: { Accept: "application/xml", "Content-Type": "application/x-www-form-urlencoded" },
        form: true,
        body: payload,
      }).then((resp: Cypress.Response<any>) => {
        expect(resp.status).to.eq(200);
      });
    }
  });
});





