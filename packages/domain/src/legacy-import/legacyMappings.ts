import { LegacyMapping } from "./types";

export const DEFAULT_LEGACY_MAPPING: LegacyMapping = {
  orders: {
    legacy_order_id: "id",
    customer_name: "coustomer_name",
    order_date: "date",
    requested_quantity_m3: "kamya",
    ayar: "ayar",
    pump_type: "madakha",
    project_name: "MASROUU",
    area: "inoan",
    representative_name: "coustomer::moatamad"
  },
  tickets: {
    legacy_ticket_no: "count_esal",
    ticket_date: "date",
    driver_name: "saaeq_name",
    vehicle_no: "num_car",
    delivered_quantity_m3: "kamya_mankola",
    distance_km: "masafa",
    ayar: "ayar",
    customer_name: "talabat::coustomer_name",
    project_name: "talabat::MASROUU",
    area: "talabat::inoan"
  }
};
