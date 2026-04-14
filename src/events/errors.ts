export type EventError =
  | { name: "ValidationError"; message: string };

export const ValidationError = (message: string): EventError => ({
  name: "ValidationError",
  message,
});
