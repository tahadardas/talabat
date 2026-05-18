export interface LegacyOrderRow {
  id: string;
  coustomer_name: string;
  date: string | number;
  kamya: number;
  ayar: string | number;
  madakha: string;
  MASROUU: string;
  inoan: string;
  kamyA_MOHAMALA?: number;
  masroof?: number;
  "coustomer::moatamad"?: string;
  [key: string]: any;
}

export interface LegacyTicketRow {
  count_esal: string | number;
  date: string | number;
  saaeq_name: string;
  num_car: string | number;
  kamya_mankola: number;
  masafa: number;
  ayar: string | number;
  "talabat::coustomer_name": string;
  "talabat::MASROUU": string;
  "talabat::inoan": string;
  masroof?: number;
  [key: string]: any;
}

export interface LegacyMapping {
  orders: Record<string, string>;
  tickets: Record<string, string>;
}

export interface ImportValidationResult {
  orders: {
    total: number;
    valid: number;
    invalid: number;
    duplicates: number;
  };
  tickets: {
    total: number;
    valid: number;
    invalid: number;
    unmatched: number;
    duplicates: number;
  };
  masterData: {
    newCustomers: number;
    newProjects: number;
    newVehicles: number;
    newDrivers: number;
    newGrades: number;
  };
  warnings: string[];
  errors: string[];
}

export interface ImportOptions {
  sourceName: string;
  preserveLegacyNumbers: boolean;
  createMissingOrdersFromTickets: boolean;
  postingStatus: "POSTED" | "DRAFT";
  cementStockMode: "OPERATIONAL_ONLY" | "REBUILD_STOCK";
  dryRun: boolean;
}
