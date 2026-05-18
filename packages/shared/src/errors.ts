export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  public constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function assertBusinessRule(condition: boolean, code: string, message: string): asserts condition {
  if (!condition) {
    throw new AppError(code, message);
  }
}
