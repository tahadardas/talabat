import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import type { PermissionCode } from "@ready-mix/domain";
import { Plus, Save } from "lucide-react";
import { DataTable } from "../components/DataTable";
import { Button, Field, Input, Modal, PageTitle, Select } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { AppPermission, AppRole, AppUser } from "../lib/types";

export function UsersRolesPage(): JSX.Element {
  const auth = useAuth();
  const client = useQueryClient();
  const [userModal, setUserModal] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [selectedCodes, setSelectedCodes] = useState<PermissionCode[]>([]);
  const [newUser, setNewUser] = useState({ username: "", password: "", displayName: "", roleId: "" });

  const users = useQuery({
    queryKey: ["users"],
    queryFn: () => invokeApi<AppUser[]>("users.list", auth.token ?? undefined)
  });
  const roles = useQuery({
    queryKey: ["roles"],
    queryFn: () => invokeApi<AppRole[]>("roles.list", auth.token ?? undefined)
  });
  const permissions = useQuery({
    queryKey: ["permissions"],
    queryFn: () => invokeApi<AppPermission[]>("permissions.list", auth.token ?? undefined),
    enabled: auth.has("roles.manage")
  });
  const rolePermissions = useQuery({
    queryKey: ["role-permissions", selectedRoleId],
    queryFn: () => invokeApi<PermissionCode[]>("roles.permissions", auth.token ?? undefined, selectedRoleId),
    enabled: Boolean(selectedRoleId) && auth.has("roles.manage")
  });

  useEffect(() => {
    setSelectedCodes(rolePermissions.data ?? []);
  }, [rolePermissions.data]);

  const createUser = useMutation({
    mutationFn: () => invokeApi("users.create", auth.token ?? undefined, newUser),
    onSuccess: async () => {
      setUserModal(false);
      await client.invalidateQueries({ queryKey: ["users"] });
    }
  });

  const savePermissions = useMutation({
    mutationFn: () => invokeApi("roles.setPermissions", auth.token ?? undefined, { roleId: selectedRoleId, codes: selectedCodes }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["role-permissions", selectedRoleId] });
    }
  });

  const userColumns: Array<ColumnDef<AppUser>> = [
    { header: "المستخدم", accessorKey: "username" },
    { header: "الاسم", accessorKey: "displayName" },
    { header: "الدور", accessorKey: "roleName" },
    { header: "فعال", accessorKey: "isActive" }
  ];

  return (
    <section>
      <PageTitle
        title="المستخدمون والصلاحيات"
        actions={
          auth.has("users.create") ? (
            <Button type="button" onClick={() => setUserModal(true)}>
              <Plus size={16} />
              مستخدم جديد
            </Button>
          ) : null
        }
      />
      <div className="grid grid-cols-[1fr_420px] gap-4">
        <DataTable data={users.data ?? []} columns={userColumns} />
        {auth.has("roles.manage") && (
          <aside className="rounded-lg border border-line bg-white p-4">
            <Field label="الدور">
              <Select value={selectedRoleId} onChange={(event) => setSelectedRoleId(event.target.value)}>
                <option value="">اختر</option>
                {roles.data?.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="mt-4 max-h-[58vh] space-y-2 overflow-auto">
              {permissions.data?.map((permission) => (
                <label key={permission.id} className="flex items-center gap-2 rounded-md border border-line p-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedCodes.includes(permission.code)}
                    onChange={(event) => {
                      setSelectedCodes((current) =>
                        event.target.checked
                          ? [...current, permission.code]
                          : current.filter((code) => code !== permission.code)
                      );
                    }}
                  />
                  <span className="font-semibold">{permission.code}</span>
                  <span className="text-slate-500">{permission.description}</span>
                </label>
              ))}
            </div>
            <Button className="mt-4 w-full" type="button" disabled={!selectedRoleId} onClick={() => savePermissions.mutate()}>
              <Save size={16} />
              حفظ الصلاحيات
            </Button>
          </aside>
        )}
      </div>

      <Modal title="مستخدم جديد" open={userModal} onClose={() => setUserModal(false)}>
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            createUser.mutate();
          }}
        >
          <Field label="اسم المستخدم">
            <Input value={newUser.username} onChange={(event) => setNewUser({ ...newUser, username: event.target.value })} />
          </Field>
          <Field label="الاسم">
            <Input value={newUser.displayName} onChange={(event) => setNewUser({ ...newUser, displayName: event.target.value })} />
          </Field>
          <Field label="كلمة المرور">
            <Input type="password" value={newUser.password} onChange={(event) => setNewUser({ ...newUser, password: event.target.value })} />
          </Field>
          <Field label="الدور">
            <Select value={newUser.roleId} onChange={(event) => setNewUser({ ...newUser, roleId: event.target.value })}>
              <option value="">اختر</option>
              {roles.data?.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="col-span-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUserModal(false)}>
              إلغاء
            </Button>
            <Button type="submit">حفظ</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
