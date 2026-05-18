import { z } from "zod";
import { CrudPage } from "../components/CrudPage";
import { useAuth } from "../lib/auth";
import type { Customer } from "../lib/types";

const schema = z.object({
  name: z.string().min(1),
  phone: z.string().optional().default(""),
  address: z.string().optional().default(""),
  taxNumber: z.string().optional().default("")
});

export function CustomersPage(): JSX.Element {
  const auth = useAuth();
  return (
    <CrudPage<Customer>
      title="الزبائن"
      queryKey="customers"
      listChannel="customers.list"
      createChannel="customers.create"
      updateChannel="customers.update"
      disableChannel="customers.disable"
      deleteChannel="customers.delete"
      schema={schema}
      fields={[
        { name: "name", label: "اسم الزبون" },
        { name: "phone", label: "الهاتف" },
        { name: "address", label: "العنوان" },
        { name: "taxNumber", label: "الرقم الضريبي" }
      ]}
      columns={[
        { key: "name", header: "الاسم" },
        { key: "phone", header: "الهاتف" },
        { key: "address", header: "العنوان" },
        { key: "status", header: "الحالة" }
      ]}
      canCreate={auth.has("orders.create")}
      canEdit={auth.has("orders.edit")}
      canDisable={auth.has("orders.delete")}
      canDelete={auth.has("orders.delete")}
    />
  );
}
