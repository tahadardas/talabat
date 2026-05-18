import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";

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
    const response = await window.readyMixApi.invoke<SmartSearchResult[]>("search.delegates", {
      token: token || "",
      data: { query }
    });

    if (response.ok) {
      return response.data;
    }
    return [];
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
