import { z } from "zod";
import { CrudPage } from "../components/CrudPage";
import { useAuth } from "../lib/auth";
import type { CastElement } from "../lib/types";

const schema = z.object({
  name: z.string().min(1)
});

export function CastElementsPage(): JSX.Element {
  const auth = useAuth();

  return (
    <CrudPage<CastElement>
      title="العناصر المصبوبة"
      queryKey="cast-elements"
      listChannel="cast_elements.list"
      createChannel="cast_elements.create"
      updateChannel="cast_elements.update"
      disableChannel="cast_elements.disable"
      schema={schema}
      fields={[
        { name: "name", label: "اسم العنصر" }
      ]}
      columns={[
        { key: "name", header: "الاسم" },
        { key: "status", header: "الحالة" }
      ]}
      canCreate={auth.has("settings.edit")}
      canEdit={auth.has("settings.edit")}
      canDelete={auth.isAdmin}
      deleteChannel="cast_elements.delete"
      canDisable={auth.has("settings.edit")}
    />
  );
}
