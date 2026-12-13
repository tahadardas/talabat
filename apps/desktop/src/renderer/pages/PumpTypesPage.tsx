import { z } from "zod";
import { CrudPage } from "../components/CrudPage";
import { useAuth } from "../lib/auth";
import type { PumpType } from "../lib/types";

const schema = z.object({
  name: z.string().min(1)
});

export function PumpTypesPage(): JSX.Element {
  const auth = useAuth();

  return (
    <CrudPage<PumpType>
      title="أنواع الصب"
      queryKey="pump-types"
      listChannel="pump_types.list"
      createChannel="pump_types.create"
      updateChannel="pump_types.update"
      disableChannel="pump_types.disable"
      schema={schema}
      fields={[
        { name: "name", label: "نوع الصب" }
      ]}
      columns={[
        { key: "name", header: "الاسم" },
        { key: "status", header: "الحالة" }
      ]}
      canCreate={auth.has("settings.edit")}
      canEdit={auth.has("settings.edit")}
      canDelete={auth.isAdmin}
      deleteChannel="pump_types.delete"
      canDisable={auth.has("settings.edit")}
    />
  );
}
