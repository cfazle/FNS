import { Filter, createGetFeatureEnvelope } from "./soap-helper";

export function performResourceIdSearch(gmlId: string) {
  const filter: Filter = { resourceId: { rid: gmlId } };
  const envelope = createGetFeatureEnvelope(filter);

  return cy.task("makeLongPostApiRequest", {
    url: Cypress.env("NDS_URL"),
    headers: {
      "Content-Type": "text/xml",
      "x-api-key": Cypress.env("NDS_KEY"),
    },
    body: envelope,
  }).then((response: { status: number; body: string }) => {
    expect(response.status).to.eq(200);
    expect(response.body).to.not.include("ExceptionReport");

    const match = response.body.match(/numberReturned="(\d+)"/);
    const count = match ? Number(match[1]) : 0;

    expect(count).to.be.greaterThan(0);

    return response;
  });
}

export const extractGmlId = (xml: string): string | null => {
  const match = xml.match(/gml:id="([^"]+)"/);  

  return match ? match[1] : null;
};
