import axios from 'axios';
import { createCcrCancelEnvelope } from "./soap-helper";

Cypress.Commands.add('getBearerToken', (env = 'STAGING') => {
  const clientId = Cypress.env(`${env}_KEY`);
  const clientSecret = Cypress.env(`${env}_SECRET`);
  const url =
    env === 'STAGING'
      ? process.env.NMS_API_STAGING_URL
      : process.env.NMS_API_PROD_URL;

  return axios({
    method: 'post',
    url: `${url}/v1/auth/token`,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    auth: {
      username: clientId,
      password: clientSecret,
    },
    data: 'grant_type=client_credentials',
  }).then((res) => res.data.access_token);
});

Cypress.Commands.add("requestCcrCancel", (cancel) => {
  const soapBody = createCcrCancelEnvelope(cancel);

  return cy.task("makeLongPostApiRequest", {
    url: Cypress.env("CCR_URL"),
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      SOAPAction: '"cancelNotam"',
    },
    body: soapBody,
  });
});

