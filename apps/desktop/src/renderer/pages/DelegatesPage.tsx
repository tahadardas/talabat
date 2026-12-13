import { z } from "zod";
import { CrudPage } from "../components/CrudPage";
import { useAuth } from "../lib/auth";
import type { Delegate } from "../lib/types";

const schema = z.object({
  name: z.string().min(1, "الاسم مطلوب"),
  phone: z.string().optional().default("")
});

export function DelegatesPage(): JSX.Element {
  const auth = useAuth();

  return (
    <CrudPage<Delegate>
      title="المعتمدون والمندوبون"
      queryKey="delegates"
      listChannel="delegates.list"
      createChannel="delegates.create"
      updateChannel="delegates.update"
      disableChannel="delegates.disable"
      schema={schema}
      fields={[
        { name: "name", label: "اسم المعتمد/المندوب" },
        { name: "phone", label: "رقم الهاتف" }
      ]}
      columns={[
        { key: "name", header: "الاسم" },
        { key: "phone", header: "الهاتف" },
        { key: "status", header: "الحالة" }
      ]}
      canCreate={auth.has("settings.edit")}
      canEdit={auth.has("settings.edit")}
      canDelete={auth.isAdmin}
      deleteChannel="delegates.delete"
      canDisable={auth.has("settings.edit")}
    />
  );
}
