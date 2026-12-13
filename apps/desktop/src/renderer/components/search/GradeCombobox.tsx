import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";
import { invokeApi } from "../../lib/api";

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
    return invokeApi<SmartSearchResult[]>("search.grades", token || "", { query });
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
