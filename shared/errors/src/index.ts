export type ErrorField = { field: string; code: string };

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly errors: ErrorField[] = [],
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(errors: ErrorField[], message = "Validation failed") {
    super(message, "VALIDATION_FAILED", 422, errors);
  }
}
export class UnauthorizedError extends AppError {
  constructor(message = "Unauthorized") { super(message, "UNAUTHORIZED", 401); }
}
export class ForbiddenError extends AppError {
  constructor(message = "Forbidden") { super(message, "FORBIDDEN", 403); }
}
export class NotFoundError extends AppError {
  constructor(message = "Not found") { super(message, "NOT_FOUND", 404); }
}
export class ConflictError extends AppError {
  constructor(message = "Conflict") { super(message, "CONFLICT", 409); }
}
