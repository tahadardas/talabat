import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { CrudPage } from "../components/CrudPage";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { Driver, Vehicle, PumpType } from "../lib/types";

const schema = z.object({
  vehicleNo: z.string().min(1),
  plateNo: z.string().min(1),
  type: z.preprocess((value) => (value === "" || value == null ? "MIXER" : value), z.enum(["MIXER", "PUMP"])).default("MIXER"),
  ownership: z.preprocess((value) => (value === "" || value == null ? "owned" : value), z.enum(["owned", "rented"])).default("owned"),
  rentalOwnerName: z.string().optional().default(""),
  rentalStartDate: z.string().optional().default(""),
  rentalEndDate: z.string().optional().default(""),
  defaultDriverId: z.preprocess((value) => (value === "" ? null : value), z.string().uuid().nullable().optional()),
  pumpTypeId: z.preprocess((value) => (value === "" ? null : value), z.string().uuid().nullable().optional())
});

export function VehiclesPage(): JSX.Element {
  const auth = useAuth();
  
  const drivers = useQuery({
    queryKey: ["drivers"],
    queryFn: () => invokeApi<Driver[]>("drivers.list", auth.token ?? undefined)
  });

  const pumpTypes = useQuery({
    queryKey: ["pumpTypes"],
    queryFn: () => invokeApi<PumpType[]>("pump_types.list", auth.token ?? undefined)
  });

  return (
    <CrudPage<Vehicle>
      title="السيارات"
      queryKey="vehicles"
      listChannel="vehicles.list"
      createChannel="vehicles.create"
      updateChannel="vehicles.update"
      disableChannel="vehicles.disable"
      schema={schema}
      fields={[
        { name: "vehicleNo", label: "رقم السيارة" },
        { name: "plateNo", label: "رقم اللوحة" },
        {
          name: "type",
          label: "نوع السيارة",
          type: "select",
          options: [
            { label: "جبالة", value: "MIXER" },
            { label: "مضخة", value: "PUMP" }
          ],
          defaultValue: "MIXER"
        },
        {
          name: "pumpTypeId",
          label: "نوع الصب (للمضخات فقط)",
          type: "select",
          options: [
            { label: "بدون / ليست مضخة", value: "" },
            ...(pumpTypes.data ?? []).map((pt) => ({ label: pt.name, value: pt.id }))
          ]
        },
        {
          name: "ownership",
          label: "الملكية",
          type: "select",
          defaultValue: "owned",
          options: [
            { label: "مملوكة للشركة", value: "owned" },
            { label: "مستأجرة", value: "rented" }
          ]
        },
        { name: "rentalOwnerName", label: "صاحب السيارة المستأجرة" },
        { name: "rentalStartDate", label: "بداية الإيجار", type: "date" },
        { name: "rentalEndDate", label: "نهاية الإيجار", type: "date" },
        {
          name: "defaultDriverId",
          label: "السائق الافتراضي",
          type: "select",
          options: (drivers.data ?? []).map((driver) => ({ label: driver.name, value: driver.id }))
        }
      ]}
      columns={[
        { key: "vehicleNo", header: "رقم السيارة" },
        { key: "plateNo", header: "اللوحة" },
        { key: "typeLabel", header: "نوع السيارة" },
        { key: "pumpTypeName", header: "نوع الصب (للمضخة)" },
        { key: "ownershipLabel", header: "الملكية" },
        { key: "rentalOwnerName", header: "صاحب المستأجرة" },
        { key: "rentalEndDate", header: "نهاية الإيجار" },
        { key: "defaultDriverName", header: "السائق الافتراضي" },
        { key: "status", header: "الحالة" }
      ]}
      canCreate={auth.has("vehicles.create")}
      canEdit={auth.has("vehicles.edit")}
      canDisable={auth.has("vehicles.edit")}
      canDelete={auth.has("vehicles.edit")}
      deleteChannel="vehicles.delete"
    />
  );
}
