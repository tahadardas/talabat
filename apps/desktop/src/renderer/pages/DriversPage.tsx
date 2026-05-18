import { z } from "zod";
import { CrudPage } from "../components/CrudPage";
import { useAuth } from "../lib/auth";
import type { Driver } from "../lib/types";

const schema = z.object({
  name: z.string().min(1),
  phone: z.string().optional().default(""),
  licenseNo: z.string().optional().default("")
});

export function DriversPage(): JSX.Element {
  const auth = useAuth();
  return (
    <CrudPage<Driver>
      title="السائقون"
      queryKey="drivers"
      listChannel="drivers.list"
      createChannel="drivers.create"
      updateChannel="drivers.update"
      disableChannel="drivers.disable"
      schema={schema}
      fields={[
        { name: "name", label: "اسم السائق" },
        { name: "phone", label: "الهاتف" },
        { name: "licenseNo", label: "رقم الرخصة" }
      ]}
      columns={[
        { key: "name", header: "الاسم" },
        { key: "phone", header: "الهاتف" },
        { key: "licenseNo", header: "الرخصة" },
        { key: "status", header: "الحالة" }
      ]}
      canCreate={auth.has("vehicles.create")}
      canEdit={auth.has("vehicles.edit")}
      canDisable={auth.has("vehicles.edit")}
      canDelete={auth.has("vehicles.edit")}
      deleteChannel="drivers.delete"
    />
  );
}
