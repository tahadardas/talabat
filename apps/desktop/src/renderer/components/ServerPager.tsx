export function ServerPager({
  page,
  pageSize,
  totalCount,
  onPageChange
}: {
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange(page: number): void;
}): JSX.Element {
  const pageCount = Math.max(1, Math.ceil(totalCount / Math.max(pageSize, 1)));
  const start = totalCount === 0 ? 0 : page * pageSize + 1;
  const end = Math.min((page + 1) * pageSize, totalCount);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-slate-600">
      <span>
        عرض {start}–{end} من {totalCount}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 0}
          className="min-h-8 rounded-lg border border-slate-200 bg-white px-3 py-1 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          السابق
        </button>
        <span>
          صفحة {Math.min(page + 1, pageCount)} من {pageCount}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page + 1 >= pageCount}
          className="min-h-8 rounded-lg border border-slate-200 bg-white px-3 py-1 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          التالي
        </button>
      </div>
    </div>
  );
}
