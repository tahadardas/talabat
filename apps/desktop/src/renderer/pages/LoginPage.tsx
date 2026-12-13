import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { KeyRound, LockKeyhole, Network, ShieldCheck, UserRound, Wifi } from "lucide-react";
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import { Button, Field, Input } from "../components/ui";
import { useAuth } from "../lib/auth";
import { invokeApi } from "../lib/api";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1)
});

type LoginValues = z.infer<typeof loginSchema>;

const recoverySchema = z.object({
  username: z.string().min(1),
  recoveryKey: z.string().min(1),
  newPassword: z.string().min(8)
});

type RecoveryValues = z.infer<typeof recoverySchema>;

const setupSchema = z
  .object({
    username: z.string().min(3, "اسم المستخدم قصير جداً (الحد الأدنى 3 رموز)."),
    displayName: z.string().optional(),
    password: z.string().min(8, "كلمة المرور قصيرة جداً (الحد الأدنى 8 رموز)."),
    confirmPassword: z.string().min(1, "أدخل تأكيد كلمة المرور.")
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "كلمتا المرور غير متطابقتين.",
    path: ["confirmPassword"]
  });

type SetupValues = z.infer<typeof setupSchema>;

export function LoginPage({ onChangeConnection }: { onChangeConnection(): void }): JSX.Element {
  const auth = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [setupMode, setSetupMode] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupLoading, setSetupLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    invokeApi<{ needsSetup: boolean }>("auth.setupStatus")
      .then((status) => {
        if (!cancelled) setSetupMode(status.needsSetup);
      })
      .catch(() => {
        if (!cancelled) setSetupMode(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" }
  });

  const recoveryForm = useForm<RecoveryValues>({
    resolver: zodResolver(recoverySchema),
    defaultValues: { username: "", recoveryKey: "", newPassword: "" }
  });

  const setupForm = useForm<SetupValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: { username: "", displayName: "", password: "", confirmPassword: "" }
  });

  const handleLogin = loginForm.handleSubmit(async (values) => {
    setError(null);
    try {
      await auth.login(values.username, values.password);
    } catch (loginError) {
      setError((loginError as Error).message);
    }
  });

  const handleSetup = setupForm.handleSubmit(async (values) => {
    setSetupError(null);
    setSetupLoading(true);
    try {
      await auth.createAdmin(values.username.trim().toLowerCase(), (values.displayName || "").trim(), values.password);
    } catch (setupError) {
      setSetupError((setupError as Error).message);
    } finally {
      setSetupLoading(false);
    }
  });

  const handleRecovery = recoveryForm.handleSubmit(async (values) => {
    setRecoveryError(null);
    setRecoverySuccess(null);
    setRecoveryLoading(true);
    try {
      const result = await invokeApi<{ ok: true; username: string }>("auth.recoverPassword", undefined, {
        username: values.username,
        recoveryKey: values.recoveryKey,
        newPassword: values.newPassword
      });
      setRecoverySuccess(`تم استرجاع كلمة المرور للحساب: ${result.username}. يمكنك تسجيل الدخول الآن.`);
      setShowRecovery(false);
    } catch (recoveryError) {
      setRecoveryError((recoveryError as Error).message);
    } finally {
      setRecoveryLoading(false);
    }
  });

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-100 p-5" dir="rtl">
      <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-300/25 blur-3xl" aria-hidden="true" />
      <div className="absolute -bottom-40 -left-32 h-96 w-96 rounded-full bg-amber-300/20 blur-3xl" aria-hidden="true" />
      <section className="relative grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/80 bg-white shadow-[0_30px_100px_-45px_rgba(15,23,42,0.65)] md:grid-cols-[0.9fr_1.1fr]">
        <aside className="relative hidden overflow-hidden bg-gradient-to-br from-blue-800 via-blue-700 to-sky-600 p-9 text-white md:flex md:flex-col md:justify-between">
          <div className="absolute -left-12 -top-12 h-40 w-40 rounded-full border-[28px] border-white/5" aria-hidden="true" />
          <div className="relative">
            <div className="mb-8 flex h-20 w-20 items-center justify-center rounded-3xl bg-white shadow-xl shadow-blue-950/20">
              <img src={defaultBrandLogoUrl} alt="" className="h-16 w-16 object-contain" />
            </div>
            <h2 className="text-2xl font-black leading-tight">إدارة التشغيل بثقة ووضوح</h2>
            <p className="mt-3 text-sm font-semibold leading-7 text-blue-100">من الطلبية إلى الإيصال والطباعة والتقارير، في مساحة عمل واحدة سريعة وآمنة.</p>
          </div>
          <div className="relative space-y-3 text-xs font-bold text-blue-50">
            <div className="flex items-center gap-2"><ShieldCheck size={17} /> صلاحيات وتدقيق للعمليات الحساسة</div>
            <div className="flex items-center gap-2"><Wifi size={17} /> تشغيل محلي أو عبر الشبكة الداخلية</div>
          </div>
        </aside>

        <div className="p-7 sm:p-9">
          <div className="mb-7 flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 ring-1 ring-blue-100 md:hidden">
              <img src={defaultBrandLogoUrl} alt="شعار Talabat Ready Mix" className="h-11 w-11 object-contain" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold tracking-wider text-blue-700">TALABAT READY MIX</div>
              <h1 className="text-2xl font-black tracking-tight text-slate-950">
                {setupMode ? "الإعداد الأولي" : showRecovery ? "استرجاع الحساب" : "مرحبًا بعودتك"}
              </h1>
              <p className="mt-1 text-sm font-semibold text-slate-500">
                {setupMode
                  ? "أنشئ حساب المدير الأول للدخول إلى البرنامج"
                  : showRecovery
                    ? "عيّن كلمة مرور جديدة بطريقة آمنة"
                    : "سجّل الدخول للمتابعة إلى مساحة العمل"}
              </p>
            </div>
          </div>

          {recoverySuccess && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800" role="status">{recoverySuccess}</div>}

        {setupMode ? (
          <form
            className="space-y-4"
            onSubmit={handleSetup}
          >
            <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2.5 text-sm font-black text-blue-800">
              <ShieldCheck size={18} />
              قاعدة بيانات جديدة — لا يوجد مستخدمون بعد
            </div>
            <p className="text-xs font-semibold text-slate-500">
              اختر اسم مستخدم وكلمة مرور لحساب المدير. لا يمكن إنشاء هذا الحساب إلا مرة واحدة، ولن يعمل البرنامج بدون حساب.
            </p>
            <Field label="اسم المستخدم">
              <div className="relative">
                <UserRound size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input {...setupForm.register("username")} autoFocus autoComplete="off" dir="ltr" className="pr-10 text-left" />
              </div>
            </Field>
            <Field label="الاسم الظاهر (اختياري)">
              <Input {...setupForm.register("displayName")} autoComplete="off" />
            </Field>
            <Field label="كلمة المرور">
              <div className="relative">
                <LockKeyhole size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input type="password" {...setupForm.register("password")} autoComplete="new-password" className="pr-10" />
              </div>
            </Field>
            <Field label="تأكيد كلمة المرور">
              <div className="relative">
                <LockKeyhole size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input type="password" {...setupForm.register("confirmPassword")} autoComplete="new-password" className="pr-10" />
              </div>
            </Field>
            {setupForm.formState.errors.username && <div className="text-xs font-semibold text-red-700">{setupForm.formState.errors.username.message}</div>}
            {setupForm.formState.errors.password && <div className="text-xs font-semibold text-red-700">{setupForm.formState.errors.password.message}</div>}
            {setupForm.formState.errors.confirmPassword && <div className="text-xs font-semibold text-red-700">{setupForm.formState.errors.confirmPassword.message}</div>}
            {setupError && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700" role="alert">{setupError}</div>}
            <Button className="w-full" type="submit" loading={setupLoading}>
              إنشاء حساب المدير
            </Button>
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-black text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              onClick={onChangeConnection}
            >
              <Network size={17} />
              تغيير وضع الاتصال (سيرفر / كلاينت / محلي)
            </button>
          </form>
        ) : !showRecovery ? (
          <form
            className="space-y-4"
            onSubmit={handleLogin}
          >
            <Field label="اسم المستخدم">
              <div className="relative">
                <UserRound size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input {...loginForm.register("username")} autoFocus autoComplete="username" className="pr-10" />
              </div>
            </Field>
            <Field label="كلمة المرور">
              <div className="relative">
                <LockKeyhole size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input type="password" {...loginForm.register("password")} autoComplete="current-password" className="pr-10" />
              </div>
            </Field>
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700" role="alert">{error}</div>}
            <Button className="w-full" type="submit" loading={loginForm.formState.isSubmitting}>
              دخول
            </Button>
            <button
              type="button"
              className="min-h-10 w-full rounded-lg text-xs font-bold text-blue-700 transition hover:bg-blue-50 hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              onClick={() => {
                setShowRecovery(true);
                setError(null);
              }}
            >
              نسيت كلمة المرور؟ استرجاعها
            </button>
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-black text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              onClick={onChangeConnection}
            >
              <Network size={17} />
              تغيير وضع الاتصال (سيرفر / كلاينت / محلي)
            </button>
          </form>
        ) : (
          <form
            className="space-y-4"
            onSubmit={handleRecovery}
          >
            <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2.5 text-sm font-black text-blue-800">
              <KeyRound size={18} />
              استرجاع كلمة المرور
            </div>
            <p className="text-xs font-semibold text-slate-500">
              أدخل اسم المستخدم ومفتاح الاسترجاع لتعيين كلمة مرور جديدة.
            </p>
            <Field label="اسم المستخدم">
              <Input {...recoveryForm.register("username")} autoFocus autoComplete="username" />
            </Field>
            <Field label="مفتاح الاسترجاع">
              <Input {...recoveryForm.register("recoveryKey")} dir="ltr" className="font-mono text-left" />
            </Field>
            <Field label="كلمة المرور الجديدة">
              <Input type="password" {...recoveryForm.register("newPassword")} autoComplete="new-password" />
            </Field>
            {recoveryError && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700" role="alert">{recoveryError}</div>}
            <div className="flex gap-2">
              <Button className="flex-1" type="submit" disabled={recoveryLoading}>
                {recoveryLoading ? "جاري الاسترجاع..." : "استرجاع كلمة المرور"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowRecovery(false);
                  setRecoveryError(null);
                  setRecoverySuccess(null);
                }}
              >
                إلغاء
              </Button>
            </div>
          </form>
        )}

          <p className="mt-6 border-t border-slate-100 pt-4 text-center text-[11px] font-bold text-slate-400">Talabat Ready Mix — إدارة موثوقة للتشغيل والتوريد</p>
        </div>
      </section>
    </main>
  );
}
