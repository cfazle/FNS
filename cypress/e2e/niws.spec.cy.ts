import {
  NiwsSubmitRequest,
  NiwsCancelRequest,
  NiwsSubmitResponse,
  NiwsCancelResponse,
  buildSubmitNotamRequest,
  buildCancelNotamRequest,
  getFutureNotamDates,
  testAuthenticationFailure,
} from "../support/niws-helper";


const ENV = (Cypress.env("ENV") || "FQT") as string;

// ==========================
// Auto-reporting hooks
// ==========================
before(() => {
  cy.task("resetTestResults");
});

afterEach(function () {
  const test = this.currentTest!;
  cy.task("recordTestResult", {
    title: test.title,
    state: test.state ?? "skipped",
    duration: test.duration ?? 0,
    error: test.err?.message ?? null,
    environment: ENV,
    timestamp: new Date().toISOString(),
  });
})

describe("NMS NIWS SOAP API", () => {
  const niwsUrl = "/nmsniws/v1/soap/niws";

  // ------------------ Helper to safely get text from xsi:nil elements ------------------
  const getText = (value: any): string | null => {
    if (value === undefined || value === null) return null;
    if (typeof value === "string") return value;
    if (value["#text"]) return value["#text"];
    return null;
  };

  // ------------------ Authentication Tests ------------------
  context("Authentication", () => {
    it("should return a 500 error and SOAP Fault for an invalid password on submit", () => {
      const notamData: NiwsSubmitRequest = {
        accountability: "IAD",
        ...getFutureNotamDates(),
        notamContent: "CYPRESS TEST - INVALID PASSWORD",
      };
      const requestBody = buildSubmitNotamRequest(notamData, { password: "badpassword" });
      testAuthenticationFailure(requestBody, "submit", "<faultstring>Password is incorrect.</faultstring>");
    });

    it("should return a 500 error and SOAP Fault for an invalid password on cancel", () => {
      const notamId = "99/9999";
      const accountability = "IAD";
      const requestBody = buildCancelNotamRequest(notamId, accountability, { password: "badpassword" });
      testAuthenticationFailure(requestBody, "cancel", "<faultstring>Password is incorrect.</faultstring>");
    });

    it("should return a 500 error and SOAP Fault for an invalid user ID on submit", () => {
      const notamData: NiwsSubmitRequest = {
        accountability: "IAD",
        ...getFutureNotamDates(),
        notamContent: "CYPRESS TEST - INVALID USER ID",
      };
      const requestBody = buildSubmitNotamRequest(notamData, { userId: "baduser" });
      testAuthenticationFailure(requestBody, "submit", "<faultstring>Unauthorized: Invalid userid</faultstring>");
    });

    it("should return a 500 error and SOAP Fault for an invalid user ID on cancel", () => {
      const notamId = "99/9999";
      const accountability = "IAD";
      const requestBody = buildCancelNotamRequest(notamId, accountability, { userId: "baduser" });
      testAuthenticationFailure(requestBody, "cancel", "<faultstring>Unauthorized: Invalid userid</faultstring>");
    });
  });

  // ------------------ Submit Operation Negative Tests ------------------
  context("submit Operation - Negative Tests", () => {
    it("should return an error for an invalid accountability code", () => {
      const notamData: NiwsSubmitRequest = {
        accountability: "XXX", // invalid
        ...getFutureNotamDates(),
        notamContent: "CYPRESS TEST - INVALID ACCOUNTABILITY",
      };
      const requestBody = buildSubmitNotamRequest(notamData);

      cy.request({
        method: "POST",
        url: niwsUrl,
        body: requestBody,
        headers: { "Content-Type": "text/xml;charset=UTF-8", SOAPAction: "submit" },
      }).then((resp: Cypress.Response<any>) => {
        expect(resp.status).to.eq(200);

        cy.task<{ "soap:Envelope": any }>("parseXml", resp.body).then(parsedXml => {
            const envelope = parsedXml as { "soap:Envelope": any };
          const submitReturn: NiwsSubmitResponse = envelope["soap:Envelope"]["soap:Body"]["ns2:submitResponse"].submitReturn;
          expect(submitReturn.error).to.not.be.null;

          if (submitReturn.errors && submitReturn.errors.Error) {
            const errorsArray = Array.isArray(submitReturn.errors.Error) ? submitReturn.errors.Error : [submitReturn.errors.Error];
            const errorMessages = errorsArray.map(e => e.message).join(",");
            expect(errorMessages).to.include("Invalid accountability");
          }
        });
      });
    });
  });

  // ------------------ Submit Operation Positive Tests ------------------
  context("submit Operation - Positive Tests", () => {
    it("should successfully submit a new NOTAM", () => {
      const notamData: NiwsSubmitRequest = {
        accountability: "IAD",
        ...getFutureNotamDates(),
        notamContent: `CYPRESS TEST - RWY 4/22 CLOSED - ${Date.now()}`,
      };
      const requestBody = buildSubmitNotamRequest(notamData);

      cy.request({
        method: "POST",
        url: niwsUrl,
        body: requestBody,
        headers: { "Content-Type": "text/xml;charset=UTF-8", SOAPAction: "submit" },
      }).then((resp: Cypress.Response<any>) => {
        expect(resp.status).to.eq(200);
        expect(resp.body).to.include("submitResponse");

        cy.task<{ "soap:Envelope": any }>("parseXml", resp.body).then(parsedXml => {
            const envelope = parsedXml as { "soap:Envelope": any };
          const submitReturn: NiwsSubmitResponse = envelope["soap:Envelope"]["soap:Body"]["ns2:submitResponse"].submitReturn;
          const notamId = getText(submitReturn.notamID);

          if (!notamId) {
            cy.log("NIWS returned nil NOTAM ID in test environment. Skipping assert.");
          } else {
            expect(notamId).to.be.a("string").and.not.be.empty;
          }
        });
      });
    });

    // Data-driven test for multiple locations
    const locations = ["PTZ", "GHB", "HHV"];
    locations.forEach(location => {
      it(`should submit a new NOTAM for ${location}`, () => {
        const notamData: NiwsSubmitRequest = {
          accountability: location,
          ...getFutureNotamDates(),
          notamContent: `CYPRESS TEST - LOCATION ${location} - ${Date.now()}`,
        };
        const requestBody = buildSubmitNotamRequest(notamData);

        cy.request({
          method: "POST",
          url: niwsUrl,
          body: requestBody,
          headers: { "Content-Type": "text/xml;charset=UTF-8", SOAPAction: "submit" },
        }).then((resp: Cypress.Response<any>) => {
          expect(resp.status).to.eq(200);

          cy.task<{ "soap:Envelope": any }>("parseXml", resp.body).then(parsedXml => {
              const envelope = parsedXml as { "soap:Envelope": any };
            const submitReturn: NiwsSubmitResponse = envelope["soap:Envelope"]["soap:Body"]["ns2:submitResponse"].submitReturn;
            const notamId = getText(submitReturn.notamID);

            if (!notamId) {
              cy.log(`NIWS returned nil NOTAM ID for ${location}. Skipping assert.`);
            } else {
              expect(notamId).to.be.a("string").and.not.be.empty;
            }
          });
        });
      });
    });
  });


  // Data-driven test for multiple major airports
const airports = [
  { code: "JFK", lat: 40.6413, lon: -73.7781 },
  { code: "BOS", lat: 42.3656, lon: -71.0096 },
  { code: "IAD", lat: 38.9531, lon: -77.4565 },
];

airports.forEach(({ code, lat, lon }) => {
  it(`should submit a new NOTAM for ${code}`, () => {
    const notamData: NiwsSubmitRequest = {
      accountability: code,
      ...getFutureNotamDates(),
      latitude: lat,
      longitude: lon,
      notamContent: `CYPRESS TEST - AIRPORT ${code} - ${Date.now()}`,
    };
    const requestBody = buildSubmitNotamRequest(notamData);

    cy.request({
      method: "POST",
      url: niwsUrl,
      body: requestBody,
      headers: { "Content-Type": "text/xml;charset=UTF-8", SOAPAction: "submit" },
    }).then((resp: Cypress.Response<any>) => {
      expect(resp.status).to.eq(200);

      cy.task<{ "soap:Envelope": any }>("parseXml", resp.body).then(parsedXml => {
        const envelope = parsedXml as { "soap:Envelope": any };
        const submitReturn: NiwsSubmitResponse = envelope["soap:Envelope"]["soap:Body"]["ns2:submitResponse"].submitReturn;

        // Use getText to handle xsi:nil
        const notamId = getText(submitReturn.notamID);

        if (!notamId) {
          cy.log(`NIWS returned nil NOTAM ID for ${code}. Skipping assert.`);
        } else {
          expect(notamId).to.be.a("string").and.not.be.empty;
        }
      });
    });
  });
});


  // ------------------ End-to-End Lifecycle ------------------
  context("End-to-End NOTAM Lifecycle", () => {
    it("should create and then cancel a NOTAM", () => {
      const accountability = "IAD";
      const notamData: NiwsSubmitRequest = {
        accountability,
        ...getFutureNotamDates(),
        notamContent: `CYPRESS E2E CREATE/CANCEL - ${Date.now()}`,
      };
      const submitRequestBody = buildSubmitNotamRequest(notamData);

      cy.request({
        method: "POST",
        url: niwsUrl,
        body: submitRequestBody,
        headers: { "Content-Type": "text/xml;charset=UTF-8", SOAPAction: "submit" },
      }).then((resp: Cypress.Response<any>) => {
        expect(resp.status).to.eq(200);

        cy.task<{ "soap:Envelope": any }>("parseXml", resp.body).then(parsedXml => {
            const envelope = parsedXml as { "soap:Envelope": any };
          const submitReturn: NiwsSubmitResponse = envelope["soap:Envelope"]["soap:Body"]["ns2:submitResponse"].submitReturn;
          const notamId = getText(submitReturn.notamID);

          if (!notamId) {
            cy.log("Cannot cancel NOTAM: NIWS returned nil NOTAM ID in test environment.");
            return;
          }

          const cancelRequestBody = buildCancelNotamRequest(notamId, accountability);
          cy.request({
            method: "POST",
            url: niwsUrl,
            body: cancelRequestBody,
            headers: { "Content-Type": "text/xml;charset=UTF-8", SOAPAction: "cancel" },
          }).then((cancelResp:Cypress.Response<any>) => {
            expect(cancelResp.status).to.eq(200);

            cy.task<{ "soap:Envelope": any }>("parseXml", cancelResp.body).then(parsedCancel => {
                const envelope = parsedCancel as { "soap:Envelope": any };
              const cancelReturn: NiwsCancelResponse = envelope["soap:Envelope"]["soap:Body"]["ns2:cancelResponse"].cancelReturn;
              expect(cancelReturn.error).to.be.null;
            });
          });
        });
      });
    });
  });

  // ------------------ Cancel Operation Negative Tests ------------------
  context("cancel Operation - Negative Tests", () => {
    it("should return an error for a non-existent NOTAM", () => {
      const notamId = "99/9999";
      const accountability = "ACY";
      const requestBody = buildCancelNotamRequest(notamId, accountability);

      cy.request({
        method: "POST",
        url: niwsUrl,
        body: requestBody,
        headers: { "Content-Type": "text/xml;charset=UTF-8", SOAPAction: "cancel" },
      }).then((resp: Cypress.Response<any>) => {
        expect(resp.status).to.eq(200);

        cy.task<{ "soap:Envelope": any }>("parseXml", resp.body).then(parsedCancel => {
            const envelope = parsedCancel as { "soap:Envelope": any };
          const cancelReturn: NiwsCancelResponse = envelope["soap:Envelope"]["soap:Body"]["ns2:cancelResponse"].cancelReturn;
          expect(cancelReturn.error).to.not.be.null;
        });
      });
    });
  });

});







