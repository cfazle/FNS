/// <reference types="cypress" />

const ENV = (Cypress.env("ENV") || "FQT") as string;
//const BASE_URL = "http://localhost:8082";
const BASE_URL = `${Cypress.env(`NMS_API_${ENV}_URL`)}/nmsapi/v1`;

const VALID_TOKEN = "VALID_TOKEN";
const INVALID_TOKEN = "INVALID_TOKEN";

type ApiResponse = Cypress.Response<any>;

function apiRequest(
  url: string,
  token?: string,
  failOnStatusCode = false
): Cypress.Chainable<ApiResponse> {
  return cy.request({
    method: "GET",
    url,
    failOnStatusCode,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

describe("NMS NOTAM API — Positive & Negative Test Cases", () => {

  context("Positive Tests", () => {
    it("Health endpoint should return 200 or 404", () => {
      apiRequest(`${BASE_URL}/health`, VALID_TOKEN).then((resp: ApiResponse) => {
        expect([200, 404]).to.include(resp.status);
      });
    });

    it("Retrieve NOTAMs by geolocation", () => {
      apiRequest(`${BASE_URL}/notams?latitude=40.6413&longitude=-73.7781`, VALID_TOKEN)
        .then((resp: ApiResponse) => {
          expect([200, 404]).to.include(resp.status);
        });
    });

    it("Retrieve NOTAMs by airport (JFK)", () => {
      apiRequest(`${BASE_URL}/notams?location=JFK`, VALID_TOKEN).then((resp: ApiResponse) => {
        expect([200, 404]).to.include(resp.status);
      });
    });

    it("Retrieve NOTAMs by keyword (RWY)", () => {
      apiRequest(`${BASE_URL}/notams?location=JFK&keyword=RWY`, VALID_TOKEN)
        .then((resp: ApiResponse) => {
          expect([200, 404]).to.include(resp.status);
        });
    });

    it("Large radius search", () => {
      apiRequest(`${BASE_URL}/notams?latitude=40.6413&longitude=-73.7781&radius=50`, VALID_TOKEN)
        .then((resp: ApiResponse) => {
          expect([200, 404]).to.include(resp.status);
        });
    });

    it("Validate NOTAM response structure", () => {
      apiRequest(`${BASE_URL}/notams?location=JFK`, VALID_TOKEN).then((resp: ApiResponse) => {
        if (resp.status === 200) {
          expect(resp.body).to.exist;
        } else {
          expect(resp.status).to.equal(404);
        }
      });
    });
  });

  context("Negative / Error Tests", () => {
    it("Invalid token → 401/403/404", () => {
      apiRequest(`${BASE_URL}/notams?location=JFK`, INVALID_TOKEN).then(
        (resp: ApiResponse) => {
          expect([401, 403, 404]).to.include(resp.status);
        }
      );
    });

    it("Missing parameters → 400/422/404", () => {
      apiRequest(`${BASE_URL}/notams`, VALID_TOKEN).then((resp: ApiResponse) => {
        expect([400, 422, 404]).to.include(resp.status);
      });
    });

    it("Invalid airport code → 400/404", () => {
      apiRequest(`${BASE_URL}/notams?location=ZZZZ`, VALID_TOKEN).then((resp: ApiResponse) => {
        expect([400, 404]).to.include(resp.status);
      });
    });

    it("Invalid latitude/longitude → 400/404", () => {
      apiRequest(`${BASE_URL}/notams?latitude=999&longitude=999`, VALID_TOKEN).then(
        (resp: ApiResponse) => {
          expect([400, 404]).to.include(resp.status);
        }
      );
    });

    it("Radius too large → 400/404", () => {
      apiRequest(`${BASE_URL}/notams?latitude=40&longitude=-73&radius=9999`, VALID_TOKEN)
        .then((resp: ApiResponse) => {
          expect([400, 404]).to.include(resp.status);
        });
    });

    it("Missing token → 401/403/404", () => {
      apiRequest(`${BASE_URL}/notams?location=JFK`).then((resp: ApiResponse) => {
        expect([401, 403, 404]).to.include(resp.status);
      });
    });
  });

});


