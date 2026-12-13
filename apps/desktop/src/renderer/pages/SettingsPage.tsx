import { useEffect, useState, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, Download, Upload, AlertTriangle, Database, ShieldCheck, X, Lock, Key } from "lucide-react";
import { Button, Field, Input, PageTitle, Select, Modal } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { CompanySettings } from "../lib/types";

export function SettingsPage(): JSX.Element {
  const auth = useAuth();
  const canBackup = auth.isAdmin || auth.has("server.backup") || auth.has("settings.edit");
  const canRestore = auth.isAdmin || auth.has("server.restore");
  const client = useQueryClient();
  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: () => invokeApi<CompanySettings | undefined>("settings.get", auth.token ?? undefined)
  });
  const [values, setValues] = useState<CompanySettings | null>(null);

  const [backupLoading, setBackupLoading] = useState(false);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Backup Password Modal state
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [backupPassword, setBackupPassword] = useState("");
  const [backupConfirmPassword, setBackupConfirmPassword] = useState("");
  const [backupError, setBackupError] = useState("");

  // Restore Password Modal state
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreFilePath, setRestoreFilePath] = useState("");
  const [restorePassword, setRestorePassword] = useState("");
  const [restoreError, setRestoreError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setFeedback({
          type: "error",
          message: "حجم الشعار كبير جداً. يرجى اختيار صورة بحجم أقل من 2 ميجابايت."
        });
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const base64 = e.target?.result as string;
        if (base64) {
          setValues((prev) => prev ? { ...prev, logoPath: base64 } : null);
          setFeedback({
            type: "success",
            message: "تم تحميل ومعالجة الشعار بنجاح."
          });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  useEffect(() => {
    if (settings.data) {
      setValues(settings.data);
    }
  }, [settings.data]);

  const mutation = useMutation({
    mutationFn: () => invokeApi("settings.update", auth.token ?? undefined, { id: values?.id, values }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["settings"] });
      await client.invalidateQueries({ queryKey: ["bootstrap"] });
      setFeedback({ type: "success", message: "تم حفظ إعدادات النظام بنجاح." });
    },
    onError: (err) => {
      setFeedback({ type: "error", message: `فشل حفظ الإعدادات: ${(err as Error).message}` });
    }
  });

  const triggerBackupFlow = () => {
    setBackupPassword("");
    setBackupConfirmPassword("");
    setBackupError("");
    setBackupModalOpen(true);
  };

  const handleBackupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backupPassword) {
      setBackupError("يرجى إدخال كلمة مرور لحماية ملف النسخة الاحتياطية.");
      return;
    }
    if (backupPassword.length < 4) {
      setBackupError("يجب أن تتكون كلمة المرور من 4 أحرف أو أرقام على الأقل.");
      return;
    }
    if (backupPassword !== backupConfirmPassword) {
      setBackupError("كلمتا المرور غير متطابقتين.");
      return;
    }

    setBackupModalOpen(false);
    setBackupLoading(true);
    setFeedback(null);
    try {
      const res = await invokeApi<{ success: boolean; filePath?: string; message?: string }>(
        "settings.backup",
        auth.token ?? undefined,
        { password: backupPassword }
      );
      if (res.success && res.filePath) {
        setFeedback({
          type: "success",
          message: `تم إنشاء النسخة الاحتياطية المضغوطة والمحمية بنجاح وحفظها في: ${res.filePath}`
        });
      } else if (res.message) {
        setFeedback({
          type: "error",
          message: res.message
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message: `حدث خطأ أثناء إنشاء النسخة الاحتياطية: ${(err as Error).message}`
      });
    } finally {
      setBackupLoading(false);
    }
  };

  const handleRestore = async () => {
    setRestoreLoading(true);
    setFeedback(null);
    try {
      const res = await invokeApi<{ success: boolean; requiresPassword?: boolean; filePath?: string; message?: string }>(
        "settings.restore_select",
        auth.token ?? undefined
      );

      if (!res.success) {
        if (res.message) {
          setFeedback({ type: "error", message: res.message });
        }
        setRestoreLoading(false);
        return;
      }

      if (res.filePath) {
        if (res.requiresPassword) {
          setRestoreFilePath(res.filePath);
          setRestorePassword("");
          setRestoreError("");
          setRestoreModalOpen(true);
          setRestoreLoading(false);
        } else {
          await confirmRestore(res.filePath);
        }
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message: `حدث خطأ أثناء فحص ملف النسخة الاحتياطية: ${(err as Error).message}`
      });
      setRestoreLoading(false);
    }
  };

  const confirmRestore = async (filePath: string, password?: string) => {
    setRestoreLoading(true);
    try {
      const res = await invokeApi<{ success: boolean; message?: string }>(
        "settings.restore_confirm",
        auth.token ?? undefined,
        { filePath, password }
      );
      if (res.success) {
        setFeedback({
          type: "success",
          message: "تمت استعادة البيانات بنجاح! يتم الآن إعادة تشغيل التطبيق تلقائياً..."
        });
      } else if (res.message) {
        setFeedback({
          type: "error",
          message: res.message
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message: `حدث خطأ أثناء استعادة النسخة الاحتياطية: ${(err as Error).message}`
      });
    } finally {
      setRestoreLoading(false);
    }
  };

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restorePassword) {
      setRestoreError("يرجى إدخال كلمة المرور للاستعادة.");
      return;
    }
    setRestoreModalOpen(false);
    await confirmRestore(restoreFilePath, restorePassword);
  };

  if (!values) {
    return <PageTitle title="الإعدادات" />;
  }

  return (
    <section className="space-y-6 pb-12">
      <PageTitle
        title="الإعدادات العامة"
        actions={
          <Button type="button" onClick={() => mutation.mutate()} loading={mutation.isPending}>
            <Save size={16} />
            حفظ الإعدادات
          </Button>
        }
      />

      {/* Notifications/Feedback Banner */}
      {feedback && (
        <div 
          className={`flex items-center gap-3 p-4 rounded-xl border text-sm font-bold shadow-sm animate-fade-in ${
            feedback.type === "success" 
              ? "bg-emerald-50 border-emerald-100 text-emerald-800" 
              : "bg-red-50 border-red-100 text-red-800"
          }`}
        >
          {feedback.type === "success" ? <ShieldCheck size={20} className="text-emerald-600 flex-shrink-0" /> : <AlertTriangle size={20} className="text-red-600 flex-shrink-0" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Settings Form Card */}
      <div className="rounded-xl border border-line bg-white p-6 shadow-sm">
        <h3 className="text-sm font-black text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-2">
          <span>إعدادات المؤسسة والطباعة</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Field label="اسم الشركة بالعربية">
            <Input value={values.companyNameAr} onChange={(event) => setValues({ ...values, companyNameAr: event.target.value })} />
          </Field>
          <Field label="اسم الشركة بالإنجليزية">
            <Input value={values.companyNameEn} onChange={(event) => setValues({ ...values, companyNameEn: event.target.value })} />
          </Field>
          <div className="block">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-slate-600">الشعار</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 transition flex items-center gap-1"
              >
                <Upload size={12} />
                رفع شعار جديد
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleLogoUpload}
            />
            <div className="relative flex items-center gap-2">
              <Input 
                value={values.logoPath} 
                placeholder="رابط الشعار أو كود الصورة"
                onChange={(event) => setValues({ ...values, logoPath: event.target.value })} 
              />
              {values.logoPath && (
                <button
                  type="button"
                  onClick={() => setValues((prev) => prev ? { ...prev, logoPath: "" } : null)}
                  className="h-9 px-2 rounded-md border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition flex items-center justify-center shrink-0"
                  title="حذف الشعار"
                >
                  <X size={16} />
                </button>
              )}
            </div>
            
            {/* Logo preview */}
            {values.logoPath && (
              <div className="mt-2 flex items-center gap-3 p-2 rounded-lg border border-slate-100 bg-slate-50/50 animate-fade-in">
                <img 
                  src={values.logoPath} 
                  alt="شعار الشركة المعاين" 
                  className="h-10 w-10 object-contain rounded border border-slate-200 bg-white"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <span className="text-[10px] font-bold text-slate-500 truncate max-w-[200px]">
                  {values.logoPath.startsWith("data:") ? "صورة مدمجة (Base64)" : values.logoPath}
                </span>
              </div>
            )}
          </div>
          <Field label="الهاتف">
            <Input value={values.phone} onChange={(event) => setValues({ ...values, phone: event.target.value })} />
          </Field>
          <Field label="الموبايل">
            <Input value={values.mobile} onChange={(event) => setValues({ ...values, mobile: event.target.value })} />
          </Field>
          <Field label="العنوان">
            <Input value={values.address} onChange={(event) => setValues({ ...values, address: event.target.value })} />
          </Field>
          <Field label="حجم الورق الافتراضي">
            <Select value={values.defaultPaperSize} onChange={(event) => setValues({ ...values, defaultPaperSize: event.target.value })}>
              <option value="A4">A4</option>
              <option value="A5">A5</option>
              <option value="A6">A6</option>
              <option value="THERMAL_80">حراري 80mm</option>
              <option value="THERMAL_58">حراري 58mm</option>
              <option value="CUSTOM">مخصص</option>
            </Select>
          </Field>
          <Field label="الاتجاه الافتراضي">
            <Select value={values.defaultOrientation} onChange={(event) => setValues({ ...values, defaultOrientation: event.target.value })}>
              <option value="PORTRAIT">عمودي</option>
              <option value="LANDSCAPE">أفقي</option>
            </Select>
          </Field>
          <Field label="الهامش mm">
            <Input
              type="number"
              value={values.defaultMarginMm}
              onChange={(event) => setValues({ ...values, defaultMarginMm: Number(event.target.value) })}
            />
          </Field>
          <Field label="تنبيه الزيت كم">
            <Input
              type="number"
              value={values.oilChangeWarningKm}
              onChange={(event) => setValues({ ...values, oilChangeWarningKm: Number(event.target.value) })}
            />
          </Field>
          <Field label="استحقاق الزيت كم">
            <Input
              type="number"
              value={values.oilChangeDueKm}
              onChange={(event) => setValues({ ...values, oilChangeDueKm: Number(event.target.value) })}
            />
          </Field>
        </div>
      </div>

      {/* Backup and Restore System Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Backup Card */}
        <div className="rounded-xl border border-line bg-white p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-black text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-100 pb-2">
              <Database size={18} className="text-blue-500" />
              <span>نسخ احتياطي لقاعدة البيانات</span>
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-4">
              قم بإنشاء نسخة احتياطية آمنة ومضغوطة من كافة بيانات المنظومة وحمايتها بكلمة مرور مشفرة، وحفظها كملف مؤرخ على جهازك للرجوع إليه عند الحاجة.
            </p>
          </div>
          <div className="pt-2">
            <Button 
              type="button" 
              variant="secondary" 
              onClick={triggerBackupFlow} 
              disabled={!canBackup}
              title={canBackup ? undefined : "لا تملك صلاحية النسخ الاحتياطي"}
              loading={backupLoading}
              className="w-full flex items-center justify-center gap-2 border-blue-200 text-blue-600 hover:bg-blue-50/50"
            >
              <Download size={16} />
              إنشاء نسخة احتياطية
            </Button>
          </div>
        </div>

        {/* Restore Card */}
        <div className="rounded-xl border border-line bg-white p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-black text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-100 pb-2">
              <AlertTriangle size={18} className="text-red-500 animate-pulse" />
              <span className="text-red-600">استعادة قاعدة البيانات</span>
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-4 text-justify">
              قم باسترجاع قاعدة البيانات بالكامل من ملف نسخة احتياطية سابقة. 
              <strong className="text-red-500"> تنبيه هام جداً:</strong> هذه العملية ستقوم بحذف واستبدال كافة البيانات الحالية بالكامل، ولا يمكن التراجع عنها. سيقوم التطبيق بإعادة التشغيل تلقائياً فور اكتمال الاستعادة بنجاح.
            </p>
          </div>
          <div className="pt-2">
            <Button 
              type="button" 
              variant="danger" 
              onClick={handleRestore} 
              disabled={!canRestore}
              title={canRestore ? undefined : "لا تملك صلاحية استعادة النسخ"}
              loading={restoreLoading}
              className="w-full flex items-center justify-center gap-2"
            >
              <Upload size={16} />
              استعادة نسخة احتياطية
            </Button>
          </div>
        </div>

      </div>

      {/* Backup Password Modal */}
      <Modal
        title="حماية النسخة الاحتياطية بكلمة مرور"
        open={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
      >
        <form onSubmit={handleBackupSubmit} className="p-6 space-y-4">
          <div className="flex items-center gap-3 bg-blue-50 border border-blue-100 p-4 rounded-xl text-blue-800 text-xs">
            <Lock className="text-blue-500 flex-shrink-0" size={20} />
            <p className="leading-relaxed">
              لحماية بيانات التشغيل والإنتاج الحساسة، يرجى تعيين كلمة مرور قوية لتشغيل وضغط ملف النسخة الاحتياطية. لن تتمكن من استعادة البيانات مستقبلاً بدون كلمة المرور هذه.
            </p>
          </div>

          {backupError && (
            <div className="bg-red-50 border border-red-100 text-red-700 text-xs p-3 rounded-lg font-bold">
              {backupError}
            </div>
          )}

          <Field label="كلمة المرور">
            <div className="relative">
              <Input
                type="password"
                placeholder="أدخل كلمة مرور قوية..."
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                className="pl-10 text-left"
                dir="ltr"
              />
              <Key className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            </div>
          </Field>

          <Field label="تأكيد كلمة المرور">
            <div className="relative">
              <Input
                type="password"
                placeholder="أعد إدخال كلمة المرور للتأكيد..."
                value={backupConfirmPassword}
                onChange={(e) => setBackupConfirmPassword(e.target.value)}
                className="pl-10 text-left"
                dir="ltr"
              />
              <Key className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            </div>
          </Field>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 mt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setBackupModalOpen(false)}
            >
              إلغاء
            </Button>
            <Button type="submit" variant="primary">
              تشفير وإنشاء النسخة الاحتياطية
            </Button>
          </div>
        </form>
      </Modal>

      {/* Restore Password Modal */}
      <Modal
        title="أدخل كلمة مرور استعادة البيانات"
        open={restoreModalOpen}
        onClose={() => setRestoreModalOpen(false)}
      >
        <form onSubmit={handleRestoreSubmit} className="p-6 space-y-4">
          <div className="flex items-center gap-3 bg-amber-50 border border-amber-100 p-4 rounded-xl text-amber-900 text-xs">
            <Lock className="text-amber-500 flex-shrink-0" size={20} />
            <p className="leading-relaxed">
              ملف النسخة الاحتياطية المحدد **محمي ومفرز بكلمة مرور**. يرجى إدخال كلمة المرور الصحيحة لفك التشفير والمتابعة لعملية الاستعادة الحساسة.
            </p>
          </div>

          {restoreError && (
            <div className="bg-red-50 border border-red-100 text-red-700 text-xs p-3 rounded-lg font-bold">
              {restoreError}
            </div>
          )}

          <Field label="كلمة مرور فك التشفير">
            <div className="relative">
              <Input
                type="password"
                placeholder="أدخل كلمة المرور الصحيحة للاستعادة..."
                value={restorePassword}
                onChange={(e) => setRestorePassword(e.target.value)}
                className="pl-10 text-left"
                dir="ltr"
                autoFocus
              />
              <Key className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            </div>
          </Field>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 mt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRestoreModalOpen(false)}
            >
              إلغاء
            </Button>
            <Button type="submit" variant="danger">
              تأكيد فك التشفير والاستعادة
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
