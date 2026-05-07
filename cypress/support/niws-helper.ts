import {
  NiwsSubmitRequest,
  NiwsCancelRequest,
  NiwsSubmitResponse,
  NiwsCancelResponse,
  NiwsCredentials,
} from "../interfaces/niws";

export type {
  NiwsSubmitRequest,
  NiwsCancelRequest,
  NiwsSubmitResponse,
  NiwsCancelResponse,
  NiwsCredentials,
};

/**
 * Generate future NOTAM data for tests
 */
export const getFutureNotamDates = () => {
  const now = new Date();
  const pad = (num: number) => num.toString().padStart(2, "0");

  const effectiveDate = `${now.getFullYear().toString().slice(2)}${pad(
    now.getMonth() + 1
  )}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}`;

  const durationDate = `${now.getFullYear().toString().slice(2)}${pad(
    now.getMonth() + 1
  )}${pad(now.getDate() + 1)}${pad(now.getHours())}${pad(now.getMinutes())}`;

  return {
    effectiveDate,
    durationDate,
    startTime: effectiveDate,
    endTime: durationDate,
    latitude: 39.4575833333333,
    longitude: -74.5771666666667,
    originDateHourMinuteText: `${pad(now.getDate())}${pad(now.getHours())}${pad(
      now.getMinutes()
    )}`,
    originText: "DNOTAM",
    radius: 5,
  };
};

/**
 * Resolve credentials safely (prevents undefined SOAP auth)
 */
const resolveCredentials = (
  credentials: NiwsCredentials = {}
): { userId: string; password: string } => {
  const userId =
    credentials.userId ?? Cypress.env("NIWS_USER") ?? "";
  const password =
    credentials.password ?? Cypress.env("NIWS_PASSWORD") ?? "";

  if (!userId || !password) {
    throw new Error("NIWS credentials are missing");
  }

  return { userId, password };
};

/**
 * Build SOAP envelope for submitting a NOTAM
 */
export const buildSubmitNotamRequest = (
  data: NiwsSubmitRequest,
  credentials: NiwsCredentials = {}
): string => {
  const { userId, password } = resolveCredentials(credentials);

  return `
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <soapenv:Body>
    <submit xmlns="http://session.ejb.niws.naimes">
      <request xmlns="">
        <userID>${userId}</userID>
        <password>${password}</password>
      </request>
      <notam xmlns="">
        <accountability>${data.accountability}</accountability>
        <fir xsi:nil="true"/>
        <durationDate>${data.durationDate}</durationDate>
        <effectiveDate>${data.effectiveDate}</effectiveDate>
        <qcode xsi:nil="true"/>
        <latitude>${data.latitude}</latitude>
        <longitude>${data.longitude}</longitude>
        <upperFlightLevel xsi:nil="true"/>
        <maximumAltitude xsi:nil="true"/>
        <lowerFlightLevel xsi:nil="true"/>
        <minimumAltitude xsi:nil="true"/>
        <notamID xsi:nil="true"/>
        <notamLocations>
          <NotamLocation>
            <identifier>${data.accountability}</identifier>
            <locationCode>${data.accountability}</locationCode>
            <sourceCode>D</sourceCode>
          </NotamLocation>
        </notamLocations>
        <notamParts>
          <NotamPart>
            <identifier>1</identifier>
            <notamPartNumber>1</notamPartNumber>
            <notamPartContent>${data.notamContent}</notamPartContent>
            <notamPartSchedule></notamPartSchedule>
          </NotamPart>
        </notamParts>
        <purposeCode xsi:nil="true"/>
        <scopeCode xsi:nil="true"/>
        <notamType xsi:nil="true"/>
        <originAddress>${data.accountability}</originAddress>
        <originDateHourMinuteText>${data.originDateHourMinuteText}</originDateHourMinuteText>
        <originText>${data.originText}</originText>
        <radius>${data.radius}</radius>
        <series xsi:nil="true"/>
        <trafficCode xsi:nil="true"/>
      </notam>
    </submit>
  </soapenv:Body>
</soapenv:Envelope>
  `.trim();
};


/**
 * Build SOAP envelope for cancelling a NOTAM
 */
export const buildCancelNotamRequest = (
  notamID: string,
  accountability: string,
  credentials: NiwsCredentials = {}
): string => {
  const { userId, password } = resolveCredentials(credentials);

  return `
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <soapenv:Body>
    <cancel xmlns="http://session.ejb.niws.naimes">
      <request xmlns="">
        <userID>${userId}</userID>
        <password>${password}</password>
      </request>
      <notam xmlns="">
        <accountability>${accountability}</accountability>
        <notamID>${notamID}</notamID>
      </notam>
    </cancel>
  </soapenv:Body>
</soapenv:Envelope>
  `.trim();
};


/**
 * Extracts text from parsed SOAP element.
 * Returns null if xsi:nil="true" or element is missing
 */
export const getText = (node: any): string | null => {
  if (!node) return null;
  if (typeof node === "string") return node;
  if ("_" in node) return node._;
  return null;
};


/**
 * Helper to test invalid credentials (userID / password)
 */
export const testAuthenticationFailure = (
  requestBody: string,
  soapAction: "submit" | "cancel",
  expectedFault: string
) => {
  cy.request({
    method: "POST",
    url: "/nmsniws/v1/soap/niws",
    body: requestBody,
    headers: {
      "Content-Type": "text/xml;charset=UTF-8",
      SOAPAction: soapAction,
    },
    failOnStatusCode: false,
  }).then((resp: Cypress.Response<any>) => {
    expect(resp.status).to.eq(500);
    expect(resp.body).to.include(expectedFault);
  });
};


