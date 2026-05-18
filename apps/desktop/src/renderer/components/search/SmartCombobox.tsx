import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { Loader2, Search, Plus, Check } from "lucide-react";
import { cn } from "../../lib/cn";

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
  
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchTimeout = useRef<any>(null);
  const lastValRef = useRef(value);

  const updateCoords = useCallback(() => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + window.scrollY,
        left: rect.left + window.scrollX,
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

    if (value !== lastValRef.current) {
      setQuery(displayValue || "");
      setLastSelectedLabel(displayValue || "");
      lastValRef.current = value;
    }
  }, [value, displayValue]);

  const handleSearch = useCallback(async (text: string) => {
    if (text.length < minChars) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const data = await onSearch(text);
      setResults(data);
    } catch (error) {
      console.error("Search failed:", error);
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  }, [onSearch, minChars]);

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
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
    if (onCreateNew && query) {
      onCreateNew(query);
      setIsOpen(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIsOpen(true);
      setSelectedIndex(prev => (prev < results.length - (allowCreate ? 0 : 1) ? prev + 1 : prev));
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
        } else if (allowCreate && query) {
          handleCreateNew();
        }
      } else if (selectedIndex < results.length) {
        const item = results[selectedIndex];
        if (item) selectItem(item);
      } else if (allowCreate && selectedIndex === results.length) {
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

  return (
    <div className={cn("relative w-full", className)} ref={containerRef}>
      <div className="relative group cursor-pointer" onClick={() => !disabled && setIsOpen(!isOpen)}>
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
          className={cn(
            "h-10 w-full rounded-lg border border-line bg-white pr-10 pl-10 text-sm outline-none transition-all",
            "focus:border-accent focus:ring-2 focus:ring-blue-100",
            disabled && "cursor-not-allowed bg-slate-50 opacity-60"
          )}
        />
        <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-300">
           <svg 
            className={cn("w-4 h-4 transition-transform duration-200", isOpen && "rotate-180")} 
            fill="none" 
            viewBox="0 0 24 24" 
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {isOpen && coords && createPortal(
        <div
          onMouseDown={(e) => e.preventDefault()}
          style={{
            position: "absolute",
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            width: `${coords.width}px`
          }}
          className="z-[9999] mt-1 overflow-hidden rounded-xl border border-line bg-white shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200"
          dir="rtl"
        >
          <div className="max-h-64 overflow-auto py-1">
            {isLoading && results.length === 0 && (
              <div className="px-4 py-3 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                <Loader2 size={16} className="animate-spin" />
                {loadingMessage}
              </div>
            )}

            {!isLoading && results.length === 0 && !allowCreate && (
              <div className="px-4 py-3 text-center text-sm text-slate-500">
                {emptyMessage}
              </div>
            )}

            {results.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectItem(item)}
                className={cn(
                  "flex w-full flex-col px-4 py-2 text-right transition-colors",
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

            {allowCreate && query.length >= minChars && (
              <button
                type="button"
                onClick={handleCreateNew}
                className={cn(
                  "flex w-full items-center gap-2 border-t border-slate-100 px-4 py-3 text-sm font-bold text-accent transition-colors",
                  selectedIndex === results.length ? "bg-blue-50" : "hover:bg-blue-50"
                )}
              >
                <Plus size={16} />
                <span>إضافة جديد: "{query}"</span>
              </button>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
