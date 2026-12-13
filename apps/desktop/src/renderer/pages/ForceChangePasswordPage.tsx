import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock, ShieldAlert, Loader2 } from "lucide-react";
import { Button, Field, Input } from "../components/ui";
import { useAuth } from "../lib/auth";
import { invokeApi } from "../lib/api";
import type { UserSession } from "../lib/types";

const schema = z.object({
  currentPassword: z.string().min(1, "كلمة المرور الحالية مطلوبة"),
  newPassword: z.string()
    .min(8, "كلمة المرور الجديدة يجب أن تكون 8 رموز على الأقل")
    .regex(/[A-Za-z]/, "يجب أن تحتوي كلمة المرور على أحرف")
    .regex(/[0-9]/, "يجب أن تحتوي كلمة المرور على أرقام"),
  confirmPassword: z.string().min(1, "تأكيد كلمة المرور مطلوب")
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "تأكيد كلمة المرور غير مطابق لكلمة المرور الجديدة",
  path: ["confirmPassword"]
});

type FormValues = z.infer<typeof schema>;

export function ForceChangePasswordPage(): JSX.Element {
  const auth = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: ""
    }
  });

  const onSubmit = async (values: FormValues) => {
    if (!auth.token) return;
    setError(null);
    setLoading(true);
    try {
      const updatedUser = await invokeApi<UserSession, { currentPassword?: string; newPassword: string }>(
        "auth.changePassword",
        auth.token,
        {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword
        }
      );
      // Update the user session context
      auth.updateUser(updatedUser);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6" dir="rtl">
      <section className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <ShieldAlert size={24} />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900">تغيير كلمة المرور الإلزامية</h1>
            <p className="text-sm text-slate-500">حماية حسابك: يجب تغيير كلمة المرور الافتراضية</p>
          </div>
        </div>

        <div className="mb-6 rounded-lg bg-amber-50/70 border border-amber-200/50 p-4 text-xs leading-relaxed text-amber-800">
          أنت تستخدم كلمة المرور الافتراضية للنظام. للحفاظ على أمن البيانات وسرية عمليات التشغيل، يرجى تعيين كلمة مرور قوية جديدة قبل الاستمرار.
        </div>

        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          <div>
            <Field label="كلمة المرور الحالية">
              <Input
                type="password"
                className={errors.currentPassword ? "border-red-500 focus:ring-red-500 focus:border-red-500" : ""}
                {...register("currentPassword")}
              />
            </Field>
            {errors.currentPassword && (
              <span className="mt-1 block text-xs font-bold text-red-600">{errors.currentPassword.message}</span>
            )}
          </div>

          <div>
            <Field label="كلمة المرور الجديدة">
              <Input
                type="password"
                className={errors.newPassword ? "border-red-500 focus:ring-red-500 focus:border-red-500" : ""}
                {...register("newPassword")}
              />
            </Field>
            {errors.newPassword && (
              <span className="mt-1 block text-xs font-bold text-red-600">{errors.newPassword.message}</span>
            )}
          </div>

          <div>
            <Field label="تأكيد كلمة المرور الجديدة">
              <Input
                type="password"
                className={errors.confirmPassword ? "border-red-500 focus:ring-red-500 focus:border-red-500" : ""}
                {...register("confirmPassword")}
              />
            </Field>
            {errors.confirmPassword && (
              <span className="mt-1 block text-xs font-bold text-red-600">{errors.confirmPassword.message}</span>
            )}
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700 font-semibold">
              {error}
            </div>
          )}

          <Button className="w-full flex items-center justify-center gap-2" type="submit" disabled={loading}>
            {loading && <Loader2 size={16} className="animate-spin" />}
            حفظ وتحديث كلمة المرور
          </Button>

          <button
            type="button"
            onClick={() => auth.logout()}
            className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-700 transition"
          >
            تسجيل الخروج والعودة
          </button>
        </form>
      </section>
    </main>
  );
}
