import type { AccountantOrderForRules, AccountantReport } from "../types/core";

export function buildAccountantReport(orders: readonly AccountantOrderForRules[], fromDate: string, toDate: string): AccountantReport {
  const postedOrders = orders.filter(
    (order) => order.postingStatus === "POSTED" && order.orderDate >= fromDate && order.orderDate <= toDate
  );

  return {
    orders: postedOrders,
    totals: {
      deliveredQuantityM3: postedOrders.reduce((sum, order) => sum + order.deliveredQuantityM3, 0),
      cementConsumptionKg: postedOrders.reduce((sum, order) => sum + order.cementConsumptionKg, 0)
    }
  };
}
