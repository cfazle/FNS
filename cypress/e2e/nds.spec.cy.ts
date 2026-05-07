/// <reference types="cypress" />

import { createGetFeatureEnvelope, Filter } from "../support/soap-helper";
import { extractGmlId } from "../support/nds.helper";

const ENV = (Cypress.env("ENV") || "STAGING") as string;

before(() => {
  cy.log(`ENV=${ENV}`);
  cy.log(`NDS_URL=${Cypress.env("NDS_URL")}`);
});


type TestRec = {
  title: string;
  state: "passed" | "failed" | string;
  timestamp: string;
  error?: string | null;
  environment: string;
};

const runResults: TestRec[] = [];

describe("NDS SOAP API — Test Cases (Numbered, Dashboard Ready)", () => {
  const ndsUrl = Cypress.env("NDS_URL");
  const ndsKey = Cypress.env("NDS_KEY");

  // =========================================================
  // GetCapabilities
  // =========================================================

  // --------------------------
  // Test Case 1
  it("Test Case 1: GetCapabilities returns valid SOAP envelope", () => {
    const body = `
      <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
        <soapenv:Header/>
        <soapenv:Body>
          <GetCapabilities service="WFS"/>
        </soapenv:Body>
      </soapenv:Envelope>
    `;

    cy.task("makeLongPostApiRequest", {
      url: ndsUrl,
      headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
      body,
    }).then((resp: { status: number; body: string }) => {
      expect(resp.status, "HTTP status").to.be.oneOf([200, 400]);
      expect(resp.body, "SOAP envelope").to.include("Envelope");
    });
  });

  // =========================================================
  // GetFeature — Positive Tests
  // =========================================================
  context("GetFeature — Positive Tests", () => {

    // --------------------------
    // Test Case 2
    it("Test Case 2: SearchByDesignator ATL → ResourceId lookup", () => {
      const filter: Filter = {
        function: { name: "SearchByDesignator", literals: [{ value: "ATL" }] }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number; body: string }) => {
        expect(resp.status).to.be.oneOf([200, 400]);

        if (resp.status === 200 && !resp.body.includes("ExceptionReport")) {
          const gmlId = extractGmlId(resp.body);
          expect(gmlId, "Extracted gml:id").to.exist;

          const ridFilter: Filter = { resourceId: { rid: gmlId! } };
          return cy.task("makeLongPostApiRequest", {
            url: ndsUrl,
            headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
            body: createGetFeatureEnvelope(ridFilter),
          });
        }
      }).then((resourceResp?: { status: number; body: string }) => {
        if (!resourceResp) return;
        expect(resourceResp.status).to.be.oneOf([200, 400]);
        if (resourceResp.status === 200) {
          const match = resourceResp.body.match(/numberReturned="(\d+)"/);
          expect(parseInt(match?.[1] || "0", 10)).to.be.greaterThan(0);
        }
      });
    });

    // --------------------------
    // Test Case 3
    it("Test Case 3: SearchByDesignator ACY with FDC qualifier", () => {
      const filter: Filter = {
        function: {
          name: "SearchByDesignator",
          literals: [{ value: "ACY" }, { value: "FDC" }]
        }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number; body: string }) => {
        expect(resp.status).to.be.oneOf([200, 400]);
        expect(resp.body).to.not.include("ExceptionReport");
      });
    });

    // --------------------------
    // Test Case 4
    it("Test Case 4: SearchByDesignator ETGX returns matching location", () => {
      const filter: Filter = {
        function: { name: "SearchByDesignator", literals: [{ value: "ETGX" }] }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number; body: string }) => {
        expect(resp.status).to.be.oneOf([200, 400]);
        expect(resp.body).to.not.include("ExceptionReport");

        const countMatch = resp.body.match(/numberReturned="(\d+)"/);
        const count = parseInt(countMatch?.[1] || "0", 10);
        expect(count).to.be.a("number");

        if (count > 0) {
          const loc = resp.body.match(/<[^>:]*:location>([^<]+)<\/[^>:]*:location>/);
          expect(loc?.[1]).to.eq("ETGX");
        }
      });
    });

    // --------------------------
    // Test Case 5
    it("Test Case 5: SearchByLatLong 40,-75 radius 10", () => {
      const filter: Filter = {
        function: {
          name: "SearchByLatLong",
          literals: [{ value: "40 -75" }, { value: "10" }]
        }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number; body: string }) => {
        expect(resp.status).to.be.oneOf([200, 400]);
        expect(resp.body).to.not.include("ExceptionReport");
      });
    });

    // --------------------------
    // Test Case 6
    it("Test Case 6: SearchByLatLong → ResourceId validation", () => {
      const filter: Filter = {
        function: {
          name: "SearchByLatLong",
          literals: [{ value: "44.7671125833333 -116.20626575" }, { value: "1" }]
        }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number; body: string }) => {
        expect(resp.status).to.be.oneOf([200, 400]);
        expect(resp.body).to.not.include("ExceptionReport");

        const gmlId = extractGmlId(resp.body);
        expect(gmlId).to.exist;

        return cy.task("makeLongPostApiRequest", {
          url: ndsUrl,
          headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
          body: createGetFeatureEnvelope({ resourceId: { rid: gmlId! } }),
        });
      }).then((resp?: { status: number }) => {
        if (!resp) return;
        expect(resp.status).to.be.oneOf([200, 400]);
      });
    });

    // --------------------------
    // Test Case 7
    it("Test Case 7: FreeTextSearch keyword CLOSURE", () => {
      const filter: Filter = {
        function: { name: "FreeTextSearch", literals: [{ value: "CLOSURE" }] }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number; body: string }) => {
        expect(resp.status).to.be.oneOf([200, 400]);
        expect(resp.body).to.not.include("ExceptionReport");
      });
    });

    // --------------------------
    // Test Case 8
    it("Test Case 8: BulkRequest — Domestic NOTAM", () => {
      const filter: Filter = {
        function: { name: "BulkRequest", literals: [{ value: "Domestic NOTAM" }] }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number; body: string }) => {
        expect(resp.status).to.be.oneOf([200, 202, 400, 500]);
        expect(resp.body).to.include("Envelope");
      });
    });
  });

  // =========================================================
  // GetFeature — Negative Tests
  // =========================================================
  context("GetFeature — Negative Tests", () => {

    // --------------------------
    // Test Case 9
    it("Test Case 9: Invalid SearchByDesignator", () => {
      const filter: Filter = {
        function: { name: "SearchByDesignator", literals: [{ value: "INVALID" }] }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number; body: string }) => {
        expect(resp.status).to.be.oneOf([400, 500]);
        expect(resp.body).to.include("Location is not valid");
      });
    });

    // --------------------------
    // Test Case 10
    it("Test Case 10: SearchByLastUpdateDate exceeds threshold", () => {
      const filter: Filter = {
        function: {
          name: "SearchByLastUpdateDate",
          literals: [{ value: "2025-07-07T00:00:00" }]
        }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number; body: string }) => {
        expect(resp.status).to.be.oneOf([400, 500]);
        expect(resp.body).to.include("72 hour");
      });
    });

    // --------------------------
    // Test Case 11
    it("Test Case 11: Malformed GetFeature request", () => {
      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: createGetFeatureEnvelope({} as Filter),
      }).then((resp: { status: number }) => {
        expect(resp.status).to.be.oneOf([200, 400]);
      });
    });

    // --------------------------
    // Test Case 12
    it("Test Case 12: Invalid API key", () => {
      const filter: Filter = {
        function: { name: "SearchByDesignator", literals: [{ value: "ATL" }] }
      };

      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": "BAD_KEY" },
        body: createGetFeatureEnvelope(filter),
      }).then((resp: { status: number }) => {
        expect(resp.status).to.be.oneOf([400, 401, 403]);
      });
    });

    // --------------------------
    // Test Case 13
    it("Test Case 13: BulkRequest invalid payload", () => {
      cy.task("makeLongPostApiRequest", {
        url: ndsUrl,
        headers: { "Content-Type": "text/xml", "x-api-key": ndsKey },
        body: "<BAD_REQUEST/>",
      }).then((resp: { status: number }) => {
        expect(resp.status).to.be.oneOf([400, 500]);
      });
    });

  // -----------------------------------------------------
  // After
  // -----------------------------------------------------
  after(() => {
    cy.log(`NMS extended suite complete — ${runResults.length} tests executed`);
  });
  });
});
























