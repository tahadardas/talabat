import { useState } from "react";
import { FileDown, Printer, RefreshCw } from "lucide-react";
import { Button, Modal } from "../../components/ui";
import defaultBrandLogoUrl from "../../assets/ready-mix-logo.png?inline";
import { invokeApi } from "../../lib/api";
import { escapePrintHtml, toPrintableLogoSource } from "../../lib/printDocuments";
import type { CompanySettings, OrderListRow } from "../../lib/types";

export interface CustomerDeliveriesReportModalProps {
  open: boolean;
  customerId: string;
  customerName: string;
  orders: OrderListRow[];
  loading: boolean;
  onClose(): void;
  companySettings: CompanySettings | undefined;
  authToken?: string;
}

export function CustomerDeliveriesReportModal({
  open,
  customerId,
  customerName,
  orders,
  loading,
  onClose,
  companySettings,
  authToken
}: CustomerDeliveriesReportModalProps): JSX.Element {
  const [printing, setPrinting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const printReport = async (mode: "print" | "pdf" = "print") => {
    if (!companySettings) {
      setError("إعدادات الشركة غير متوفرة لطباعة تقرير التوريدات.");
      return;
    }
    if (mode === "pdf") setExporting(true);
    else setPrinting(true);
    setError(null);
    try {
      const totalRequested = orders.reduce((sum, o) => sum + o.requestedQuantityM3, 0);
      const totalDelivered = orders.reduce((sum, o) => sum + o.deliveredQuantityM3, 0);
      const totalRemaining = orders.reduce((sum, o) => sum + o.remainingQuantityM3, 0);

      const html = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>تقرير توريدات زبون</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 15mm 10mm 15mm 10mm;
    }
    body {
      direction: rtl;
      font-family: 'Cairo', "Segoe UI", Tahoma, sans-serif;
      color: #000;
      background: #fff;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.4;
    }
    .receipt-header-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr 1.25fr;
      align-items: flex-start;
      border-bottom: 2.5px solid #000;
      padding-bottom: 4mm;
      margin-bottom: 6mm;
      gap: 4mm;
    }
    .header-col {
      display: flex;
      flex-direction: column;
    }
    .header-right {
      text-align: right;
    }
    .header-middle {
      text-align: center;
      align-items: center;
    }
    .header-left {
      text-align: left;
      direction: ltr;
    }
    .company-title {
      font-weight: 800;
      font-size: 15px;
      margin-bottom: 1.5mm;
    }
    .company-sub {
      font-weight: 700;
      font-size: 11px;
      margin-bottom: 1.5mm;
    }
    .company-desc {
      font-size: 10px;
    }
    .logo-wrapper {
      margin-bottom: 2mm;
    }
    .logo-image {
      height: 15mm;
      max-height: 15mm;
      object-fit: contain;
    }
    .title-ar {
      margin: 0;
      font-size: 16px;
      font-weight: 800;
    }
    .title-en {
      margin: 1px 0 0 0;
      font-size: 10.5px;
      font-weight: 700;
    }
    .info-container {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4mm;
      margin-bottom: 6mm;
      font-size: 12px;
      font-weight: 700;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8mm;
    }
    .data-table th, .data-table td {
      border: 1px solid #000;
      padding: 3mm 2mm;
      text-align: center;
      font-weight: 700;
    }
    .data-table th {
      background: #f5f5f5;
    }
    .divider {
      border: 0;
      border-top: 3.5px solid #000;
      margin: 8mm 0 10mm 0;
    }
    .signatures-section {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0 10mm;
    }
    .signature-col {
      width: 30%;
      text-align: center;
      font-weight: 800;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <div class="receipt-header-grid">
    <div class="header-col header-right">
      <div class="company-title">${escapePrintHtml(companySettings.companyNameAr)}</div>
      <div class="company-sub">بيتون مجبول - مواد بناء</div>
      <div class="company-desc">${escapePrintHtml(companySettings.address)}</div>
      <div class="company-desc">هاتف : ${escapePrintHtml(companySettings.phone)}</div>
      <div class="company-desc">موبايل : ${escapePrintHtml(companySettings.mobile)}</div>
    </div>
    
    <div class="header-col header-middle">
      <div class="logo-wrapper">
        <img class="logo-image" src="${escapePrintHtml(toPrintableLogoSource(companySettings.logoPath, defaultBrandLogoUrl))}" alt="الشعار" onerror="this.style.display='none'" />
      </div>
      <h1 class="title-ar">تقرير توريدات زبون</h1>
      <h2 class="title-en">CUSTOMER DELIVERIES REPORT</h2>
    </div>

    <div class="header-col header-left">
      <div class="company-title">${escapePrintHtml(companySettings.companyNameEn)}</div>
      <div class="company-sub">Ready Concrete - Building Materials</div>
      <div class="company-desc">${escapePrintHtml(companySettings.address)}</div>
      <div class="company-desc">Phone : ${escapePrintHtml(companySettings.phone)}</div>
      <div class="company-desc">Mobile : ${escapePrintHtml(companySettings.mobile)}</div>
    </div>
  </div>

  <div class="info-container">
    <div>اسم الزبون : <span style="text-decoration: underline;">${escapePrintHtml(customerName)}</span></div>
    <div style="text-align: left;">التاريخ : ${new Date().toLocaleDateString('ar-SY-u-nu-latn')}</div>
  </div>

  <table class="data-table">
    <thead>
      <tr>
        <th>التاريخ</th>
        <th>رقم الطلبية</th>
        <th>المشروع</th>
        <th>العيار / الخلطة</th>
        <th>نوع الصب</th>
        <th>الكمية المطلوبة (م3)</th>
        <th>الكمية المحملة (م3)</th>
        <th>الكمية المتبقية (م3)</th>
        <th>الحالة</th>
      </tr>
    </thead>
    <tbody>
      ${orders.map(o => `
        <tr>
          <td>${escapePrintHtml(o.orderDate)}</td>
          <td>${o.orderNo}</td>
          <td>${escapePrintHtml(o.projectName)}</td>
          <td>${escapePrintHtml(o.concreteGradeName || "")}</td>
          <td>${escapePrintHtml(o.pumpType || "")}</td>
          <td>${o.requestedQuantityM3.toFixed(2)}</td>
          <td>${o.deliveredQuantityM3.toFixed(2)}</td>
          <td>${o.remainingQuantityM3.toFixed(2)}</td>
          <td>${o.postingStatus === 'POSTED' ? 'مرحلة' : 'غير مرحلة'}</td>
        </tr>
      `).join('')}
    </tbody>
    <tfoot>
      <tr style="background: #e9e9e9;">
        <td colspan="5" style="text-align: left; font-size: 12px; font-weight: 800;">المجموع الإجمالي:</td>
        <td>${totalRequested.toFixed(2)} م3</td>
        <td>${totalDelivered.toFixed(2)} م3</td>
        <td>${totalRemaining.toFixed(2)} م3</td>
        <td></td>
      </tr>
    </tfoot>
  </table>

  <hr class="divider" />

  <div class="signatures-section">
    <div class="signature-col">مسؤول الإنتاج</div>
    <div class="signature-col">توقيع المدير</div>
    <div class="signature-col">توقيع المستلم</div>
  </div>
</body>
</html>
      `;
      if (mode === "pdf") {
        await invokeApi("print.exportPdf", authToken, {
          html,
          defaultFileName: `customer-deliveries-${customerName}.pdf`,
          pageSize: "A4",
          orientation: "portrait",
          marginMm: 10
        });
      } else {
        await invokeApi("print.html", authToken, { html, pageSize: "A4", orientation: "portrait", marginMm: 10 });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      if (mode === "pdf") setExporting(false);
      else setPrinting(false);
    }
  };

  return (
    <Modal title={`تقرير توريدات زبون: ${customerName}`} open={open} onClose={onClose} wide>
      <div className="space-y-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-500">
            <RefreshCw className="animate-spin text-primary" size={24} />
            <span className="text-sm font-semibold">جاري تحميل تقرير التوريدات...</span>
          </div>
        ) : (
          <>
            {/* Receipt-style Header Preview */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-6 shadow-inner font-medium text-slate-800 dir-rtl">
              {/* 3-Column Header Grid */}
              <div className="grid grid-cols-3 items-start border-b-2 border-slate-800 pb-4 mb-4 gap-4">
                {/* Right: Arabic Info */}
                <div className="text-right text-xs space-y-1">
                  <div className="font-extrabold text-base text-slate-900">{companySettings?.companyNameAr}</div>
                  <div className="font-bold text-xs text-slate-600">بيتون مجبول - مواد بناء</div>
                  <div>{companySettings?.address}</div>
                  <div>هاتف : {companySettings?.phone}</div>
                  <div>موبايل : {companySettings?.mobile}</div>
                </div>
                
                {/* Middle: Logo & Title */}
                <div className="flex flex-col items-center justify-center">
                  {companySettings?.logoPath && (
                    <div className="mb-2 h-12 flex items-center justify-center">
                      <img className="max-h-12 object-contain" src={companySettings.logoPath} alt="الشعار" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    </div>
                  )}
                  <h1 className="text-lg font-extrabold text-slate-900 whitespace-nowrap">تقرير توريدات زبون</h1>
                  <h2 className="text-[10px] font-bold text-slate-500 whitespace-nowrap tracking-wider">CUSTOMER DELIVERIES REPORT</h2>
                </div>

                {/* Left: English Info */}
                <div className="text-left text-xs space-y-1 dir-ltr">
                  <div className="font-extrabold text-base text-slate-900">{companySettings?.companyNameEn}</div>
                  <div className="font-bold text-xs text-slate-600">Ready Concrete - Building Materials</div>
                  <div>{companySettings?.address}</div>
                  <div>Phone : {companySettings?.phone}</div>
                  <div>Mobile : {companySettings?.mobile}</div>
                </div>
              </div>

              {/* Info row */}
              <div className="flex justify-between items-center mb-6 font-bold text-sm">
                <div>اسم الزبون : <span className="underline decoration-slate-400 decoration-2 underline-offset-4">{customerName}</span></div>
                <div className="text-left">التاريخ : {new Date().toLocaleDateString('ar-SY-u-nu-latn')}</div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-300">
                <table className="min-w-full divide-y divide-slate-300 text-center text-xs">
                  <thead>
                    <tr className="bg-slate-100 font-extrabold text-slate-900 border-b border-slate-300">
                      <th className="px-3 py-2 border-l border-slate-300">التاريخ</th>
                      <th className="px-3 py-2 border-l border-slate-300">رقم الطلبية</th>
                      <th className="px-3 py-2 border-l border-slate-300">المشروع</th>
                      <th className="px-3 py-2 border-l border-slate-300">العيار / الخلطة</th>
                      <th className="px-3 py-2 border-l border-slate-300">نوع الصب</th>
                      <th className="px-3 py-2 border-l border-slate-300">الكمية المطلوبة (م3)</th>
                      <th className="px-3 py-2 border-l border-slate-300">الكمية المحملة (م3)</th>
                      <th className="px-3 py-2 border-l border-slate-300">الكمية المتبقية (م3)</th>
                      <th className="px-3 py-2">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300 bg-white font-bold text-slate-800">
                    {orders.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-3 py-2 border-l border-slate-300 whitespace-nowrap">{o.orderDate}</td>
                        <td className="px-3 py-2 border-l border-slate-300 font-extrabold text-slate-900">{o.orderNo}</td>
                        <td className="px-3 py-2 border-l border-slate-300">{o.projectName}</td>
                        <td className="px-3 py-2 border-l border-slate-300">{o.concreteGradeName}</td>
                        <td className="px-3 py-2 border-l border-slate-300">{o.pumpType}</td>
                        <td className="px-3 py-2 border-l border-slate-300 font-extrabold">{o.requestedQuantityM3.toFixed(2)}</td>
                        <td className="px-3 py-2 border-l border-slate-300 font-extrabold text-emerald-600">{o.deliveredQuantityM3.toFixed(2)}</td>
                        <td className="px-3 py-2 border-l border-slate-300 font-extrabold text-amber-600">{o.remainingQuantityM3.toFixed(2)}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${o.postingStatus === 'POSTED' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                            {o.postingStatus === 'POSTED' ? 'مرحلة' : 'غير مرحلة'}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {orders.length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-3 py-8 text-center text-slate-500 font-medium bg-slate-50">
                          لا توجد طلبيات مسجلة لهذا الزبون.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="bg-slate-100/80 border-t border-slate-300 text-slate-900 font-extrabold">
                    <tr>
                      <td colSpan={5} className="px-3 py-2.5 border-l border-slate-300 text-right font-extrabold text-sm">المجموع الإجمالي:</td>
                      <td className="px-3 py-2.5 border-l border-slate-300 text-sm font-extrabold">
                        {orders.reduce((sum, o) => sum + o.requestedQuantityM3, 0).toFixed(2)} م3
                      </td>
                      <td className="px-3 py-2.5 border-l border-slate-300 text-sm font-extrabold text-emerald-700">
                        {orders.reduce((sum, o) => sum + o.deliveredQuantityM3, 0).toFixed(2)} م3
                      </td>
                      <td className="px-3 py-2.5 border-l border-slate-300 text-sm font-extrabold text-amber-700">
                        {orders.reduce((sum, o) => sum + o.remainingQuantityM3, 0).toFixed(2)} م3
                      </td>
                      <td className="px-3 py-2.5"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Signatures footer */}
              <hr className="border-t-[3px] border-slate-800 my-6" />
              <div className="flex justify-between items-center px-8 font-extrabold text-sm text-slate-950 mt-4">
                <div>مسؤول الإنتاج</div>
                <div>توقيع المدير</div>
                <div>توقيع المستلم</div>
              </div>
            </div>

            {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 mt-4">
              <Button type="button" variant="secondary" onClick={onClose}>
                إغلاق
              </Button>
              {orders.length > 0 && (
                <>
                  <Button type="button" variant="secondary" loading={exporting} onClick={() => void printReport("pdf")}>
                    <FileDown size={16} />
                    PDF
                  </Button>
                  <Button type="button" loading={printing} onClick={() => void printReport("print")}>
                    <Printer size={16} />
                    طباعة تقرير التوريدات
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
