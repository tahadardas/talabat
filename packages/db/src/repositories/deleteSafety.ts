export interface DeleteBlocker {
  type: string;
  label: string;
  count: number;
  examples: string[];
}

export interface DeleteSafetyResult {
  canDelete: boolean;
  blockers: DeleteBlocker[];
}

export function buildDeleteSafetyResult(blockers: DeleteBlocker[]): DeleteSafetyResult {
  return {
    canDelete: blockers.length === 0,
    blockers
  };
}

export function formatBlockerMessage(defaultMessage: string, result: DeleteSafetyResult): string {
  if (result.canDelete) {
    return "";
  }

  const details = result.blockers
    .map((blocker) => {
      const examples = blocker.examples.length > 0 ? `: ${blocker.examples.join("، ")}` : "";
      return `${blocker.label} (${blocker.count})${examples}`;
    })
    .join(" | ");

  return details ? `${defaultMessage} ${details}` : defaultMessage;
}
