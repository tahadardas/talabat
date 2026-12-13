import { useState, useCallback, useMemo } from "react";
import { 
  FileUp, 
  Table as TableIcon, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  ChevronRight, 
  ChevronLeft,
  Settings2,
  Database,
  History,
  ClipboardList,
  Users
} from "lucide-react";
import ExcelJS from "exceljs";
import { cn } from "../lib/cn";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../components/ToastProvider";
import { 
  DEFAULT_LEGACY_MAPPING,
  createOrderIndex,
  matchTicketToOrder,
  formatDateToISO,
  normalizeArabicText,
  guessLegacyMapping
} from "@ready-mix/domain";

type ImportStep = "UPLOAD" | "MAPPING" | "PREVIEW" | "DRY_RUN" | "EXECUTE" | "SUCCESS";

interface MasterDataSummary {
  createdCustomers: number;
  createdProjects: number;
  createdDrivers: number;
  createdVehicles: number;
  createdGrades: number;
}

export function LegacyImportPage() {
  const auth = useAuth();
  const toast = useToast();
  const [step, setStep] = useState<ImportStep>("UPLOAD");
  const [isProcessing, setIsProcessing] = useState(false);
  const [batchId, setBatchId] = useState<string | null>(null);
  
  // Files and Raw Data
  const [ordersFile, setOrdersFile] = useState<File | null>(null);
  const [ticketsFile, setTicketsFile] = useState<File | null>(null);
  const [rawOrders, setRawOrders] = useState<any[]>([]);
  const [rawTickets, setRawTickets] = useState<any[]>([]);
  const [orderColumns, setOrderColumns] = useState<string[]>([]);
  const [ticketColumns, setTicketColumns] = useState<string[]>([]);

  // Mapping
  const [mapping, setMapping] = useState(DEFAULT_LEGACY_MAPPING);

  // Validation Results
  const [validationResult, setValidationResult] = useState<any>(null);
  const [errors, setErrors] = useState<any[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [cementStockMode, setCementStockMode] = useState<"OPERATIONAL_ONLY" | "REBUILD_STOCK">("OPERATIONAL_ONLY");
  const [preserveLegacyNumbers, setPreserveLegacyNumbers] = useState(true);
  const [importSummary, setImportSummary] = useState<MasterDataSummary | null>(null);

  const handleFileUpload = async (type: "ORDERS" | "TICKETS", file: File) => {
    console.log(`Uploading ${type}: ${file.name}`);
    setIsProcessing(true);
    try {
      const workbook = new ExcelJS.Workbook();
      const buffer = await file.arrayBuffer();
      await workbook.xlsx.load(buffer);
      
      // Try to get first sheet, if not try by common names
      let worksheet = workbook.getWorksheet(1);
      if (!worksheet) {
        worksheet = workbook.worksheets[0];
      }
      
      if (!worksheet) {
        throw new Error("لم يتم العثور على أي ورقة عمل (Sheet) في الملف.");
      }

      const rows: any[] = [];
      const columns: string[] = [];
      
      // Get header row (usually row 1)
      const headerRow = worksheet.getRow(1);
      if (!headerRow || headerRow.cellCount === 0) {
        throw new Error("الصف الأول في الملف فارغ أو غير صالح.");
      }

      headerRow.eachCell((cell, colNumber) => {
        const val = cell.value;
        const name = typeof val === 'object' && val !== null ? (val as any).richText?.[0]?.text || String(val) : String(val);
        columns.push(name.trim() || `Column ${colNumber}`);
      });

      console.log(`Detected columns for ${type}:`, columns);

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // Skip header
        const rowData: any = {};
        let hasValue = false;
        row.eachCell((cell, colNumber) => {
          const colName = columns[colNumber - 1];
          if (colName) {
            rowData[colName] = cell.value;
            hasValue = true;
          }
        });
        if (hasValue) rows.push(rowData);
      });

      console.log(`Loaded ${rows.length} rows for ${type}`);

      const guessed = guessLegacyMapping(columns, type === "ORDERS" ? "orders" : "tickets");
      if (type === "ORDERS") {
        setOrdersFile(file);
        setRawOrders(rows);
        setOrderColumns(columns);
        setMapping((prev) => ({ ...prev, orders: guessed }));
      } else {
        setTicketsFile(file);
        setRawTickets(rows);
        setTicketColumns(columns);
        setMapping((prev) => ({ ...prev, tickets: guessed }));
      }
    } catch (err: any) {
      console.error(`Error loading ${type} file:`, err);
      toast.showToast(`خطأ في قراءة ملف ${type === "ORDERS" ? "الطلبيات" : "الإيصالات"}: ` + err.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const runDryRun = async () => {
    setIsProcessing(true);
    setErrors([]);
    setWarnings([]);
    
    // Give React a chance to render the loading state
    await new Promise(resolve => setTimeout(resolve, 100));

    try {
      // 1. Create Index for O(1) matching
      const orderIndex = createOrderIndex(rawOrders, mapping.orders);

      let unmatched = 0;
      let validTickets = 0;
      
      const uniqueCustomers = new Set<string>();
      const uniqueProjects = new Set<string>();
      const uniqueGrades = new Set<string>();
      const uniqueDrivers = new Set<string>();
      const uniqueVehicles = new Set<string>();

      const collectedErrors: string[] = [];
      const collectedWarnings: string[] = [];

      let invalidOrders = 0;
      let invalidTickets = 0;

      const oLegacyOrderKey = mapping.orders.legacy_order_id;
      const oOrderDateKey = mapping.orders.order_date;
      const oCustomerNameKey = mapping.orders.customer_name;
      const oRequestedQuantityKey = mapping.orders.requested_quantity_m3;
      const oProjectNameKey = mapping.orders.project_name;
      const oAyarKey = mapping.orders.ayar;

      // Validate Orders
      rawOrders.forEach((o, index) => {
        const orderNoStr = oLegacyOrderKey ? String(o[oLegacyOrderKey] || "").trim() : "";
        const dateVal = oOrderDateKey ? o[oOrderDateKey] : undefined;
        const customer = oCustomerNameKey ? String(o[oCustomerNameKey] || "").trim() : "";
        const qtyStr = oRequestedQuantityKey ? String(o[oRequestedQuantityKey] || "").trim() : "";

        if (!orderNoStr) {
          collectedErrors.push(`الصف ${index + 2} (طلبيات): رقم الطلبية القديم مفقود أو فارغ.`);
          invalidOrders++;
        }
        if (!customer) {
          collectedErrors.push(`الصف ${index + 2} (طلبيات): اسم الزبون مفقود أو فارغ.`);
          invalidOrders++;
        }
        try {
          formatDateToISO(dateVal);
        } catch (err: any) {
          collectedErrors.push(`الصف ${index + 2} (طلبيات): تاريخ غير صالح (${err.message}).`);
          invalidOrders++;
        }
        if (isNaN(parseFloat(qtyStr)) || parseFloat(qtyStr) <= 0) {
          collectedErrors.push(`الصف ${index + 2} (طلبيات): الكمية المطلوبة غير صالحة (${qtyStr}).`);
          invalidOrders++;
        }

        if (customer) {
          uniqueCustomers.add(normalizeArabicText(customer));
          const pNameVal = oProjectNameKey ? String(o[oProjectNameKey] || "").trim() : "";
          uniqueProjects.add(`${customer}_${pNameVal || "مشروع عام"}`);
        }
        const ayarVal = oAyarKey ? o[oAyarKey] : undefined;
        if (ayarVal) {
          uniqueGrades.add(String(ayarVal));
        }
      });

      const tLegacyTicketKey = mapping.tickets.legacy_ticket_no;
      const tTicketDateKey = mapping.tickets.ticket_date;
      const tDeliveredQuantityKey = mapping.tickets.delivered_quantity_m3;

      // Validate Tickets
      rawTickets.forEach((t, index) => {
        const ticketNoStr = tLegacyTicketKey ? String(t[tLegacyTicketKey] || "").trim() : "";
        const dateVal = tTicketDateKey ? t[tTicketDateKey] : undefined;
        const qtyStr = tDeliveredQuantityKey ? String(t[tDeliveredQuantityKey] || "").trim() : "";

        if (!ticketNoStr) {
          collectedErrors.push(`الصف ${index + 2} (إيصالات): رقم الإيصال القديم مفقود أو فارغ.`);
          invalidTickets++;
        }
        try {
          formatDateToISO(dateVal);
        } catch (err: any) {
          collectedErrors.push(`الصف ${index + 2} (إيصالات): تاريخ غير صالح (${err.message}).`);
          invalidTickets++;
        }
        if (isNaN(parseFloat(qtyStr)) || parseFloat(qtyStr) <= 0) {
          collectedErrors.push(`الصف ${index + 2} (إيصالات): الكمية المفرغة غير صالحة (${qtyStr}).`);
          invalidTickets++;
        }

        const driverVal = mapping.tickets.driver_name ? String(t[mapping.tickets.driver_name] || "").trim() : "";
        if (driverVal) {
          uniqueDrivers.add(normalizeArabicText(driverVal));
        } else {
          collectedErrors.push(`الصف ${index + 2} (إيصالات): اسم السائق مفقود أو لم يتم ربط عموده.`);
          invalidTickets++;
        }
        const vehicleVal = mapping.tickets.vehicle_no ? String(t[mapping.tickets.vehicle_no] || "").trim() : "";
        if (vehicleVal) {
          uniqueVehicles.add(vehicleVal);
        } else {
          collectedErrors.push(`الصف ${index + 2} (إيصالات): رقم السيارة مفقود أو لم يتم ربط عموده.`);
          invalidTickets++;
        }
        const ticketAyarVal = mapping.tickets.ayar ? t[mapping.tickets.ayar] : undefined;
        if (ticketAyarVal !== undefined && ticketAyarVal !== null && String(ticketAyarVal).trim()) {
          uniqueGrades.add(String(ticketAyarVal).trim());
        }

        const result = matchTicketToOrder(t, orderIndex, mapping.tickets, mapping.orders);
        if (result.matchedOrder) {
          validTickets++;
          if (result.warnings.length > 0) {
            collectedWarnings.push(...result.warnings.map(w => `إيصال صف ${index + 2} (رقم ${ticketNoStr}): ${w}`));
          }
        } else {
          unmatched++;
          if (result.isAmbiguous) {
            collectedErrors.push(`إيصال صف ${index + 2} (رقم ${ticketNoStr}): أكثر من طلبية مطابقة لهذا الإيصال (غموض).`);
            invalidTickets++;
          } else {
            collectedWarnings.push(`إيصال صف ${index + 2} (رقم ${ticketNoStr}): لم يتم العثور على طلبية مطابقة.`);
          }
        }
      });
      
      setErrors(collectedErrors);
      setWarnings(collectedWarnings);

      setValidationResult({
        orders: { 
          total: rawOrders.length, 
          valid: rawOrders.length - invalidOrders, 
          invalid: invalidOrders, 
          duplicates: 0 
        },
        tickets: { 
          total: rawTickets.length, 
          valid: validTickets, 
          invalid: invalidTickets, 
          unmatched: unmatched,
          duplicates: 0 
        },
        masterData: {
          newCustomers: uniqueCustomers.size, 
          newProjects: uniqueProjects.size,
          newVehicles: uniqueVehicles.size,
          newDrivers: uniqueDrivers.size,
          newGrades: uniqueGrades.size
        }
      });
      setStep("DRY_RUN");
    } catch (err: any) {
      console.error("Dry run failed:", err);
      toast.showToast("فشل تشغيل الفحص التجريبي: " + err.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const executeImport = async () => {
    if (!auth.token) return;
    setIsProcessing(true);
    try {
      // 1. Create a batch record
      const newBatchId = await invokeApi<string>("imports.createBatch", auth.token, {
        batchType: "LEGACY_FILEMAKER",
        ordersFileName: ordersFile?.name,
        ticketsFileName: ticketsFile?.name,
        status: "PROCESSING",
        isDryRun: false,
        startedBy: auth.user?.displayName || "System",
        startedAt: new Date().toISOString(),
        totalOrders: rawOrders.length,
        totalTickets: rawTickets.length,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      setBatchId(newBatchId);

      // 2. Prepare Data
      const data = {
        customers: [] as any[],
        projects: [] as any[],
        drivers: [] as any[],
        vehicles: [] as any[],
        grades: [] as any[],
        orders: [] as any[],
        tickets: [] as any[],
        movements: [] as any[]
      };

      const customerCache = new Map<string, string>();
      const projectCache = new Map<string, string>();
      const driverCache = new Map<string, string>();
      const vehicleCache = new Map<string, string>();
      const gradeCache = new Map<string, string>();

      const now = new Date().toISOString();

      // Helper to get value from row via mapping
      const val = (row: any, map: any, field: string) => {
        const col = map[field];
        return col ? row[col] : undefined;
      };

      // Process Orders and Master Data
      for (const row of rawOrders) {
        const custName = normalizeArabicText(String(val(row, mapping.orders, "customer_name") || "زبون غير معروف"));
        if (!customerCache.has(custName)) {
          const id = crypto.randomUUID();
          customerCache.set(custName, id);
          data.customers.push({ id, name: custName, createdAt: now, updatedAt: now, legacySource: "IMPORT" });
        }
        const customerId = customerCache.get(custName)!;

        const projName = normalizeArabicText(String(val(row, mapping.orders, "project_name") || "مشروع عام"));
        const projKey = `${customerId}_${projName}`;
        if (!projectCache.has(projKey)) {
          const id = crypto.randomUUID();
          projectCache.set(projKey, id);
          data.projects.push({ 
            id, 
            customerId, 
            name: projName, 
            address: String(val(row, mapping.orders, "area") || ""), 
            createdAt: now, 
            updatedAt: now, 
            legacySource: "IMPORT" 
          });
        }
        const projectId = projectCache.get(projKey)!;

        const gradeName = String(val(row, mapping.orders, "ayar") || "350");
        if (!gradeCache.has(gradeName)) {
          const id = crypto.randomUUID();
          gradeCache.set(gradeName, id);
          data.grades.push({ 
            id, 
            name: gradeName, 
            cementKgPerM3: parseInt(gradeName) || 350, 
            createdAt: now, 
            updatedAt: now, 
            legacySource: "IMPORT" 
          });
        }
        const gradeId = gradeCache.get(gradeName)!;

        const orderId = crypto.randomUUID();
        const legacyOrderId = String(val(row, mapping.orders, "legacy_order_id") || "");
        
        data.orders.push({
          id: orderId,
          orderNo: parseInt(legacyOrderId) || 0,
          orderDate: formatDateToISO(val(row, mapping.orders, "order_date")),
          customerId,
          projectId,
          concreteGradeId: gradeId,
          requestedQuantityM3: parseFloat(val(row, mapping.orders, "requested_quantity_m3")) || 0,
          distanceKm: 0,
          pumpType: String(val(row, mapping.orders, "pump_type") || ""),
          postingStatus: "POSTED",
          createdBy: auth.user?.id,
          createdAt: now,
          updatedAt: now,
          legacyOrderId,
          legacySource: "IMPORT",
          importBatchId: newBatchId
        });
      }

      // 2. Pre-index orders for matching tickets
      const orderIndex = createOrderIndex(rawOrders, mapping.orders);

      // 3. Process Tickets
      for (const row of rawTickets) {
        const driverName = normalizeArabicText(String(val(row, mapping.tickets, "driver_name") || ""));
        if (!driverName) {
          continue;
        }
        if (!driverCache.has(driverName)) {
          const id = crypto.randomUUID();
          driverCache.set(driverName, id);
          data.drivers.push({ id, name: driverName, createdAt: now, updatedAt: now, legacySource: "IMPORT" });
        }
        const driverId = driverCache.get(driverName)!;

        const vNo = String(val(row, mapping.tickets, "vehicle_no") || "").trim();
        if (!vNo) {
          continue;
        }
        if (!vehicleCache.has(vNo)) {
          const id = crypto.randomUUID();
          vehicleCache.set(vNo, id);
          data.vehicles.push({ 
            id, 
            vehicleNo: vNo, 
            plateNo: vNo, 
            createdAt: now, 
            updatedAt: now, 
            legacySource: "IMPORT" 
          });
        }
        const vehicleId = vehicleCache.get(vNo)!;

        // Grades can appear on tickets that never matched an order row.
        const ticketGradeName = String(val(row, mapping.tickets, "ayar") || "").trim();
        if (ticketGradeName && !gradeCache.has(ticketGradeName)) {
          const id = crypto.randomUUID();
          gradeCache.set(ticketGradeName, id);
          data.grades.push({ 
            id, 
            name: ticketGradeName, 
            cementKgPerM3: parseInt(ticketGradeName) || 350, 
            createdAt: now, 
            updatedAt: now, 
            legacySource: "IMPORT" 
          });
        }

        const match = matchTicketToOrder(row, orderIndex, mapping.tickets, mapping.orders);
        if (match.matchedOrder) {
          // Find the new UUID for this legacy order
          const legacyId = String(val(match.matchedOrder, mapping.orders, "legacy_order_id"));
          const targetOrder = data.orders.find(o => o.legacyOrderId === legacyId);
          
          if (targetOrder) {
            data.tickets.push({
              id: crypto.randomUUID(),
              ticketNo: parseInt(val(row, mapping.tickets, "legacy_ticket_no")) || 0,
              orderId: targetOrder.id,
              ticketDate: formatDateToISO(val(row, mapping.tickets, "ticket_date")),
              departureTime: "00:00",
              vehicleId,
              driverId,
              deliveredQuantityM3: parseFloat(val(row, mapping.tickets, "delivered_quantity_m3")) || 0,
              ticketDistanceSnapshotKm: parseFloat(val(row, mapping.tickets, "distance_km")) || 0,
              status: "ACTIVE",
              printStatus: "PRINTED",
              printCount: 1,
              createdAt: now,
              updatedAt: now,
              legacyTicketNo: String(val(row, mapping.tickets, "legacy_ticket_no")),
              legacySource: "IMPORT",
              importBatchId: newBatchId
            });
          }
        }
      }

      // 3. Execute IPC
      const summary = await invokeApi<MasterDataSummary>("imports.execute", auth.token, { 
        batchId: newBatchId, 
        data,
        options: {
          cementStockMode,
          preserveLegacyNumbers
        }
      });
      setImportSummary(summary ?? null);
      
      setStep("SUCCESS");
    } catch (err: any) {
      console.error(err);
      toast.showToast("خطأ في التنفيذ: " + err.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl rounded-xl border border-line bg-white shadow-sm overflow-hidden">
      {/* Wizard Header */}
      <div className="flex items-center border-b border-line bg-slate-50/50 px-6 py-4">
        <ImportStepIndicator currentStep={step} />
      </div>

      <div className="p-8">
        {step === "UPLOAD" && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="grid grid-cols-2 gap-8">
              <FileUploader
                label="ملف الطلبيات (Excel)"
                icon={ClipboardList}
                file={ordersFile}
                onUpload={(f) => handleFileUpload("ORDERS", f)}
                processing={isProcessing}
              />
              <FileUploader
                label="ملف الإيصالات (Excel)"
                icon={FileUp}
                file={ticketsFile}
                onUpload={(f) => handleFileUpload("TICKETS", f)}
                processing={isProcessing}
              />
            </div>
            
            <div className="flex flex-col items-end gap-2 pt-4">
              <button
                type="button"
                disabled={!ordersFile || !ticketsFile || isProcessing}
                onClick={() => setStep("MAPPING")}
                className={cn(
                  "flex items-center gap-2 px-10 py-3 rounded-lg font-bold transition-all",
                  (!ordersFile || !ticketsFile || isProcessing)
                    ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                    : "bg-accent text-white hover:bg-accent/90 shadow-md hover:shadow-lg active:scale-95"
                )}
              >
                {isProcessing ? <Loader2 className="animate-spin" size={18} /> : null}
                المتابعة للربط <ChevronLeft size={18} />
              </button>
              {!ordersFile || !ticketsFile ? (
                <p className="text-xs text-amber-600 font-semibold italic">
                  * يرجى رفع ملف الطلبيات وملف الإيصالات معاً للمتابعة.
                </p>
              ) : null}
            </div>
          </div>
        )}

        {step === "MAPPING" && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-amber-800 text-sm flex gap-3">
              <AlertCircle size={20} className="shrink-0" />
              <div>
                قم بمطابقة أعمدة ملف Excel مع حقول النظام الجديدة. لقد قمنا بتخمين بعض الحقول تلقائياً بناءً على الأسماء الشائعة في الملفات القديمة.
              </div>
            </div>

            <div className="grid grid-cols-1 gap-8 xl:grid-cols-2 xl:gap-12">
              <MappingSection
                title="أعمدة الطلبيات"
                fields={ORDER_FIELDS}
                columns={orderColumns}
                mapping={mapping.orders}
                onChange={(f, c) => setMapping(prev => ({
                  ...prev,
                  orders: { ...prev.orders, [f]: c }
                }))}
              />
              <MappingSection
                title="أعمدة الإيصالات"
                fields={TICKET_FIELDS}
                columns={ticketColumns}
                mapping={mapping.tickets}
                onChange={(f, c) => setMapping(prev => ({
                  ...prev,
                  tickets: { ...prev.tickets, [f]: c }
                }))}
              />
            </div>

            <div className="flex justify-between pt-8 border-t border-line">
              <button type="button" onClick={() => setStep("UPLOAD")} className="btn-ghost flex items-center gap-2">
                <ChevronRight size={18} /> رجوع
              </button>
              <button
                type="button"
                onClick={() => setStep("PREVIEW")}
                className="btn-accent flex items-center gap-2 px-8"
              >
                معاينة البيانات <ChevronLeft size={18} />
              </button>
            </div>
          </div>
        )}

        {step === "PREVIEW" && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
             <div className="flex items-center gap-4 text-sm font-semibold border-b border-line pb-2">
                <div className="text-accent border-b-2 border-accent pb-2">عينة من الطلبيات ({rawOrders.length} سجل)</div>
             </div>
             
             <div className="overflow-auto max-h-[400px] border border-line rounded-lg">
               <table className="w-full text-sm text-right">
                 <thead className="bg-slate-50 sticky top-0">
                   <tr>
                     {Object.keys(ORDER_FIELDS).map(f => (
                       <th key={f} className="px-4 py-2 border-b border-line whitespace-nowrap">
                         {(ORDER_FIELDS as any)[f]}
                       </th>
                     ))}
                   </tr>
                 </thead>
                 <tbody>
                   {rawOrders.slice(0, 10).map((row, i) => (
                     <tr key={i} className="hover:bg-slate-50 border-b border-line">
                       {Object.keys(ORDER_FIELDS).map(f => {
                         const colName = (mapping.orders as any)[f];
                         return (
                           <td key={f} className="px-4 py-2 text-slate-600 truncate max-w-[200px]">
                             {colName ? String(row[colName] || "-") : "-"}
                           </td>
                         );
                       })}
                     </tr>
                   ))}
                 </tbody>
               </table>
             </div>

             <div className="flex justify-between pt-8 border-t border-line">
              <button type="button" onClick={() => setStep("MAPPING")} className="btn-ghost flex items-center gap-2">
                <ChevronRight size={18} /> رجوع
              </button>
              <button
                type="button"
                onClick={runDryRun}
                disabled={isProcessing}
                className="btn-accent flex items-center gap-2 px-8"
              >
                {isProcessing ? <Loader2 className="animate-spin" size={18} /> : "تشغيل فحص Dry Run"} 
                <ChevronLeft size={18} />
              </button>
            </div>
          </div>
        )}

        {step === "DRY_RUN" && validationResult && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
             <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                <StatCard title="الطلبيات" count={validationResult.orders.total} subText={`${validationResult.orders.valid} جاهزة للاستيراد، ${validationResult.orders.invalid} أخطاء`} icon={ClipboardList} />
                <StatCard title="الإيصالات" count={validationResult.tickets.total} subText={`${validationResult.tickets.valid} مرتبطة بطلبيات، ${validationResult.tickets.invalid} أخطاء`} icon={FileUp} />
                <div className="bg-white border border-line rounded-xl p-5 shadow-sm">
                   <div className="flex justify-between items-start mb-4">
                      <div className="p-2 bg-slate-50 rounded-lg text-accent"><Users size={20} /></div>
                   </div>
                   <div className="text-sm font-black mb-3">البيانات الأساسية التي ستُنشأ تلقائياً</div>
                   <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-bold text-slate-700">
                      <div>الزبائن: {validationResult.masterData.newCustomers}</div>
                      <div>المشاريع: {validationResult.masterData.newProjects}</div>
                      <div>السائقون: {validationResult.masterData.newDrivers}</div>
                      <div>السيارات: {validationResult.masterData.newVehicles}</div>
                      <div className="col-span-2">العيارات: {validationResult.masterData.newGrades}</div>
                   </div>
                </div>
             </div>

             {errors.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50/50 p-6 space-y-3">
                   <h3 className="font-bold text-red-800 flex items-center gap-2"><AlertCircle size={18} /> تم العثور على أخطاء حرجة تمنع الاستيراد ({errors.length})</h3>
                   <div className="max-h-60 overflow-y-auto text-xs text-red-700 space-y-1 font-mono">
                      {errors.map((err, i) => <div key={i} className="border-b border-red-100/50 pb-1">{err}</div>)}
                   </div>
                </div>
             )}

             {warnings.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-6 space-y-3">
                   <h3 className="font-bold text-amber-800 flex items-center gap-2"><AlertCircle size={18} /> تنبيهات المطابقة والتنبؤ ({warnings.length})</h3>
                   <div className="max-h-60 overflow-y-auto text-xs text-amber-700 space-y-1 font-mono">
                      {warnings.map((warn, i) => <div key={i} className="border-b border-amber-100/50 pb-1">{warn}</div>)}
                   </div>
                </div>
             )}

             <div className="rounded-lg border border-line p-6 bg-slate-50/50 space-y-4">
                <h3 className="font-bold flex items-center gap-2"><Settings2 size={18} className="text-slate-400" /> خيارات الاستيراد النهائية</h3>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
                   <label className="flex items-start gap-3 cursor-pointer p-3 rounded-md hover:bg-white transition-colors border border-transparent hover:border-line">
                      <input 
                        type="checkbox" 
                        checked={preserveLegacyNumbers} 
                        onChange={(e) => setPreserveLegacyNumbers(e.target.checked)} 
                        className="mt-1" 
                      />
                      <div>
                        <div className="font-semibold text-sm">الحفاظ على أرقام السجلات القديمة</div>
                        <div className="text-xs text-slate-500">سيتم استخدام أرقام الطلبيات والإيصالات من البرنامج القديم كما هي.</div>
                      </div>
                   </label>
                   <label className="flex items-start gap-3 cursor-pointer p-3 rounded-md hover:bg-white transition-colors border border-transparent hover:border-line">
                      <input 
                        type="checkbox" 
                        checked={cementStockMode === "OPERATIONAL_ONLY"} 
                        onChange={(e) => setCementStockMode(e.target.checked ? "OPERATIONAL_ONLY" : "REBUILD_STOCK")} 
                        className="mt-1" 
                      />
                      <div>
                        <div className="font-semibold text-sm">وضع أرصدة الإسمنت (تاريخي)</div>
                        <div className="text-xs text-slate-500">استيراد حركات المخزون دون التأثير على الرصيد الحالي الفعلي (affects_balance = false).</div>
                      </div>
                   </label>
                </div>
             </div>

             <div className="flex justify-between pt-8 border-t border-line">
              <button type="button" onClick={() => setStep("PREVIEW")} className="btn-ghost flex items-center gap-2">
                <ChevronRight size={18} /> رجوع
              </button>
              <button
                type="button"
                onClick={executeImport}
                disabled={isProcessing || errors.length > 0}
                className={cn(
                  "btn-accent flex items-center gap-2 px-12 py-3 text-lg",
                  (isProcessing || errors.length > 0) && "opacity-50 cursor-not-allowed bg-slate-300 hover:bg-slate-300 text-slate-500"
                )}
              >
                {isProcessing ? <Loader2 className="animate-spin" size={20} /> : <Database size={20} />} 
                {errors.length > 0 ? "يرجى إصلاح الأخطاء للاستيراد" : "بدء الاستيراد الفعلي"}
              </button>
            </div>
          </div>
        )}

        {step === "SUCCESS" && (
          <div className="py-12 flex flex-col items-center text-center space-y-6 animate-in zoom-in-95 duration-500">
             <div className="h-24 w-24 rounded-full bg-green-100 flex items-center justify-center text-green-600">
                <CheckCircle2 size={64} />
             </div>
             <div className="space-y-2">
                <h2 className="text-3xl font-black">تم الاستيراد بنجاح!</h2>
                <p className="text-slate-500">تم نقل كافة السجلات التاريخية إلى قاعدة البيانات الجديدة بنجاح.</p>
                {importSummary ? (
                  <div className="mx-auto grid max-w-xl grid-cols-2 gap-2 rounded-xl border border-green-200 bg-green-50/60 p-4 text-sm font-bold text-green-800">
                    <span>سائقون جدد: {importSummary.createdDrivers}</span>
                    <span>سيارات جديدة: {importSummary.createdVehicles}</span>
                    <span>عيارات جديدة: {importSummary.createdGrades}</span>
                    <span>زبائن جدد: {importSummary.createdCustomers}</span>
                  </div>
                ) : null}
             </div>
             <div className="flex gap-4 pt-6">
                <button type="button" onClick={() => window.location.reload()} className="btn-ghost border border-line">العودة للسجلات</button>
                <button type="button" onClick={() => window.location.reload()} className="btn-accent flex items-center gap-2"><History size={18} /> عرض سجل العمليات</button>
             </div>
          </div>
        )}
      </div>
    </div>
  );
}

const ORDER_FIELDS = {
  legacy_order_id: "رقم الطلبية القديم",
  customer_name: "اسم الزبون",
  order_date: "تاريخ الطلبية",
  requested_quantity_m3: "الكمية المطلوبة",
  ayar: "العيار",
  pump_type: "نوع الصب",
  project_name: "اسم المشروع",
  area: "المنطقة / العنوان",
  representative_name: "المندوب / المعتمد"
};

const TICKET_FIELDS = {
  legacy_ticket_no: "رقم الإيصال القديم",
  ticket_date: "تاريخ الإيصال",
  driver_name: "اسم السائق",
  vehicle_no: "رقم السيارة",
  delivered_quantity_m3: "الكمية المفرغة",
  distance_km: "المسافة مقطوعة",
  ayar: "العيار (للمطابقة)",
  customer_name: "اسم الزبون (للمطابقة)",
  project_name: "اسم المشروع (للمطابقة)",
  area: "المنطقة (للمطابقة)"
};

function FileUploader({ label, icon: Icon, file, onUpload, processing }: { 
  label: string; 
  icon: any; 
  file: File | null; 
  onUpload: (f: File) => void;
  processing: boolean;
}) {
  return (
    <div className={cn(
      "flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-10 transition-all",
      file ? "bg-green-50/30 border-green-200" : "bg-slate-50 border-slate-200 hover:border-accent hover:bg-blue-50/30"
    )}>
      <Icon size={48} className={cn("mb-4", file ? "text-green-500" : "text-slate-400")} />
      <div className="font-bold text-lg mb-1">{label}</div>
      <p className="text-xs text-slate-500 mb-6">اسحب الملف هنا أو اضغط للاختيار (.xlsx)</p>
      
      {file ? (
        <div className="flex items-center gap-2 bg-white border border-green-200 px-4 py-2 rounded-lg text-sm font-semibold text-green-700">
           <CheckCircle2 size={16} /> {file.name}
        </div>
      ) : (
        <label className="btn-white cursor-pointer flex items-center gap-2">
           <FileUp size={18} /> {processing ? "جاري المعالجة..." : "اختيار ملف"}
           <input type="file" className="hidden" accept=".xlsx" onChange={e => e.target.files?.[0] && onUpload(e.target.files[0])} />
        </label>
      )}
    </div>
  );
}

function MappingSection({ title, fields, columns, mapping, onChange }: {
  title: string;
  fields: Record<string, string>;
  columns: string[];
  mapping: Record<string, string>;
  onChange: (f: string, c: string) => void;
}) {
  return (
    <div className="space-y-4">
       <h3 className="font-black text-lg flex items-center gap-2 border-b border-line pb-2">
         <TableIcon size={20} className="text-accent" /> {title}
       </h3>
       <div className="space-y-3">
         {Object.entries(fields).map(([key, label]) => (
           <div key={key} className="flex items-center justify-between gap-4">
             <label className="text-sm font-semibold text-slate-700 shrink-0 w-32">{label}</label>
             <select 
               className="flex-1 rounded-md border-line text-sm py-1.5"
               value={(mapping as any)[key] || ""}
               onChange={e => onChange(key, e.target.value)}
             >
               <option value="">-- اختر العمود --</option>
               {columns.map(c => <option key={c} value={c}>{c}</option>)}
             </select>
           </div>
         ))}
       </div>
    </div>
  );
}

function StatCard({ title, count, subText, icon: Icon }: { title: string; count: number; subText: string; icon: any }) {
  return (
    <div className="bg-white border border-line rounded-xl p-5 shadow-sm">
       <div className="flex justify-between items-start mb-4">
          <div className="p-2 bg-slate-50 rounded-lg text-accent"><Icon size={20} /></div>
       </div>
       <div className="text-2xl font-black mb-1">{count.toLocaleString("en-US")}</div>
       <div className="text-sm font-bold text-slate-800">{title}</div>
       <div className="text-[11px] text-slate-500">{subText}</div>
    </div>
  );
}

function ImportStepIndicator({ currentStep }: { currentStep: ImportStep }) {
  const steps: { key: ImportStep; label: string }[] = [
    { key: "UPLOAD", label: "رفع الملفات" },
    { key: "MAPPING", label: "مطابقة الحقول" },
    { key: "PREVIEW", label: "معاينة البيانات" },
    { key: "DRY_RUN", label: "الفحص الذكي" },
    { key: "EXECUTE", label: "بدء الاستيراد" }
  ];

  const currentIdx = steps.findIndex(s => s.key === currentStep);
  const isFinalSuccess = currentStep === "SUCCESS";

  return (
    <div className="flex items-center gap-8 w-full">
       {steps.map((s, i) => {
         const isActive = s.key === currentStep;
         const isDone = i < currentIdx || isFinalSuccess;
         
         return (
           <div key={s.key} className="flex items-center gap-3">
              <div className={cn(
                "h-7 w-7 rounded-full flex items-center justify-center text-xs font-black transition-all",
                isActive ? "bg-accent text-white scale-110 shadow-lg" : 
                isDone ? "bg-green-500 text-white" : "bg-slate-200 text-slate-500"
              )}>
                 {isDone ? <CheckCircle2 size={16} /> : i + 1}
              </div>
              <span className={cn(
                "text-xs font-bold whitespace-nowrap",
                isActive ? "text-accent" : isDone ? "text-green-600" : "text-slate-400"
              )}>{s.label}</span>
              {i < steps.length - 1 && <div className="w-8 h-[2px] bg-slate-200" />}
           </div>
         );
       })}
    </div>
  );
}
