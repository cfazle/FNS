/// <reference types="cypress" />

export interface XmlQueryPayload {
  [key: string]: string;
}

export function xmlQuery(
  payload: XmlQueryPayload,
  baseUrl: string,
  options?: Partial<Cypress.RequestOptions>
): Cypress.Chainable<Cypress.Response<any>> {
  const body = new URLSearchParams(payload).toString();

  return cy.request({
    method: "POST",
    url: `${baseUrl}/nmsxmlq/v1/search`,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    ...options,
  });
}

// Utility to parse XML string to JSON
export function parseXml(xmlString: string): any {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlString, "application/xml");
  return xmlDoc;
}

