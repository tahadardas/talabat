import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";
import type { Mixture } from "../../lib/types";

interface MixtureComboboxProps {
  value?: string;
  displayValue?: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  className?: string;
}

export function MixtureCombobox({
  value,
  displayValue,
  onChange,
  disabled,
  className
}: MixtureComboboxProps) {
  const { token } = useAuth();

  const onSearch = async (query: string): Promise<SmartSearchResult[]> => {
    // Note: If we don't have a specific search endpoint for mixtures, we can filter from bootstrap or add one.
    // Given the task, I added general search in appService.
    const response = await window.readyMixApi.invoke<SmartSearchResult[]>("search.mixtures", {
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
      placeholder="ابحث عن خلطة..."
      disabled={disabled}
      emptyMessage="لا يوجد خلطة بهذا الاسم"
      className={className}
    />
  );
}