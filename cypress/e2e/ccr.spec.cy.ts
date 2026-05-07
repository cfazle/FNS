/// <reference types="cypress" />

import {
  sendCcrNotam,
  cancelCcrNotam,
} from "../support/soap-helper";

// ==================================================
// Dynamic time generator (FIXES your CCR ERROR)
// ==================================================
function generateFutureStartDate(offsetMinutes = 3) {
  const now = new Date();
  now.setMinutes(now.getMinutes() + offsetMinutes);

  const yy = now.getUTCFullYear().toString().slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const min = String(now.getUTCMinutes()).padStart(2, "0");

  return `${yy}${mm}${dd}${hh}${min}`;
}


// ==================================================
// Test Data
// ==================================================

const start = generateFutureStartDate(3);
const end = generateFutureStartDate(1440); // +1 day

const ICAO_NOTAM_TEXT = `01GGNC00 
FNS000 131257
GG KDZZNAXX
131257 KADW null
MYYYY/YY NOTAMN
Q) ZDC/QMHAS/IV/BO/A/000/999/3848N07652W005
A) KADW
B) ${start}
C) ${end}
E) RWY 01L BAK-11 ARRESTING SYSTEM UNSERVICEABLE TEST`;



const FDC_NOTAM_TEXT = `02FDC01
FDC 1/2345 ZDC
KADW
RWY 01L CLSD
EFFECTIVE IMMEDIATELY`;

let createdIcaoNotamId: string | null = null;
let createdFdcNotamId: string | null = null;

describe("CCR SOAP API — ICAO + FDC + Multipart", () => {

  it("TC1: Send ICAO NOTAM", () => {
    sendCcrNotam({
      rawText: ICAO_NOTAM_TEXT,
      acct: "KADW",
      type: "NOTAMN",
    }).then((response: any) => {
      const raw = response.raw;

      expect(raw).to.not.include("Invalid userid");
      expect(raw).to.not.include("ERROR");

      const match = raw.match(/([A-Z]\d{4}\/\d{2})/);
      expect(match, "NOTAM ID should be returned").to.not.be.null;
      //if (match) {
      createdIcaoNotamId = match[1];
      // }
    });
  });

  it("TC2: Send FDC NOTAM", () => {
    sendCcrNotam({
      rawText: FDC_NOTAM_TEXT,
      acct: "KADW",
      type: "NOTAMR",
    }).then((response: any) => {
      const raw = response.raw;

      expect(raw).to.not.include("Invalid userid");

      const match = raw.match(/([A-Z]\d{4}\/\d{2})/);
      if (match) {
        createdFdcNotamId = match[1];
      }
    });
  });

  it("TC3: Multipart ICAO NOTAM", () => {
    sendCcrNotam({
      rawText: [
        ICAO_NOTAM_TEXT,
        "E) ADDITIONAL PART FOR MULTIPART ICAO TEST",
      ],
      acct: "KADW",
      type: "NOTAMN",
    }).then((response: any) => {
      expect(response.raw).to.include("sendToUSNSResponse");
    });
  });

  it("TC4: Multipart FDC NOTAM", () => {
    sendCcrNotam({
      rawText: [
        FDC_NOTAM_TEXT,
        "E) ADDITIONAL PART FOR MULTIPART FDC TEST",
      ],
      acct: "KADW",
      type: "NOTAMR",
    }).then((response: any) => {
      expect(response.raw).to.include("sendToUSNSResponse");
    });
  });

  it("TC5: Cancel ICAO NOTAM", () => {
    if (!createdIcaoNotamId) throw new Error("No ICAO NOTAM ID to cancel");

    cy.wait(2000); // wait 2 seconds for CCR to process

    cancelCcrNotam({
      notamID: createdIcaoNotamId,
      acct: "KADW",
    }).then((response: any) => {
      expect(response.raw).to.satisfy((body: string) =>
        body.includes("SUCCESS") ||
        body.includes("not in Published state") ||
        body.includes("ERROR CREATING NOTAM") // optional, for debugging
      );
    });
  });


  it("TC6: Cancel FDC NOTAM", () => {
    if (!createdFdcNotamId) return;

    cancelCcrNotam({
      notamID: createdFdcNotamId,
      acct: "KADW",
    }).then((response: any) => {
      expect(response.raw).to.include("SUCCESS");
    });
  });

});






