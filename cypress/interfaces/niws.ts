// interfaces/niws.ts

// Request for submitting a NOTAM
export interface NiwsSubmitRequest {
  accountability: string;
  startTime: string; // optional, used for legacy/other purposes
  endTime: string;   // optional
  notamContent: string;

  // Added fields to match SOAP request
  durationDate: string;              // e.g., "2601291200"
  effectiveDate: string;             // e.g., "2601281200"
  latitude: number;                  // e.g., 39.4575833333333
  longitude: number;                 // e.g., -74.5771666666667
  originDateHourMinuteText: string;  // e.g., "302009"
  originText: string;                // e.g., "DNOTAM"
  radius?: number;                   // default 5
}

// Request for cancelling a NOTAM
export interface NiwsCancelRequest {
  notamID: string;
  accountability: string;
}

// Response after submitting a NOTAM
export interface NiwsSubmitResponse {
  notamID?: string;
  error?: any;
  errors?: { Error: { code: string; message: string } | Array<{ code: string; message: string }> };
}

// Response after cancelling a NOTAM
export interface NiwsCancelResponse {
  error?: any;
  errors?: { Error: { code: string; message: string } | Array<{ code: string; message: string }> };
}

// Optional credentials interface
export interface NiwsCredentials {
  userId?: string;
  password?: string;
}




