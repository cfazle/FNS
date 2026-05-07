import { parseStringPromise } from "xml2js";

export const buildSendNotamRequest = (notamText: string, accountability: string, type: string) => {
  return `
  <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ns="http://notam.ccr.faa.gov/">
    <soapenv:Header/>
    <soapenv:Body>
      <ns:sendToUSNS>
        <ns:notamText>${notamText}</ns:notamText>
        <ns:accountability>${accountability}</ns:accountability>
        <ns:type>${type}</ns:type>
      </ns:sendToUSNS>
    </soapenv:Body>
  </soapenv:Envelope>
  `;
};

export const requestSendNotam = (requestBody: string) => {
  return cy.task("makeLongPostApiRequest", {
    url: Cypress.config("baseUrl") + "/ccr/soap",
    body: requestBody,
    headers: { "Content-Type": "text/xml" },
    failOnStatusCode: false,
  }).then((resp: any) => parseStringPromise(resp.body).then((parsedXml) => ({ parsedXml })));
};

export const buildCancelNotamRequest = (notamNumber: string, from: string, to: string, type: string) => {
  return `
  <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ns="http://notam.ccr.faa.gov/">
    <soapenv:Header/>
    <soapenv:Body>
      <ns:cancelNotam>
        <ns:notamNumber>${notamNumber}</ns:notamNumber>
        <ns:from>${from}</ns:from>
        <ns:to>${to}</ns:to>
        <ns:type>${type}</ns:type>
      </ns:cancelNotam>
    </soapenv:Body>
  </soapenv:Envelope>
  `;
};

export const requestCancelNotam = (requestBody: string) => {
  return cy.task("makeLongPostApiRequest", {
    url: Cypress.config("baseUrl") + "/ccr/soap",
    body: requestBody,
    headers: { "Content-Type": "text/xml" },
    failOnStatusCode: false,
  }).then((resp: any) => parseStringPromise(resp.body).then((parsedXml) => ({ parsedXml })));
};
