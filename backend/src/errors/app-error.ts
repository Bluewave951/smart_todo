export interface ErrorDetail {
  field: string;
  message: string;
}

/** Known, client-facing error. Anything else becomes 500 INTERNAL_ERROR. */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ErrorDetail[] | undefined;

  constructor(status: number, code: string, message: string, details?: ErrorDetail[]) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static validation(details: ErrorDetail[]): AppError {
    return new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', details);
  }

  static taskNotFound(id: number): AppError {
    return new AppError(404, 'TASK_NOT_FOUND', `Task with id ${id} not found`);
  }

  static categoryNotFound(id: number): AppError {
    return new AppError(404, 'CATEGORY_NOT_FOUND', `Category with id ${id} not found`);
  }

  /** Task body referenced a categoryId that does not exist. */
  static unknownCategory(): AppError {
    return AppError.validation([{ field: 'categoryId', message: 'categoryId does not exist' }]);
  }

  static categoryNameTaken(): AppError {
    return new AppError(409, 'CATEGORY_NAME_TAKEN', 'A category with this name already exists');
  }
}
