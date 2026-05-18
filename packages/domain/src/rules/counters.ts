import { assertBusinessRule } from "@ready-mix/shared";
import type { DocumentCounter } from "../types/core";

export function allocateDocumentNumber(counter: DocumentCounter): { documentNo: number; nextCounterValue: number } {
  assertBusinessRule(counter.nextValue > 0, "COUNTER_INVALID", "Document counter must start from a positive number.");
  return {
    documentNo: counter.nextValue,
    nextCounterValue: counter.nextValue + 1
  };
}
