import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";
import { invokeApi } from "../../lib/api";

interface DelegateComboboxProps {
  value?: string;
  displayValue?: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  className?: string;
}

export function DelegateCombobox({
  value,
  displayValue,
  onChange,
  disabled,
  className
}: DelegateComboboxProps) {
  const { token } = useAuth();

  const onSearch = async (query: string): Promise<SmartSearchResult[]> => {
    return invokeApi<SmartSearchResult[]>("search.delegates", token || "", { query });
  };

  return (
    <SmartCombobox
      value={value}
      displayValue={displayValue}
      onChange={(id) => onChange(id)}
      onSearch={onSearch}
      placeholder="ابحث عن معتمد..."
      disabled={disabled}
      emptyMessage="لا يوجد معتمد بهذا الاسم"
      className={className}
    />
  );
}
