import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";

interface VehicleComboboxProps {
  value?: string;
  displayValue?: string;
  onChange: (id: string, metadata?: any) => void;
  disabled?: boolean;
}

export function VehicleCombobox({
  value,
  displayValue,
  onChange,
  disabled
}: VehicleComboboxProps) {
  const { token } = useAuth();

  const onSearch = async (query: string): Promise<SmartSearchResult[]> => {
    const response = await window.readyMixApi.invoke<SmartSearchResult[]>("search.vehicles", {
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
      onChange={(id, item) => onChange(id, item?.metadata)}
      onSearch={onSearch}
      placeholder="رقم السيارة أو اللوحة..."
      disabled={disabled}
      emptyMessage="لا يوجد سيارة بهذا الرقم"
    />
  );
}
