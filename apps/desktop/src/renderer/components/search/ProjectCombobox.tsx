import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";

interface ProjectComboboxProps {
  value?: string;
  displayValue?: string;
  customerId?: string;
  onChange: (id: string, name: string) => void;
  disabled?: boolean;
  allowCreate?: boolean;
  onCreateNew?: (name: string) => void;
  className?: string;
}

export function ProjectCombobox({
  value,
  displayValue,
  customerId,
  onChange,
  disabled,
  allowCreate = false,
  onCreateNew,
  className
}: ProjectComboboxProps) {
  const { token } = useAuth();

  const onSearch = async (query: string): Promise<SmartSearchResult[]> => {
    const response = await window.readyMixApi.invoke<SmartSearchResult[]>("search.projects", {
      token: token || "",
      data: { query, customerId }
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
      placeholder={customerId ? "ابحث عن مشروع..." : "اختر الزبون أولاً"}
      disabled={disabled || !customerId}
      allowCreate={allowCreate && !!customerId}
      onCreateNew={onCreateNew}
      emptyMessage="لا يوجد مشاريع لهذا الزبون بهذا الاسم"
      className={className}
    />
  );
}
