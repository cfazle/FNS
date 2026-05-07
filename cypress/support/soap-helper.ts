/// <reference types="cypress" />

// ------------------ WFS Helpers ------------------

export interface Filter {
  resourceId?: { rid: string };
  function?: {
    name: string;
    literals: { value: string }[];
  };
}

const generateFilterXml = (filter: Filter): string => {
  if (filter.resourceId) {
    return `<fes:ResourceId rid="${filter.resourceId.rid}"/>`;
  }

  if (filter.function) {
    const literals = filter.function.literals
      .map(l => `<fes:Literal>${l.value}</fes:Literal>`)
      .join("");
    return `<fes:Function name="${filter.function.name}">${literals}</fes:Function>`;
  }

  return "";
};

export const createGetFeatureEnvelope = (filter: Filter): string => `
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:wfs="http://www.opengis.net/wfs/2.0"
                  xmlns:fes="http://www.opengis.net/fes/2.0"
                  xmlns:gml="http://www.opengis.net/gml/3.2">
  <soapenv:Header/>
  <soapenv:Body>
    <wfs:GetFeature service="WFS" version="2.0.0" outputFormat="application/aixm+xml">
      <wfs:Query typeNames="notam:NOTAM">
        <fes:Filter>
          ${generateFilterXml(filter)}
        </fes:Filter>
      </wfs:Query>
    </wfs:GetFeature>
  </soapenv:Body>
</soapenv:Envelope>
`.trim();

// ------------------ CCR Helpers ------------------


import { parseStringPromise } from "xml2js";


const CCR_URL = Cypress.env("CCR_URL");
const CCR_UID = Cypress.env("CCR_UID");
const CCR_PASSWORD = Cypress.env("CCR_PASSWORD");

if (!CCR_URL || !CCR_UID || !CCR_PASSWORD) {
  throw new Error("❌ CCR env vars missing");
}


export interface CCRNotam {
  rawText: string | string[];
  acct?: string; // KADW, FDC, etc.
  type?: "NOTAMN" | "NOTAMR" | "NOTAMC" | "D"; // D for FDC
}

// ------------------ CCR Date Helpers ------------------

function generateCCRDate(offsetMinutes = 3): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() + offsetMinutes);

  const yy = now.getUTCFullYear().toString().slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const min = String(now.getUTCMinutes()).padStart(2, "0");

  return `${yy}${mm}${dd}${hh}${min}`;
}

// Auto-fix ICAO B) and C) lines if present
function injectDynamicDates(text: string): string {
  const start = generateCCRDate(3);
  const end = generateCCRDate(1440); // +1 day

  return text
    .replace(/B\)\s*\d{10}/, `B) ${start}`)
    .replace(/C\)\s*\d{10}/, `C) ${end}`);
}


export function buildCcrSendEnvelope(notam: CCRNotam): string {
  const acct = notam.acct || "KADW";
  const type = notam.type || "NOTAMN";

  const processText = (text: string) => injectDynamicDates(text);

  const partsXml = Array.isArray(notam.rawText)
    ? notam.rawText.map(s => `<string>${processText(s)}</string>`).join("")
    : `<string>${processText(notam.rawText)}</string>`;


  return `
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:ses="http://session.ejb.usns.naimes">
  <soapenv:Header/>
  <soapenv:Body>
    <ses:sendToUSNS>
      <userID>${CCR_UID}</userID>
      <password>${CCR_PASSWORD}</password>
      <notamParts>
        ${partsXml}
      </notamParts>
      <acct>${acct}</acct>
      <type>${type}</type>
    </ses:sendToUSNS>
  </soapenv:Body>
</soapenv:Envelope>
  `.trim();
}
export function sendCcrNotam(notam: CCRNotam) {
  const envelope = buildCcrSendEnvelope(notam);

  return cy.request({
    method: "POST",
    url: CCR_URL,
    headers: {
      "Content-Type": "text/xml;charset=UTF-8",
      SOAPAction: "",
    },
    body: envelope,
    failOnStatusCode: false,
  }).then((resp: Cypress.Response<any>) =>
    parseStringPromise(resp.body).then(parsedXml => ({
      parsedXml,
      raw: resp.body,
      status: resp.status,
    }))
  );
}

export interface CcrCancelNotam {
  notamID?: string;  // FDC
  icaoid?: string;   // ICAO
  acct?: string;
}

export function buildCcrCancelEnvelope(notam: CcrCancelNotam): string {
  const acct = notam.acct || "KADW";

  if (!notam.notamID && !notam.icaoid) throw new Error("Must provide either notamID or icaoid");

  const bodyXml = notam.icaoid
    ? `<ses:cancelNotam>
         <userID>${Cypress.env("CCR_UID")}</userID>
         <password>${Cypress.env("CCR_PASSWORD")}</password>
         <acct>${acct}</acct>
         <icaoid>${notam.icaoid}</icaoid>
       </ses:cancelNotam>`
    : `<ses:cancelNotam>
         <userID>${Cypress.env("CCR_UID")}</userID>
         <password>${Cypress.env("CCR_PASSWORD")}</password>
         <acct>${acct}</acct>
         <notamID>${notam.notamID}</notamID>
       </ses:cancelNotam>`;

  return `
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:ses="http://session.ejb.usns.naimes">
  <soapenv:Header/>
  <soapenv:Body>
    ${bodyXml}
  </soapenv:Body>
</soapenv:Envelope>
  `.trim();
}

export function cancelCcrNotam(notam: CcrCancelNotam) {
  const envelope = buildCcrCancelEnvelope(notam);

  return cy.request({
    method: "POST",
    url: CCR_URL,
    headers: {
      "Content-Type": "text/xml;charset=UTF-8",
      SOAPAction: "",
    },
    body: envelope,
    failOnStatusCode: false,
  }).then((resp: Cypress.Response<any>) =>
    parseStringPromise(resp.body).then(parsedXml => ({
      parsedXml,
      raw: resp.body,
      status: resp.status,
    }))
  );
}
