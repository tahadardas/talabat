export type TemplateVariables = Record<string, string | number | null | undefined>;

const tokenExpression = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function renderTemplate(content: string, variables: TemplateVariables): string {
  return content.replace(tokenExpression, (_token, key: string) => escapeHtml(String(variables[key] ?? "")));
}
