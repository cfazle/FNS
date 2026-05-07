/// <reference types="cypress" />

describe("TFR API Tests — ENV driven (Optimized)", () => {

  const BASE_URL = Cypress.env("TFR_API_BASE");
  const TIMEOUT = 60000;

  const knownNotamNumber = "5/6575";
  const nonExistentNotamNumber = "12345";

  const knownTfrTypes = [
    "91.137",
    "91.138",
    "91.139",
    "91.141",
    "91.143",
    "91.144",
    "91.145",
    "99.7",
  ];

  const nonExistentTfrType = "91137";

  let bearerToken: string;

  // ======================================================
  // SMART REQUEST WITH 429 RETRY + BACKOFF
  // ======================================================

  const smartRequest = (
    options: Cypress.RequestOptions,
    retries = 3,
    delay = 800
  ): Cypress.Chainable<Cypress.Response<any>> => {

    return cy.request({
      ...options,
      failOnStatusCode: false,
      timeout: TIMEOUT,
    }).then((resp: Cypress.Response<any>) => {

      if (resp.status === 429 && retries > 0) {
        cy.log(`Rate limited. Retrying in ${delay}ms...`);
        return cy.wait(delay).then(() =>
          smartRequest(options, retries - 1, delay * 1.5)
        );
      }

      return resp;
    });
  };

  const getTfr = (
    query: { tfrType?: string; notamNumber?: string }
  ) => {
    return smartRequest({
      method: "GET",
      url: `${BASE_URL}/tfr`,
      qs: query,
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        Accept: "application/xml",
      },
    });
  };

  // ======================================================
  // GET TOKEN ONCE (NOT per test)
  // ======================================================

  before(() => {
    cy.task("getBearerToken", { svc: "TFR" }).then((token) => {
      bearerToken = token as string;
      expect(bearerToken).to.be.a("string");
    });
  });

  // ======================================================
  // TFR TYPE TESTS (DATA-DRIVEN)
  // ======================================================

  context("Retrieve by TFR Type", () => {

    knownTfrTypes.forEach((type) => {
      it(`should retrieve TFRs for type ${type}`, () => {
        getTfr({ tfrType: type }).then((resp) => {
          expect(resp.status).to.eq(200);
          expect(resp.body).to.contain("<TfrNotamResponse>");
          expect(resp.body).to.contain("No errors");
        });
      });
    });

  });

  // ======================================================
  // NOTAM NUMBER
  // ======================================================

  context("Retrieve by NOTAM Number", () => {

    it("should retrieve a specific TFR", () => {
      getTfr({ notamNumber: knownNotamNumber }).then((resp) => {
        expect(resp.status).to.eq(200);
        expect(resp.body).to.contain("<TfrNotamResponse>");
        expect(resp.body).to.contain("No errors");
      });
    });

  });

  // ======================================================
  // ERROR CASES
  // ======================================================

  context("Error Cases", () => {

    it("returns 400 for malformed NOTAM number", () => {
      getTfr({ notamNumber: nonExistentNotamNumber }).then((resp) => {
        expect(resp.status).to.eq(400);
        expect(resp.body).to.contain(
          "Invalid Notam Number or TFR Type"
        );
      });
    });

    it("returns 400 for malformed TFR type", () => {
      getTfr({ tfrType: nonExistentTfrType }).then((resp) => {
        expect(resp.status).to.eq(400);
        expect(resp.body).to.contain(
          "Invalid Notam Number or TFR Type"
        );
      });
    });

    it("returns 401 if Authorization header is missing", () => {

      smartRequest({
        method: "GET",
        url: `${BASE_URL}/tfr`,
        qs: { notamNumber: knownNotamNumber },
        headers: { Accept: "application/xml" },
      }).then((resp) => {
        expect(resp.status).to.eq(401);
      });

    });

    it("returns 404 for invalid path", () => {

      smartRequest({
        method: "GET",
        url: `${BASE_URL}/tfr/invalid-path`,
        headers: {
          Authorization: `Bearer ${bearerToken}`,
        },
      }).then((resp) => {
        expect(resp.status).to.eq(404);
      });

    });

  });

});






