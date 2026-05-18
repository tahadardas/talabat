import { z } from "zod";
import { CrudPage } from "../components/CrudPage";
import { useAuth } from "../lib/auth";
import type { ConcreteGrade } from "../lib/types";

const schema = z.object({
  name: z.string().min(1),
  cementKgPerM3: z.coerce.number().positive()
});

export function ConcreteGradesPage(): JSX.Element {
  const auth = useAuth();
  return (
    <CrudPage<ConcreteGrade>
      title="عيارات الخرسانة"
      queryKey="grades"
      listChannel="grades.list"
      createChannel="grades.create"
      updateChannel="grades.update"
      disableChannel="grades.disable"
      schema={schema}
      fields={[
        { name: "name", label: "العيار" },
        { name: "cementKgPerM3", label: "إسمنت كغ/م3", type: "number" }
      ]}
      columns={[
        { key: "name", header: "العيار" },
        { key: "cementKgPerM3", header: "كغ إسمنت / م3" },
        { key: "status", header: "الحالة" }
      ]}
      canCreate={auth.has("settings.edit")}
      canEdit={auth.has("settings.edit")}
      canDisable={auth.has("settings.edit")}
      canDelete={auth.has("settings.edit")}
      deleteChannel="grades.delete"
    />
  );
}
