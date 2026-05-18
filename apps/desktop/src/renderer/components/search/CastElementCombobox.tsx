import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";

interface CastElementComboboxProps {
  value?: string;
  displayValue?: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  className?: string;
}

export function CastElementCombobox({
  value,
  displayValue,
  onChange,
  disabled,
  className
}: CastElementComboboxProps) {
  const { token } = useAuth();

  const onSearch = async (query: string): Promise<SmartSearchResult[]> => {
    const response = await window.readyMixApi.invoke<SmartSearchResult[]>("search.castElements", {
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
      placeholder="ابحث عن عنصر مصبوب..."
      disabled={disabled}
      emptyMessage="لا يوجد عنصر بهذا الاسم"
      className={className}
    />
  );
}
