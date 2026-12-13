import { StatCard } from "../../components/ui";
import { formatNumber } from "./utils";

export interface OrdersStatsPanelProps {
  orderCount: number;
  ticketCount: number;
  totalRequestedQuantityM3: number;
  totalDeliveredQuantityM3: number;
  totalCementConsumptionKg: number;
  cementBalanceKg: number;
}

export function OrdersStatsPanel({
  orderCount,
  ticketCount,
  totalRequestedQuantityM3,
  totalDeliveredQuantityM3,
  totalCementConsumptionKg,
  cementBalanceKg,
}: OrdersStatsPanelProps): JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6 animate-fade-in">
      <StatCard title="عدد الطلبيات" value={orderCount} />
      <StatCard title="عدد الإيصالات" value={ticketCount} />
      <StatCard title="مجموع الكميات المطلوبة" value={formatNumber(totalRequestedQuantityM3)} />
      <StatCard title="مجموع الكميات المحملة" value={formatNumber(totalDeliveredQuantityM3)} />
      <StatCard title="مصروف الإسمنت" value={`${formatNumber(totalCementConsumptionKg)} كغ`} />
      <StatCard title="رصيد الإسمنت الحالي" value={`${formatNumber(cementBalanceKg)} كغ`} />
    </div>
  );
}
