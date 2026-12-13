import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";
import { invokeApi } from "../../lib/api";

interface PumpTypeComboboxProps {
  value?: string;
  displayValue?: string;
  onChange: (id: string, name: string) => void;
  disabled?: boolean;
  className?: string;
}

export function PumpTypeCombobox({
  value,
  displayValue,
  onChange,
  disabled,
  className
}: PumpTypeComboboxProps) {
  const { token } = useAuth();

  const onSearch = async (query: string): Promise<SmartSearchResult[]> => {
    return invokeApi<SmartSearchResult[]>("search.pumpTypes", token || "", { query });
  };

  return (
    <SmartCombobox
      value={value}
      displayValue={displayValue}
      onChange={(id, item) => onChange(id, item?.label || "")}
      onSearch={onSearch}
      placeholder="ابحث عن نوع صب..."
      disabled={disabled}
      emptyMessage="لا يوجد نوع صب بهذا الاسم"
      className={className}
    />
  );
}
