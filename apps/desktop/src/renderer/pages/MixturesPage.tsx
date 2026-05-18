import { z } from "zod";
import { CrudPage } from "../components/CrudPage";
import { useAuth } from "../lib/auth";
import type { Mixture } from "../lib/types";

const schema = z.object({
  name: z.string().min(1),
  cementKgPerM3: z.coerce.number().positive()
});

export function MixturesPage(): JSX.Element {
  const auth = useAuth();
  return (
    <CrudPage<Mixture>
      title="الخلطات"
      queryKey="mixtures"
      listChannel="mixtures.list"
      createChannel="mixtures.create"
      updateChannel="mixtures.update"
      disableChannel="mixtures.disable"
      schema={schema}
      fields={[
        { name: "name", label: "الخلطة" },
        { name: "cementKgPerM3", label: "إسمنت كغ/م3", type: "number" }
      ]}
      columns={[
        { key: "name", header: "الخلطة" },
        { key: "cementKgPerM3", header: "كغ إسمنت / م3" },
        { key: "status", header: "الحالة" }
      ]}
      canCreate={auth.has("settings.edit")}
      canEdit={auth.has("settings.edit")}
      canDisable={auth.has("settings.edit")}
      canDelete={auth.has("settings.edit")}
      deleteChannel="mixtures.delete"
    />
  );
}