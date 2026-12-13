import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { CrudPage } from "../components/CrudPage";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { Customer, Project } from "../lib/types";

const schema = z.object({
  customerId: z.string().trim().min(1, "الزبون مطلوب"),
  name: z.string().min(1),
  area: z.string().optional().default(""),
  address: z.string().optional().default("")
});

export function ProjectsPage(): JSX.Element {
  const auth = useAuth();
  const customers = useQuery({
    queryKey: ["customers"],
    queryFn: () => invokeApi<Customer[]>("customers.list", auth.token ?? undefined)
  });

  return (
    <CrudPage<Project>
      title="المشاريع"
      queryKey="projects"
      listChannel="projects.list"
      createChannel="projects.create"
      updateChannel="projects.update"
      disableChannel="projects.disable"
      deleteChannel="projects.delete"
      schema={schema}
      fields={[
        {
          name: "customerId",
          label: "الزبون",
          type: "select",
          options: (customers.data ?? []).map((customer) => ({ label: customer.name, value: customer.id }))
        },
        { name: "name", label: "اسم المشروع" },
        { name: "area", label: "المنطقة" },
        { name: "address", label: "العنوان" }
      ]}
      columns={[
        { key: "name", header: "المشروع" },
        { key: "customerName", header: "الزبون" },
        { key: "area", header: "المنطقة" },
        { key: "address", header: "العنوان" },
        { key: "status", header: "الحالة" }
      ]}
      canCreate={auth.has("orders.create")}
      canEdit={auth.has("orders.edit")}
      canDisable={auth.has("orders.delete")}
      canDelete={auth.isAdmin}
    />
  );
}
