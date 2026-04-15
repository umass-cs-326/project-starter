export type EventError =
  | { name: "ValidationError"; message: string };

export type EventLifecycleError =
  | { name: "EventNotFoundError"; message: string }
  | { name: "UnauthorizedEventLifecycleError"; message: string }
  | { name: "InvalidEventStateTransitionError"; message: string };

export const ValidationError = (message: string): EventError => ({
  name: "ValidationError",
  message,
});

export const EventNotFoundError = (message: string): EventLifecycleError => ({
  name: "EventNotFoundError",
  message,
});

export const UnauthorizedEventLifecycleError = (
  message: string,
): EventLifecycleError => ({
  name: "UnauthorizedEventLifecycleError",
  message,
});

export const InvalidEventStateTransitionError = (
  message: string,
): EventLifecycleError => ({
  name: "InvalidEventStateTransitionError",
  message,
});
