import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";

interface CustomerComboboxProps {
  value?: string;
  displayValue?: string;
  onChange: (id: string, name: string) => void;
  disabled?: boolean;
  allowCreate?: boolean;
  onCreateNew?: (name: string) => void;
  className?: string;
}

export function CustomerCombobox({
  value,
  displayValue,
  onChange,
  disabled,
  allowCreate = false,
  onCreateNew,
  className
}: CustomerComboboxProps) {
  const { token } = useAuth();

  const onSearch = async (query: string): Promise<SmartSearchResult[]> => {
    const response = await window.readyMixApi.invoke<SmartSearchResult[]>("search.customers", {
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
      onChange={(id, item) => onChange(id, item?.label || "")}
      onSearch={onSearch}
      placeholder="ابحث عن زبون..."
      disabled={disabled}
      allowCreate={allowCreate}
      onCreateNew={onCreateNew}
      emptyMessage="لا يوجد زبائن بهذا الاسم"
      className={className}
    />
  );
}
