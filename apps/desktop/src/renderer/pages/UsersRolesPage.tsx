import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import type { PermissionCode } from "@ready-mix/domain";
import { CheckCircle2, KeyRound, Pencil, Plus, Save, ShieldCheck, Trash, UserCog } from "lucide-react";
import { DataTable } from "../components/DataTable";
import { Button, Field, Input, Modal, PageTitle, Select } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { AppPermission, AppRole, AppUser } from "../lib/types";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "../components/ToastProvider";

interface UserDraft {
  id: string | null;
  username: string;
  displayName: string;
  roleId: string;
  isActive: boolean;
  password: string;
}

const emptyUserDraft: UserDraft = { id: null, username: "", displayName: "", roleId: "", isActive: true, password: "" };

const permissionGroupLabels: Record<string, string> = {
  orders: "الطلبيات", tickets: "الإيصالات والطباعة", cement: "الإسمنت", reports: "التقارير والتصدير",
  search: "البحث", templates: "قوالب الطباعة", vehicles: "السيارات", maintenance: "الصيانة",
  fleet: "أصول وأسطول الشركة", users: "المستخدمون", roles: "الأدوار", settings: "الإعدادات",
  system_maintenance: "صيانة النظام", lan: "الشبكة المحلية", devices: "الأجهزة", network: "تشخيص الشبكة",
  server: "السيرفر والنسخ الاحتياطي", audit: "التدقيق وسجل المحذوفات"
};

export function UsersRolesPage(): JSX.Element {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [userDraft, setUserDraft] = useState<UserDraft | null>(null);
  const [roleModal, setRoleModal] = useState(false);
  const [roleDraft, setRoleDraft] = useState({ name: "", description: "" });
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [selectedCodes, setSelectedCodes] = useState<PermissionCode[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{ type: "user" | "role"; id: string; label: string } | null>(null);
  const [deleteReason, setDeleteReason] = useState("");

  const users = useQuery({ queryKey: ["users"], queryFn: () => invokeApi<AppUser[]>("users.list", auth.token ?? undefined) });
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => invokeApi<AppRole[]>("roles.list", auth.token ?? undefined) });
  const permissions = useQuery({
    queryKey: ["permissions"],
    queryFn: () => invokeApi<AppPermission[]>("permissions.list", auth.token ?? undefined),
    enabled: auth.isAdmin
  });
  const rolePermissions = useQuery({
    queryKey: ["role-permissions", selectedRoleId],
    queryFn: () => invokeApi<PermissionCode[]>("roles.permissions", auth.token ?? undefined, selectedRoleId),
    enabled: Boolean(selectedRoleId) && auth.isAdmin
  });

  useEffect(() => setSelectedCodes(rolePermissions.data ?? []), [rolePermissions.data]);

  const selectedRole = roles.data?.find((role) => role.id === selectedRoleId);
  const selectedRoleProtected = selectedRole?.name === "Admin";
  const interfacePermissions = useMemo(
    () => (permissions.data ?? []).filter((permission) => permission.code.startsWith("ui.")),
    [permissions.data]
  );
  const operationPermissionGroups = useMemo(() => {
    const groups = new Map<string, AppPermission[]>();
    for (const permission of permissions.data ?? []) {
      if (permission.code.startsWith("ui.")) continue;
      const group = permission.code.split(".")[0] ?? "other";
      groups.set(group, [...(groups.get(group) ?? []), permission]);
    }
    return [...groups.entries()];
  }, [permissions.data]);

  const saveUser = useMutation({
    mutationFn: () => {
      if (!userDraft) throw new Error("لا توجد بيانات للحفظ.");
      if (userDraft.id) {
        return invokeApi<AppUser>("users.update", auth.token ?? undefined, {
          id: userDraft.id,
          values: {
            username: userDraft.username,
            displayName: userDraft.displayName,
            roleId: userDraft.roleId,
            isActive: userDraft.isActive,
            newPassword: userDraft.password || undefined
          }
        });
      }
      return invokeApi<AppUser>("users.create", auth.token ?? undefined, {
        username: userDraft.username,
        displayName: userDraft.displayName,
        roleId: userDraft.roleId,
        password: userDraft.password
      });
    },
    onSuccess: async () => {
      setUserDraft(null);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      showToast("تم حفظ بيانات المستخدم", "success");
    },
    onError: (error) => showToast((error as Error).message, "error")
  });

  const createRole = useMutation({
    mutationFn: () => invokeApi<AppRole>("roles.create", auth.token ?? undefined, roleDraft),
    onSuccess: async (role) => {
      setRoleModal(false);
      setRoleDraft({ name: "", description: "" });
      await queryClient.invalidateQueries({ queryKey: ["roles"] });
      setSelectedRoleId(role.id);
      showToast("تم إنشاء الدور؛ حدّد واجهاته وصلاحياته الآن", "success");
    },
    onError: (error) => showToast((error as Error).message, "error")
  });

  const savePermissions = useMutation({
    mutationFn: () => invokeApi("roles.setPermissions", auth.token ?? undefined, { roleId: selectedRoleId, codes: selectedCodes }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["role-permissions", selectedRoleId] });
      showToast("تم الحفظ. تُطبّق على أجهزة الكلاينت خلال 30 ثانية أو فور عودة نافذة البرنامج.", "success");
    },
    onError: (error) => showToast((error as Error).message, "error")
  });

  const deleteUser = useMutation({
    mutationFn: (request: { id: string; reason: string }) => invokeApi<void>("users.delete", auth.token ?? undefined, request),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["users"] }); showToast("تم حذف المستخدم بأمان", "success"); },
    onError: (error) => showToast((error as Error).message, "error")
  });
  const deleteRole = useMutation({
    mutationFn: (request: { id: string; reason: string }) => invokeApi<void>("roles.delete", auth.token ?? undefined, request),
    onSuccess: async () => {
      setSelectedRoleId("");
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["roles"] }), queryClient.invalidateQueries({ queryKey: ["role-permissions"] })]);
      showToast("تم حذف الدور بأمان", "success");
    },
    onError: (error) => showToast((error as Error).message, "error")
  });

  const togglePermission = (code: PermissionCode, checked: boolean): void => {
    setSelectedCodes((current) => checked ? [...new Set([...current, code])] : current.filter((item) => item !== code));
  };

  const userColumns: Array<ColumnDef<AppUser>> = [
    { header: "اسم الدخول", accessorKey: "username" },
    { header: "الاسم المعروض", accessorKey: "displayName" },
    { header: "الدور", accessorKey: "roleName" },
    {
      header: "الحالة", accessorKey: "isActive",
      cell: ({ row }) => <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-black ${row.original.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{row.original.isActive ? "فعال" : "معطّل"}</span>
    },
    {
      id: "actions", header: "إدارة",
      cell: ({ row }) => auth.isAdmin ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => setUserDraft({ id: row.original.id, username: row.original.username, displayName: row.original.displayName, roleId: row.original.roleId, isActive: row.original.isActive, password: "" })}><Pencil size={14} /> تعديل</Button>
          {row.original.id !== auth.user?.id && <Button type="button" variant="danger" onClick={() => setDeleteTarget({ type: "user", id: row.original.id, label: row.original.displayName || row.original.username })}><Trash size={14} /> حذف</Button>}
        </div>
      ) : null
    }
  ];

  return (
    <section className="space-y-5">
      <PageTitle
        title="المستخدمون والواجهات والصلاحيات"
        actions={auth.isAdmin ? <div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" onClick={() => setRoleModal(true)}><ShieldCheck size={16} /> دور جديد</Button><Button type="button" onClick={() => setUserDraft({ ...emptyUserDraft })}><Plus size={16} /> مستخدم جديد</Button></div> : null}
      />

      <div className="rounded-2xl border border-blue-100 bg-gradient-to-l from-blue-50 to-white p-4 text-sm font-semibold text-blue-900">
        <div className="flex items-start gap-3"><UserCog className="mt-0.5 shrink-0 text-blue-700" size={22} /><div><strong className="block font-black">تحكم مستقل وواضح</strong>اختر الواجهات التي تظهر للمستخدم، ثم امنحه داخلها صلاحيات العرض أو الإنشاء أو التعديل أو الطباعة. إخفاء الواجهة لا يحل محل حماية العمليات على السيرفر.</div></div>
      </div>

      <DataTable data={users.data ?? []} columns={userColumns} loading={users.isPending} />

      {auth.isAdmin && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 flex-1"><Field label="الدور الذي تريد ضبطه"><Select value={selectedRoleId} onChange={(event) => setSelectedRoleId(event.target.value)}><option value="">اختر دورًا</option>{roles.data?.map((role) => <option key={role.id} value={role.id}>{role.name} — {role.description}</option>)}</Select></Field></div>
            {selectedRoleId && !selectedRoleProtected && <Button type="button" variant="danger" onClick={() => setDeleteTarget({ type: "role", id: selectedRoleId, label: selectedRole?.name ?? "" })}><Trash size={15} /> حذف الدور</Button>}
          </div>

          {!selectedRoleId ? <div className="py-12 text-center text-sm font-bold text-slate-500">اختر دورًا لعرض الواجهات والصلاحيات الخاصة به.</div> : (
            <div className="mt-5 space-y-6">
              {selectedRoleProtected && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-800">دور Admin محمي ويشاهد جميع الواجهات دائمًا لضمان إمكانية استعادة إدارة النظام.</div>}
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div><h2 className="text-base font-black text-slate-950">الواجهات التي يراها المستخدم</h2><p className="text-xs font-semibold text-slate-500">هذا القسم يتحكم مباشرة بعناصر القائمة والانتقال إلى الصفحات.</p></div>
                  {!selectedRoleProtected && <div className="flex gap-2"><Button type="button" variant="secondary" onClick={() => setSelectedCodes((current) => [...new Set([...current, ...interfacePermissions.map((item) => item.code)])])}>تحديد الكل</Button><Button type="button" variant="secondary" onClick={() => setSelectedCodes((current) => current.filter((code) => !code.startsWith("ui.")))}>إلغاء الكل</Button></div>}
                </div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {interfacePermissions.map((permission) => {
                    const checked = selectedRoleProtected || selectedCodes.includes(permission.code);
                    return <label key={permission.id} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${checked ? "border-blue-300 bg-blue-50" : "border-slate-200 bg-white hover:border-blue-200"}`}><input type="checkbox" className="h-4 w-4 accent-blue-700" disabled={selectedRoleProtected} checked={checked} onChange={(event) => togglePermission(permission.code, event.target.checked)} /><span className="min-w-0"><span className="block text-sm font-black text-slate-800">{permission.description.replace(/^إظهار /, "")}</span><span className="block truncate text-[10px] font-semibold text-slate-400">{permission.code}</span></span></label>;
                  })}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5">
                <h2 className="text-base font-black text-slate-950">الصلاحيات التشغيلية داخل الواجهات</h2><p className="mb-4 text-xs font-semibold text-slate-500">تحكم في العرض والإنشاء والتعديل والحذف والطباعة والتقارير.</p>
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {operationPermissionGroups.map(([group, items]) => <article key={group} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"><h3 className="mb-3 text-sm font-black text-slate-800">{permissionGroupLabels[group] ?? group}</h3><div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{items.map((permission) => { const checked = selectedRoleProtected || selectedCodes.includes(permission.code); return <label key={permission.id} className="flex cursor-pointer items-start gap-2 rounded-lg bg-white p-2.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-blue-700" disabled={selectedRoleProtected} checked={checked} onChange={(event) => togglePermission(permission.code, event.target.checked)} /><span>{permission.description}</span></label>; })}</div></article>)}
                </div>
              </div>
              {!selectedRoleProtected && <div className="sticky bottom-0 z-10 flex justify-end border-t border-slate-200 bg-white/95 py-4 backdrop-blur"><Button type="button" disabled={savePermissions.isPending} onClick={() => savePermissions.mutate()}><Save size={16} /> {savePermissions.isPending ? "جارٍ الحفظ…" : "حفظ الواجهات والصلاحيات"}</Button></div>}
            </div>
          )}
        </section>
      )}

      <Modal title={userDraft?.id ? "تعديل المستخدم" : "مستخدم جديد"} open={Boolean(userDraft)} onClose={() => setUserDraft(null)}>
        {userDraft && <form className="grid grid-cols-1 gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); saveUser.mutate(); }}>
          <Field label="اسم الدخول"><Input autoFocus value={userDraft.username} onChange={(event) => setUserDraft({ ...userDraft, username: event.target.value })} /></Field>
          <Field label="الاسم المعروض"><Input value={userDraft.displayName} onChange={(event) => setUserDraft({ ...userDraft, displayName: event.target.value })} /></Field>
          <Field label="الدور"><Select value={userDraft.roleId} onChange={(event) => setUserDraft({ ...userDraft, roleId: event.target.value })}><option value="">اختر دورًا</option>{roles.data?.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</Select></Field>
          <Field label={userDraft.id ? "كلمة مرور جديدة (اختياري)" : "كلمة المرور"}><div className="relative"><KeyRound className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><Input className="pr-9" type="password" value={userDraft.password} onChange={(event) => setUserDraft({ ...userDraft, password: event.target.value })} /></div></Field>
          {userDraft.id && userDraft.id !== auth.user?.id && <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-black"><input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={userDraft.isActive} onChange={(event) => setUserDraft({ ...userDraft, isActive: event.target.checked })} /><CheckCircle2 size={17} className={userDraft.isActive ? "text-emerald-600" : "text-slate-400"} />الحساب فعال ويمكنه تسجيل الدخول</label>}
          <div className="flex justify-end gap-2 md:col-span-2"><Button type="button" variant="secondary" onClick={() => setUserDraft(null)}>إلغاء</Button><Button type="submit" disabled={saveUser.isPending || !userDraft.roleId}>{saveUser.isPending ? "جارٍ الحفظ…" : "حفظ المستخدم"}</Button></div>
        </form>}
      </Modal>

      <Modal title="إنشاء دور جديد" open={roleModal} onClose={() => setRoleModal(false)}>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); createRole.mutate(); }}><Field label="اسم الدور"><Input autoFocus value={roleDraft.name} onChange={(event) => setRoleDraft({ ...roleDraft, name: event.target.value })} placeholder="مثال: مراقب الإنتاج" /></Field><Field label="الوصف"><Input value={roleDraft.description} onChange={(event) => setRoleDraft({ ...roleDraft, description: event.target.value })} placeholder="وصف مختصر لمسؤوليات الدور" /></Field><div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setRoleModal(false)}>إلغاء</Button><Button type="submit" disabled={createRole.isPending}>إنشاء الدور</Button></div></form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.type === "user" ? "تأكيد حذف المستخدم" : "تأكيد حذف الدور"}
        message={`هل أنت متأكد من حذف "${deleteTarget?.label ?? ""}" نهائيًا؟ سيمنع النظام الحذف إذا وُجدت سجلات مرتبطة.`}
        confirmLabel={deleteTarget?.type === "user" ? "حذف المستخدم" : "حذف الدور"}
        cancelLabel="إلغاء"
        dangerous
        reasonRequired
        reason={deleteReason}
        onReasonChange={setDeleteReason}
        loading={deleteUser.isPending || deleteRole.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          const request = { id: deleteTarget.id, reason: deleteReason };
          if (deleteTarget.type === "user") deleteUser.mutate(request);
          else deleteRole.mutate(request);
          setDeleteReason("");
          setDeleteTarget(null);
        }}
        onCancel={() => {
          setDeleteReason("");
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}
