/// <reference types="cypress" />

import type { CancellNotamRequest } from "./soap-helper";

declare global {
  namespace Cypress {
    interface Chainable {
      /**
       * CCR cancel NOTAM (ICAO or FDC)
       */
      requestCcrCancel(
        cancel: CancellNotamRequest
      ): Chainable<{ status: number; body: string }>;

      requestNiwsSubmit(
      data: import("../interfaces/niws").NiwsSubmitRequest,
      creds?: import("../interfaces/niws").NiwsCredentials
    ): Chainable;

    requestNiwsCancel(
      data: import("../interfaces/niws").NiwsCancelRequest,
      creds?: import("../interfaces/niws").NiwsCredentials
    ): Chainable;
    }
  }
}

export {};


