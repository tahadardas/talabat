import React from "react";
import { SmartCombobox, SmartSearchResult } from "./SmartCombobox";
import { useAuth } from "../../lib/auth";
import { invokeApi } from "../../lib/api";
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
    return invokeApi<SmartSearchResult[]>("search.mixtures", token || "", { query });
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