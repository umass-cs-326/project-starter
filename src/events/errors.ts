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
  | { name: "InvalidFilterError"; message: string }
  | { name: "DatabaseError"; message: string };

export type EventError = Extract<AppError, { name: "ValidationError" }>;

export type EventLifecycleError = Extract<
  AppError,
  | { name: "EventNotFoundError" }
  | { name: "UnauthorizedEventLifecycleError" }
  | { name: "InvalidEventStateTransitionError" }
>;

export type EventDetailError =
  | { name: "EventNotFoundError"; message: string }
  | { name: "UnauthorizedEventLifecycleError"; message: string }
  | { name: "DatabaseError"; message: string };

/**
 * A private helper to generate factory functions.
 * This ensures every error object follows the AppError shape.
 */
const createError =
  <TName extends AppError["name"]>(name: TName) =>
  (message: string): Extract<AppError, { name: TName }> => ({
    name,
    message,
  } as Extract<AppError, { name: TName }>);

  /**
 * Narrows an AppError to the EventNotFoundError variant.
 * For handling 404 cases in controller or middleware layers.
 */

  export function isEventNotFoundError(
  error: AppError,
): error is { name: "EventNotFoundError"; message: string } {
  return error.name === "EventNotFoundError";
}

// --- Exported Factory Functions ---

export const ValidationError = createError("ValidationError");
export const EventNotFoundError = createError("EventNotFoundError");
export const UnauthorizedEventLifecycleError = createError("UnauthorizedEventLifecycleError");
export const UnauthorizedUserError = createError("UnauthorizedUserError");
export const InvalidEventStateTransitionError = createError("InvalidEventStateTransitionError");
export const InvalidFilterError = createError("InvalidFilterError");
export const DatabaseError = createError("DatabaseError");
