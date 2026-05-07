import { NiwsSubmitRequest, NiwsCancelRequest } from "../interfaces/niws";
import { createNiwsSubmitEnvelope, createNiwsCancelEnvelope } from "./niws-helper";

const niwsUrl = "/nmsniws/v1/soap/niws";

Cypress.Commands.add("requestNiwsSubmit", (data, creds) => {
  const body = createNiwsSubmitEnvelope(data, creds);

  return cy.request({
    method: "POST",
    url: niwsUrl,
    body,
    headers: {
      "Content-Type": "text/xml;charset=UTF-8",
      SOAPAction: "submit",
    },
    failOnStatusCode: false,
  });
});

Cypress.Commands.add("requestNiwsCancel", (data, creds) => {
  const body = createNiwsCancelEnvelope(data, creds);

  return cy.request({
    method: "POST",
    url: niwsUrl,
    body,
    headers: {
      "Content-Type": "text/xml;charset=UTF-8",
      SOAPAction: "cancel",
    },
    failOnStatusCode: false,
  });
});
