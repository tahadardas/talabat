import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock } from "lucide-react";
import { Button, Field, Input } from "../components/ui";
import { useAuth } from "../lib/auth";

const schema = z.object({
  username: z.string().min(1),
  password: z.string().min(1)
});

type LoginValues = z.infer<typeof schema>;

export function LoginPage(): JSX.Element {
  const auth = useAuth();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { username: "admin", password: "admin123" }
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-panel p-6" dir="rtl">
      <section className="w-full max-w-md rounded-lg border border-line bg-white p-6 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-accent">
            <Lock size={22} />
          </div>
          <div>
            <h1 className="text-xl font-black text-ink">تسجيل الدخول</h1>
            <p className="text-sm text-slate-500">نظام إدارة طلبيات الخرسانة الجاهزة</p>
          </div>
        </div>
        <form
          className="space-y-4"
          onSubmit={form.handleSubmit(async (values) => {
            setError(null);
            try {
              await auth.login(values.username, values.password);
            } catch (loginError) {
              setError((loginError as Error).message);
            }
          })}
        >
          <Field label="اسم المستخدم">
            <Input {...form.register("username")} />
          </Field>
          <Field label="كلمة المرور">
            <Input type="password" {...form.register("password")} />
          </Field>
          {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <Button className="w-full" type="submit">
            دخول
          </Button>
        </form>
        <p className="mt-4 text-xs text-slate-500">الحساب الأولي: admin / admin123. يجب تغيير كلمة المرور بعد أول تشغيل.</p>
      </section>
    </main>
  );
}
