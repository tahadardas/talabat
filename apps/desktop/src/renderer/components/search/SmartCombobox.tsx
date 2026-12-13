import React, { useState, useEffect, useRef, useCallback, useId } from "react";
import { createPortal } from "react-dom";
import { Loader2, Search, Plus, Check } from "lucide-react";
import { cn } from "../../lib/cn";
import { normalizeQuickCreateQuery } from "../../lib/uiLogic";

export interface SmartSearchResult {
  id: string;
  label: string;
  description?: string;
  score?: number;
  metadata?: Record<string, any>;
}

interface SmartComboboxProps<T extends SmartSearchResult> {
  value?: string;
  onChange: (id: string, item?: T) => void;
  onSearch: (query: string) => Promise<T[]>;
  getOptionLabel?: (item: T) => string;
  getOptionDescription?: (item: T) => string;
  placeholder?: string;
  minChars?: number;
  disabled?: boolean;
  allowCreate?: boolean;
  onCreateNew?: (query: string) => void;
  emptyMessage?: string;
  loadingMessage?: string;
  className?: string;
  displayValue?: string;
}

export function SmartCombobox<T extends SmartSearchResult>({
  value,
  onChange,
  onSearch,
  placeholder = "ابحث...",
  minChars = 0,
  disabled = false,
  allowCreate = false,
  onCreateNew,
  emptyMessage = "لا توجد نتائج",
  loadingMessage = "جاري البحث...",
  className,
  displayValue = ""
}: SmartComboboxProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState(displayValue);
  const [results, setResults] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [lastSelectedLabel, setLastSelectedLabel] = useState(displayValue);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number } | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const listboxId = useId();
  
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchTimeout = useRef<any>(null);
  const lastValRef = useRef(value);
  const requestSequence = useRef(0);

  const updateCoords = useCallback(() => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom,
        left: rect.left,
        width: rect.width
      });
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      updateCoords();
      window.addEventListener("resize", updateCoords);
      window.addEventListener("scroll", updateCoords, true);
    }
    return () => {
      window.removeEventListener("resize", updateCoords);
      window.removeEventListener("scroll", updateCoords, true);
    };
  }, [isOpen, updateCoords]);

  useEffect(() => {
    if (!value) {
      setQuery("");
      setLastSelectedLabel("");
      lastValRef.current = value;
      return;
    }

    if (value !== lastValRef.current || (displayValue && displayValue !== lastSelectedLabel)) {
      setQuery(displayValue || "");
      setLastSelectedLabel(displayValue || "");
      lastValRef.current = value;
    }
  }, [value, displayValue]);

  const handleSearch = useCallback(async (text: string) => {
    if (text.length < minChars) {
      setResults([]);
      setIsLoading(false);
      setSearchError(null);
      return;
    }

    const requestId = ++requestSequence.current;
    setIsLoading(true);
    setSearchError(null);
    try {
      const data = await onSearch(text);
      if (requestId !== requestSequence.current) return;
      setResults(data);
    } catch (error) {
      if (requestId !== requestSequence.current) return;
      setSearchError((error as Error).message || "فشل البحث");
      setResults([]);
    } finally {
      if (requestId === requestSequence.current) {
        setIsLoading(false);
      }
    }
  }, [onSearch, minChars]);

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    if (value) {
      lastValRef.current = undefined;
      setLastSelectedLabel("");
      onChange("", undefined);
    }
    setQuery(text);
    setIsOpen(true);
    setSelectedIndex(-1);

    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    
    searchTimeout.current = setTimeout(() => {
      handleSearch(text);
    }, 250);
  };

  const selectItem = (item: T) => {
    setQuery(item.label);
    setLastSelectedLabel(item.label);
    setResults([]);
    setIsOpen(false);
    lastValRef.current = item.id;
    onChange(item.id, item);
  };

  const handleCreateNew = () => {
    const normalizedQuery = normalizeQuickCreateQuery(query, minChars);
    if (!onCreateNew || !allowCreate || !normalizedQuery) return;
    setIsOpen(false);
    setResults([]);
    setSelectedIndex(-1);
    onCreateNew(normalizedQuery);
  };

  const normalizedCreateQuery = normalizeQuickCreateQuery(query, minChars);
  const canCreate = Boolean(
    allowCreate &&
    normalizedCreateQuery &&
    !results.some((result) => result.label.trim().toLocaleLowerCase("ar") === normalizedCreateQuery.toLocaleLowerCase("ar"))
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIsOpen(true);
      const itemCount = results.length + (canCreate ? 1 : 0);
      setSelectedIndex((previous) => Math.min(previous + 1, itemCount - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(prev => (prev > -1 ? prev - 1 : prev));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (selectedIndex === -1) {
        // If nothing selected but exact match exists, select it
        const exactMatch = results.find(r => r.label === query);
        if (exactMatch) {
          selectItem(exactMatch);
        } else if (canCreate) {
          handleCreateNew();
        }
      } else if (selectedIndex < results.length) {
        const item = results[selectedIndex];
        if (item) selectItem(item);
      } else if (canCreate && selectedIndex === results.length) {
        handleCreateNew();
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setQuery(lastSelectedLabel);
    }
  };

  const onBlur = () => {
    // Small delay to allow clicking on results
    setTimeout(() => {
      if (!containerRef.current?.contains(document.activeElement)) {
        setIsOpen(false);
        if (!value) {
          // setQuery("");
        } else {
          setQuery(lastSelectedLabel);
        }
      }
    }, 200);
  };

  const onFocus = () => {
    if (!disabled) {
      setIsOpen(true);
      if (results.length === 0 || query === "") {
        handleSearch(query);
      }
    }
  };

  useEffect(() => {
    return () => {
      if (searchTimeout.current) clearTimeout(searchTimeout.current);
    };
  }, []);

  return (
    <div className={cn("relative w-full", className)} ref={containerRef}>
      <div className="group relative">
        <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-slate-400 group-focus-within:text-accent">
          {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
        </div>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={onInputChange}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
          onFocus={onFocus}
          onClick={(e) => {
            e.stopPropagation();
            if (!isOpen) {
              setIsOpen(true);
              if (results.length === 0 || query === "") {
                handleSearch(query);
              }
            }
          }}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          aria-activedescendant={selectedIndex >= 0 && selectedIndex < results.length ? `${listboxId}-option-${selectedIndex}` : undefined}
          className={cn(
            "min-h-10 w-full rounded-lg border border-slate-300 bg-white pr-10 pl-10 text-sm text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow]",
            "placeholder:text-slate-400 hover:border-slate-400 focus:border-accent focus:ring-2 focus:ring-blue-100",
            disabled && "cursor-not-allowed bg-slate-50 opacity-60"
          )}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={isOpen ? "إغلاق الخيارات" : "فتح الخيارات"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setIsOpen((current) => !current);
            if (!isOpen && (results.length === 0 || query === "")) void handleSearch(query);
            inputRef.current?.focus();
          }}
          className="absolute inset-y-0 left-0 flex w-10 items-center justify-center rounded-l-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none"
        >
           <svg 
            className={cn("w-4 h-4 transition-transform duration-200", isOpen && "rotate-180")} 
            fill="none" 
            viewBox="0 0 24 24" 
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </div>

      {isOpen && coords && createPortal(
        <div
          onMouseDown={(e) => e.preventDefault()}
          style={{
            position: "fixed",
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            width: `${coords.width}px`
          }}
          id={listboxId}
          role="listbox"
          className="z-[1200] mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_18px_50px_-16px_rgba(15,23,42,0.35)] animate-in fade-in slide-in-from-top-2 duration-150"
          dir="rtl"
        >
          <div className="max-h-64 overflow-auto py-1">
            {isLoading && results.length === 0 && (
              <div className="px-4 py-3 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                <Loader2 size={16} className="animate-spin" />
                {loadingMessage}
              </div>
            )}

            {!isLoading && results.length === 0 && !allowCreate && !searchError && (
              <div className="px-4 py-3 text-center text-sm text-slate-500">
                {emptyMessage}
              </div>
            )}

            {!isLoading && searchError && (
              <div className="px-4 py-3 text-center text-sm text-red-600">
                {searchError}
              </div>
            )}

            {results.map((item, index) => (
              <button
                key={item.id}
                id={`${listboxId}-option-${index}`}
                type="button"
                role="option"
                aria-selected={value === item.id}
                onClick={() => selectItem(item)}
                onMouseEnter={() => setSelectedIndex(index)}
                className={cn(
                  "flex min-h-11 w-full flex-col justify-center px-4 py-2 text-right transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                  selectedIndex === index ? "bg-blue-50 text-accent" : "hover:bg-slate-50 text-ink"
                )}
              >
                <div className="flex items-center justify-between w-full">
                   <span className="font-bold">{item.label}</span>
                   {value === item.id && <Check size={14} className="text-accent" />}
                </div>
                {item.description && (
                  <span className="text-xs text-slate-500 mt-0.5">{item.description}</span>
                )}
              </button>
            ))}

            {canCreate && normalizedCreateQuery && (
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  handleCreateNew();
                }}
                className={cn(
                  "flex min-h-12 w-full items-center gap-2 border-t border-blue-100 bg-blue-50/50 px-4 py-3 text-sm font-extrabold text-accent transition-colors hover:bg-blue-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                  selectedIndex === results.length ? "bg-blue-50" : "hover:bg-blue-50"
                )}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-white"><Plus size={16} /></span>
                <span>إضافة «{normalizedCreateQuery}» كسجل جديد</span>
              </button>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
