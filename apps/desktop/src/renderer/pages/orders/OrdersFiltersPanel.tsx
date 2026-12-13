import { useMemo } from "react";
import { ChevronDown, ChevronUp, Filter } from "lucide-react";
import { Button, Field, Input, Select } from "../../components/ui";
import { cn } from "../../lib/cn";
import type { BootstrapData } from "../../lib/types";

export interface OrdersFiltersPanelProps {
  orderSearch: string;
  setOrderSearch(val: string): void;
  filterPostingStatus: string;
  setFilterPostingStatus(val: string): void;
  filterCustomerId: string;
  setFilterCustomerId(val: string): void;
  filterProjectId: string;
  setFilterProjectId(val: string): void;
  filterPumpTypeId: string;
  setFilterPumpTypeId(val: string): void;
  filterMaterialKey: string;
  setFilterMaterialKey(val: string): void;
  bootstrapData: BootstrapData | undefined;
  clearFilters(): void;
  resultsCount: number;
  showFilters: boolean;
  setShowFilters(val: boolean): void;
}

export function OrdersFiltersPanel({
  orderSearch,
  setOrderSearch,
  filterPostingStatus,
  setFilterPostingStatus,
  filterCustomerId,
  setFilterCustomerId,
  filterProjectId,
  setFilterProjectId,
  filterPumpTypeId,
  setFilterPumpTypeId,
  filterMaterialKey,
  setFilterMaterialKey,
  bootstrapData,
  clearFilters,
  resultsCount,
  showFilters,
  setShowFilters
}: OrdersFiltersPanelProps): JSX.Element {
  const filterProjects = useMemo(() => {
    const projects = bootstrapData?.projects ?? [];
    if (!filterCustomerId) {
      return projects;
    }
    return projects.filter((project) => project.customerId === filterCustomerId);
  }, [bootstrapData?.projects, filterCustomerId]);

  return (
    <section className="section-panel overflow-hidden animate-fade-in">
      <button
        type="button"
        onClick={() => setShowFilters(!showFilters)}
        aria-expanded={showFilters}
        aria-controls="orders-filters-content"
        className="flex min-h-12 w-full cursor-pointer select-none items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-right transition-colors hover:bg-blue-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <div className="flex items-center gap-2">
          <Filter size={16} className="text-slate-500" />
          <h3 className="text-sm font-bold text-slate-800">أدوات البحث وتصفية الطلبيات</h3>
        </div>
        <span className="flex items-center gap-1.5 text-xs font-bold text-blue-700">
          <span>{showFilters ? "إخفاء الفلاتر" : "إظهار الفلاتر"}</span>
          {showFilters ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>

      {showFilters && (
        <div id="orders-filters-content" className={cn("max-h-[600px] p-4 opacity-100 transition-all duration-200 ease-out")}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <Field label="بحث داخل طلبيات اليوم">
              <Input
                value={orderSearch}
                onChange={(event) => setOrderSearch(event.target.value)}
                placeholder="رقم، زبون، مشروع، منطقة، عيار"
              />
            </Field>
            <Field label="الحالة">
              <Select value={filterPostingStatus} onChange={(event) => setFilterPostingStatus(event.target.value)}>
                <option value="">كل الحالات</option>
                <option value="DRAFT">غير مرحلة</option>
                <option value="POSTED">مرحلة</option>
                <option value="UNPOSTED">مفتوحة بعد إلغاء الترحيل</option>
                <option value="CLOSED">مغلقة</option>
                <option value="CANCELLED">ملغاة</option>
              </Select>
            </Field>
            <Field label="الزبون">
              <Select
                value={filterCustomerId}
                onChange={(event) => {
                  setFilterCustomerId(event.target.value);
                  setFilterProjectId("");
                }}
              >
                <option value="">كل الزبائن</option>
                {(bootstrapData?.customers ?? []).map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="المشروع">
              <Select value={filterProjectId} onChange={(event) => setFilterProjectId(event.target.value)}>
                <option value="">كل المشاريع</option>
                {filterProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="نوع الصب">
              <Select value={filterPumpTypeId} onChange={(event) => setFilterPumpTypeId(event.target.value)}>
                <option value="">كل الأنواع</option>
                {(bootstrapData?.pumpTypes ?? []).map((pumpType) => (
                  <option key={pumpType.id} value={pumpType.id}>
                    {pumpType.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="العيار/الخلطة">
              <Select value={filterMaterialKey} onChange={(event) => setFilterMaterialKey(event.target.value)}>
                <option value="">الكل</option>
                {(bootstrapData?.concreteGrades ?? []).map((grade) => (
                  <option key={grade.id} value={`grade:${grade.id}`}>
                    عيار {grade.name}
                  </option>
                ))}
                {(bootstrapData?.mixtures ?? []).map((mixture) => (
                  <option key={mixture.id} value={`mixture:${mixture.id}`}>
                    خلطة {mixture.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
            <div className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-700">{resultsCount} نتيجة معروضة</div>
            <Button type="button" variant="secondary" onClick={clearFilters}>
              مسح الفلاتر
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
