import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Save, GripVertical, Eye, EyeOff, RotateCcw } from "lucide-react";
import { renderTemplate } from "@ready-mix/domain";
import { applyPageSetup } from "@ready-mix/shared";
import { DataTable } from "../components/DataTable";
import { Button, Field, Input, Modal, PageTitle, Select, Textarea } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { PrintTemplate, PrintTemplateVersion } from "../lib/types";

// Standard default layout blocks
const DEFAULT_BLOCKS: Record<string, string> = {
  header: `  <!-- Three Column Header Grid -->
  <div class="receipt-header-grid">
    <!-- Right Column (Arabic Info) -->
    <div class="header-col header-right">
      <div class="company-ar-title">{{company_name_ar}}</div>
      <div class="company-ar-sub">بتون مجبول - مواد بناء</div>
      <div class="company-ar-desc">{{company_address}}</div>
      <div class="company-ar-phone">هاتف: {{company_phone}}</div>
    </div>
    
    <!-- Middle Column (Logo & Titles) -->
    <div class="header-col header-middle">
      <div class="logo-wrapper">
        <img class="logo-image" src="{{company_logo}}" alt="الشعار" onerror="this.style.display='none'" />
      </div>
      <h1 class="delivery-title-ar">إيصال إستلام خرسانة جاهزة</h1>
      <h2 class="delivery-title-en">ready mix delivery note</h2>
    </div>

    <!-- Left Column (English Info) -->
    <div class="header-col header-left">
      <div class="company-en-title">{{company_name_en}}</div>
      <div class="company-en-sub">Ready Concrete - Building Materials</div>
      <div class="company-en-desc">{{company_address}}</div>
      <div class="company-en-phone">Phone: {{company_phone}}</div>
    </div>
  </div>`,

  details: `  <!-- Details Columns Above Table -->
  <div class="details-section">
    <!-- Right details column -->
    <div class="details-col details-right">
      <div class="detail-row">
        <span class="detail-label">التاريخ :</span>
        <span class="detail-value">{{ticket_date}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">اسم الزبون :</span>
        <span class="detail-value">{{customer_name}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">المشروع :</span>
        <span class="detail-value">{{project_name}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">الموقع :</span>
        <span class="detail-value">{{address}}</span>
      </div>
    </div>

    <!-- Left details column -->
    <div class="details-col details-left">
      <div class="detail-row">
        <span class="detail-label">رقم الإيصال :</span>
        <span class="detail-value">({{ticket_no}})</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">عنصر الصب :</span>
        <span class="detail-value">{{cast_element}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">نوع الصب :</span>
        <span class="detail-value">{{pump_type}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">المقاومة المطلوبة :</span>
        <span class="detail-value">{{concrete_grade}}</span>
      </div>
    </div>
  </div>`,

  table: `  <!-- Main Data Table -->
  <table class="receipt-data-table">
    <thead>
      <tr>
        <th style="width: 18%;">اسم السائق</th>
        <th style="width: 10%;">رقم السيارة</th>
        <th style="width: 12%;">اسم الخلطة</th>
        <th style="width: 10%;">عيار الخلطة</th>
        <th style="width: 12%;">الكمية المطلوبة</th>
        <th style="width: 12%;">الكمية المحملة / م³</th>
        <th style="width: 14%;">الكمية التراكمية / م³</th>
        <th style="width: 12%;">زمن المغادرة</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>{{driver_name}}</td>
        <td>{{vehicle_no}}</td>
        <td>{{concrete_grade}}</td>
        <td>{{concrete_grade}}</td>
        <td>{{requested_quantity}}</td>
        <td>{{delivered_quantity}}</td>
        <td>{{cumulative_quantity}}</td>
        <td>{{departure_time}}</td>
      </tr>
    </tbody>
  </table>`,

  notice: `  <!-- Warning Notice -->
  <div class="notice-container">
    <div class="notice-title">تنبيه</div>
    <p class="notice-body">
      لا يحق للسائق أو الزبون إضافة أي كمية ماء أو مواد أخرى، لأن أي كمية ماء أو مواد أخرى قد تضاف إلى البيتون المسلم إلى الورشة يعفي الشركة من أي مسؤولية حيال نوعية البيتون المسلم وصلابته.
    </p>
  </div>`,

  signatures: `  <!-- Signatures Footer -->
  <div class="signatures-section">
    <div class="signature-col text-right">
      <span class="signature-label">مدير الإنتاج</span>
    </div>
    <div class="signature-col text-left">
      <span class="signature-label">المستلم</span>
    </div>
  </div>`,

  footer: `  <!-- Small Metadata Footer -->
  <div class="print-meta-footer">
    طبع بواسطة: {{printed_by}} | عدد مرات الطباعة: {{print_count}} | {{reprint_label}}
  </div>`
};

const blockNames: Record<string, string> = {
  header: "الترويسة العلوية (شعار وبيانات الشركة)",
  details: "شبكة تفاصيل الإيصال (الزبون والمشروع والتاريخ)",
  table: "جدول البيانات الرئيسي (السائق والسيارات والكميات)",
  notice: "صندوق التنبيه والتحذير القانوني للمياه",
  signatures: "حقول التواقيع السفلى (المستلم ومدير الإنتاج)",
  footer: "تذييل النظام (إحصائيات ونسخ الطباعة)"
};

const sampleVariables = {
  company_name_ar: "شركة الغضب للبيتون المجبول ومواد البناء",
  company_name_en: "Al Ghadab Ready-Mix Concrete",
  company_logo: "الشعار",
  company_phone: "0952544454 - 0987080333",
  company_address: "ريف دمشق - عدرا الصناعية",
  order_no: 1,
  ticket_no: 1,
  ticket_date: "2026-05-16",
  departure_time: "8:30 ص",
  customer_name: "زبون تجريبي",
  customer_phone: "0991234567",
  customer_address: "ريف دمشق - عدرا الصناعية",
  phone: "0991234567",
  project_name: "مشروع تجريبي",
  area: "عدرا الصناعية",
  address: "ريف دمشق - عدرا الصناعية",
  concrete_grade: "300",
  pump_type: "مضخة",
  pump_ownership: "مملوكة",
  cast_element: "أعمدة",
  requested_quantity: 20,
  delivered_quantity: 8,
  cumulative_quantity: 16,
  remaining_quantity: 4,
  vehicle_no: "112",
  plate_no: "123456",
  driver_name: "أحمد محمد",
  distance_km: 12,
  printed_by: "مدير النظام",
  print_count: 1,
  reprint_label: ""
};

export function PrintTemplatesPage(): JSX.Element {
  const auth = useAuth();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<PrintTemplate | null>(null);
  const [activeTab, setActiveTab] = useState<"visual" | "code">("visual");

  const [values, setValues] = useState({
    code: "CUSTOM_TEMPLATE",
    name: "",
    documentType: "DELIVERY_TICKET",
    paperSize: "A5",
    orientation: "LANDSCAPE",
    marginMm: 5,
    logoHeight: 12,
    isDefault: false,
    htmlContent: "",
    cssContent: ""
  });

  // Drag and drop local layout state
  const [blockOrder, setBlockOrder] = useState<string[]>(["header", "details", "table", "notice", "signatures", "footer"]);
  const [visibleBlocks, setVisibleBlocks] = useState<Record<string, boolean>>({
    header: true,
    details: true,
    table: true,
    notice: true,
    signatures: true,
    footer: true
  });
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const templates = useQuery({
    queryKey: ["templates"],
    queryFn: () => invokeApi<PrintTemplate[]>("templates.list", auth.token ?? undefined)
  });

  const version = useQuery({
    queryKey: ["template-version", selected?.id],
    queryFn: () => invokeApi<PrintTemplateVersion>("templates.version", auth.token ?? undefined, selected?.id ?? ""),
    enabled: Boolean(selected)
  });

  // Sheet actually used by this workstation's default printer, so the preview
  // matches what comes out of the printer.
  // Parse order from htmlContent whenever it is loaded
  const parseBlocks = (html: string) => {
    const order: string[] = [];
    const visibility: Record<string, boolean> = {
      header: false,
      details: false,
      table: false,
      notice: false,
      signatures: false,
      footer: false
    };

    const indices = [
      { key: "header", index: html.indexOf("receipt-header-grid") },
      { key: "details", index: html.indexOf("details-section") },
      { key: "table", index: html.indexOf("receipt-data-table") },
      { key: "notice", index: html.indexOf("notice-container") },
      { key: "signatures", index: html.indexOf("signatures-section") },
      { key: "footer", index: html.indexOf("print-meta-footer") }
    ];

    const found = indices.filter((item) => item.index !== -1).sort((a, b) => a.index - b.index);

    if (found.length > 0) {
      found.forEach((item) => {
        order.push(item.key);
        visibility[item.key] = true;
      });
    } else {
      order.push("header", "details", "table", "notice", "signatures", "footer");
      Object.keys(visibility).forEach((k) => {
        visibility[k] = true;
      });
    }

    // Fill missing keys
    Object.keys(DEFAULT_BLOCKS).forEach((k) => {
      if (!order.includes(k)) {
        order.push(k);
      }
    });

    setBlockOrder(order);
    setVisibleBlocks(visibility);
  };

  const compileBlocks = (order: string[], visibility: Record<string, boolean>) => {
    const content = order
      .filter((key) => visibility[key])
      .map((key) => DEFAULT_BLOCKS[key])
      .join("\n\n");
    return `<div class="receipt-container receipt-template-alghadab-v8-a5-portrait-filled">\n${content}\n</div>`;
  };

  useEffect(() => {
    if (!selected) {
      return;
    }
    setValues((current) => ({
      ...current,
      code: selected.code,
      name: selected.name,
      documentType: selected.documentType,
      paperSize: selected.paperSize,
      orientation: selected.orientation,
      marginMm: selected.marginMm,
      logoHeight: selected.logoHeight,
      isDefault: selected.isDefault
    }));
  }, [selected]);

  useEffect(() => {
    if (!version.data) {
      return;
    }
    setValues((current) => ({
      ...current,
      htmlContent: version.data.htmlContent,
      cssContent: version.data.cssContent
    }));
    parseBlocks(version.data.htmlContent);
  }, [version.data]);

  const save = useMutation({
    mutationFn: () => invokeApi("templates.save", auth.token ?? undefined, { id: selected?.id ?? null, values }),
    onSuccess: async () => {
      setOpen(false);
      setSelected(null);
      await client.invalidateQueries({ queryKey: ["templates"] });
    }
  });

  // HTML5 Drag and Drop event handlers
  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const newOrder = [...blockOrder];
    const draggedItem = newOrder[draggedIndex];
    if (draggedItem === undefined) return;
    newOrder.splice(draggedIndex, 1);
    newOrder.splice(index, 0, draggedItem);

    setDraggedIndex(index);
    setBlockOrder(newOrder);

    const compiled = compileBlocks(newOrder, visibleBlocks);
    setValues((prev) => ({ ...prev, htmlContent: compiled }));
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  const toggleVisibility = (key: string) => {
    const updated = { ...visibleBlocks, [key]: !visibleBlocks[key] };
    setVisibleBlocks(updated);

    const compiled = compileBlocks(blockOrder, updated);
    setValues((prev) => ({ ...prev, htmlContent: compiled }));
  };

  const resetBlock = (key: string) => {
    const updatedVisibility = { ...visibleBlocks, [key]: true };
    setVisibleBlocks(updatedVisibility);

    const compiled = compileBlocks(blockOrder, updatedVisibility);
    setValues((prev) => ({ ...prev, htmlContent: compiled }));
  };

  const columns: Array<ColumnDef<PrintTemplate>> = [
    { header: "الرمز", accessorKey: "code" },
    { header: "الاسم", accessorKey: "name" },
    { header: "النوع", accessorKey: "documentType", cell: ({ row }) => (row.original.documentType === "DELIVERY_TICKET" ? "إيصال تسليم" : row.original.documentType) },
    { header: "الورق", accessorKey: "paperSize" },
    { header: "الاتجاه", accessorKey: "orientation", cell: ({ row }) => (row.original.orientation === "LANDSCAPE" ? "أفقي" : "عمودي") },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setSelected(row.original);
            setActiveTab("visual");
            setOpen(true);
          }}
        >
          تعديل القالب
        </Button>
      )
    }
  ];

  const preview = applyPageSetup(
    `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${values.cssContent}</style></head><body>${renderTemplate(values.htmlContent, { ...sampleVariables, logo_height: values.logoHeight })}</body></html>`,
    { paperSize: values.paperSize, orientation: values.orientation, marginMm: values.marginMm },
    "screen"
  );

  return (
    <section>
      <PageTitle
        title="قوالب الفواتير والطباعة"
        actions={
          auth.has("templates.create") ? (
            <Button
              type="button"
              onClick={() => {
                setSelected(null);
                setValues({
                  code: "CUSTOM_TEMPLATE",
                  name: "",
                  documentType: "DELIVERY_TICKET",
                  paperSize: "A5",
                  orientation: "LANDSCAPE",
                  marginMm: 5,
                  logoHeight: 12,
                  isDefault: false,
                  htmlContent: compileBlocks(["header", "details", "table", "notice", "signatures", "footer"], {
                    header: true,
                    details: true,
                    table: true,
                    notice: true,
                    signatures: true,
                    footer: true
                  }),
                  cssContent: ""
                });
                setBlockOrder(["header", "details", "table", "notice", "signatures", "footer"]);
                setVisibleBlocks({
                  header: true,
                  details: true,
                  table: true,
                  notice: true,
                  signatures: true,
                  footer: true
                });
                setActiveTab("visual");
                setOpen(true);
              }}
            >
              <Plus size={16} />
              قالب جديد
            </Button>
          ) : null
        }
      />
      <DataTable data={templates.data ?? []} columns={columns} />
      <Modal title="محرر قوالب الإيصالات المتطور" open={open} onClose={() => setOpen(false)} wide>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-4">
          <div className="space-y-4">
            
            {/* Template Header Fields */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-50/50 p-4 rounded-xl border border-slate-100">
              <Field label="الرمز التعريفي">
                <Input value={values.code} disabled={Boolean(selected)} onChange={(event) => setValues({ ...values, code: event.target.value })} />
              </Field>
              <Field label="اسم القالب">
                <Input value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} />
              </Field>
              <Field label="حجم الورقة">
                <Select value={values.paperSize} onChange={(event) => setValues({ ...values, paperSize: event.target.value })}>
                  <option value="A4">A4</option>
                  <option value="A5">A5</option>
                  <option value="A6">A6</option>
                  <option value="THERMAL_80">حراري 80مم</option>
                  <option value="THERMAL_58">حراري 58مم</option>
                </Select>
              </Field>
              <Field label="الاتجاه">
                <Select value={values.orientation} onChange={(event) => setValues({ ...values, orientation: event.target.value })}>
                  <option value="PORTRAIT">عمودي (Portrait)</option>
                  <option value="LANDSCAPE">أفقي (Landscape)</option>
                </Select>
              </Field>
              <Field label="الهامش mm">
                <Input type="number" value={values.marginMm} onChange={(event) => setValues({ ...values, marginMm: Number(event.target.value) })} />
              </Field>
              <Field label="ارتفاع الشعار (ملم)">
                <div className="flex items-center gap-2 h-[38px]">
                  <input
                    type="range"
                    min="5"
                    max="45"
                    value={values.logoHeight}
                    onChange={(event) => setValues({ ...values, logoHeight: Number(event.target.value) })}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600 focus:outline-none"
                  />
                  <span className="text-xs font-black text-blue-700 bg-blue-50 px-2 py-1 rounded-lg border border-blue-100 shrink-0 min-w-[50px] text-center">{values.logoHeight}mm</span>
                </div>
              </Field>
              <label className="mt-7 flex items-center gap-2 text-xs font-black text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  checked={values.isDefault}
                  onChange={(event) => setValues({ ...values, isDefault: event.target.checked })}
                />
                اعتماده كقالب افتراضي
              </label>
            </div>

            {/* TAB SELECTOR */}
            <div className="flex gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setActiveTab("visual")}
                className={`px-4 py-2 rounded-lg text-xs font-black transition-all ${
                  activeTab === "visual"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                مصمم السحب والإفلات (Drag & Drop)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("code")}
                className={`px-4 py-2 rounded-lg text-xs font-black transition-all ${
                  activeTab === "code"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                محرر الكود والمظهر (HTML / CSS)
              </button>
            </div>

            {/* VISUAL LAYOUT BUILDER */}
            {activeTab === "visual" ? (
              <div className="space-y-3">
                <div className="p-3 bg-blue-50 border border-blue-100 text-blue-800 rounded-xl text-xs font-bold leading-relaxed">
                  💡 اسحب المكونات للأعلى وللأسفل لإعادة ترتيب شكل الإيصال ديناميكياً، أو استخدم زر العين لإخفاء/إظهار بعض المكونات في الطباعة!
                </div>
                <div className="space-y-2 max-h-[48vh] overflow-y-auto pr-1">
                  {blockOrder.map((key, index) => (
                    <div
                      key={key}
                      draggable={true}
                      onDragStart={() => handleDragStart(index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      className={`flex items-center justify-between p-3.5 bg-white border rounded-xl shadow-sm transition-all duration-200 cursor-grab active:cursor-grabbing ${
                        draggedIndex === index ? "border-blue-500 bg-blue-50/50 scale-[1.01] shadow-md" : "border-slate-200 hover:border-blue-200 hover:shadow"
                      } ${!visibleBlocks[key] ? "opacity-50 bg-slate-50 border-dashed" : ""}`}
                    >
                      <div className="flex items-center gap-3">
                        <GripVertical className="text-slate-400 shrink-0 cursor-grab" size={18} />
                        <span className="text-xs font-black text-slate-800">{blockNames[key]}</span>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleVisibility(key)}
                          className={`p-1.5 rounded-lg border transition-all ${
                            visibleBlocks[key]
                              ? "bg-emerald-50 border-emerald-100 text-emerald-600 hover:bg-emerald-100"
                              : "bg-red-50 border-red-100 text-red-600 hover:bg-red-100"
                          }`}
                          title={visibleBlocks[key] ? "إخفاء المكون من الإيصال" : "عرض المكون في الإيصال"}
                        >
                          {visibleBlocks[key] ? <Eye size={15} /> : <EyeOff size={15} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => resetBlock(key)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 transition-all"
                          title="إعادة تعيين المكون للوضع الافتراضي"
                        >
                          <RotateCcw size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <Field label="محرر كود الهيكل (HTML)">
                  <Textarea
                    className="min-h-56 font-mono text-xs ltr:text-left leading-relaxed"
                    value={values.htmlContent}
                    onChange={(event) => {
                      setValues({ ...values, htmlContent: event.target.value });
                      parseBlocks(event.target.value);
                    }}
                  />
                </Field>
                <Field label="محرر كود الأنماط والتصميم (CSS)">
                  <Textarea
                    className="min-h-40 font-mono text-xs ltr:text-left leading-relaxed"
                    value={values.cssContent}
                    onChange={(event) => setValues({ ...values, cssContent: event.target.value })}
                  />
                </Field>
              </div>
            )}

            {/* Save Buttons */}
            {auth.has(selected ? "templates.edit" : "templates.create") && (
              <div className="pt-2 border-t border-slate-100">
                <Button type="button" className="w-full flex items-center justify-center gap-2" onClick={() => save.mutate()} loading={save.isPending}>
                  <Save size={16} />
                  حفظ وتطبيق القالب
                </Button>
              </div>
            )}
          </div>
          
          {/* LIVE IFRAME PREVIEW PANEL */}
          <div className="flex flex-col h-full">
            <div className="text-[11px] font-black text-slate-500 mb-2 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>معاينة حية ومباشرة (المطبوعات الحقيقية)</span>
            </div>
            <iframe title="template-preview" className="h-[75vh] w-full rounded-xl border border-slate-200 shadow-md bg-white overflow-hidden" srcDoc={preview} />
          </div>
        </div>
      </Modal>
    </section>
  );
}
