/**
 * The unified error type for the application.
 * Consolidating these allows for cleaner function signatures like:
 * Promise<Result<T, AppError>>
 */
export type AppError =
  | { name: "ValidationError"; message: string }
  | { name: "EventNotFoundError"; message: string }
  | { name: "UnauthorizedEventLifecycleError"; message: string }
  | { name: "UnauthorizedUserError"; message: string }
  | { name: "InvalidEventStateTransitionError"; message: string }
  | { name: "DatabaseError"; message: string };

/**
 * A private helper to generate factory functions.
 * This ensures every error object follows the AppError shape.
 */
const createError = (name: AppError["name"]) => 
  (message: string): AppError => ({
    name,
    message,
  });

// --- Exported Factory Functions ---

export const ValidationError = createError("ValidationError");
export const EventNotFoundError = createError("EventNotFoundError");
export const UnauthorizedEventLifecycleError = createError("UnauthorizedEventLifecycleError");
export const UnauthorizedUserError = createError("UnauthorizedUserError");
export const InvalidEventStateTransitionError = createError("InvalidEventStateTransitionError");
export const DatabaseError = createError("DatabaseError");