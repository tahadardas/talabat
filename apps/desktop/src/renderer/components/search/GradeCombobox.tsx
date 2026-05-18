import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";

interface GradeComboboxProps {
  value?: string;
  displayValue?: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  className?: string;
}

export function GradeCombobox({
  value,
  displayValue,
  onChange,
  disabled,
  className
}: GradeComboboxProps) {
  const { token } = useAuth();

  const onSearch = async (query: string): Promise<SmartSearchResult[]> => {
    // Note: If we don't have a specific search endpoint for grades, we can filter from bootstrap or add one.
    // Given the task, I added general search in appService.
    const response = await window.readyMixApi.invoke<SmartSearchResult[]>("search.grades", {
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
      placeholder="ابحث عن عيار..."
      disabled={disabled}
      emptyMessage="لا يوجد عيار بهذا الاسم"
      className={className}
    />
  );
}
