export type RsvpError =
  | { name: "RsvpNotFoundError"; message: string }
  | { name: "UnauthorizedRsvpError"; message: string }
  | { name: "InvalidRsvpStateError"; message: string };

export const RsvpNotFoundError = (message: string): RsvpError => ({
  name: "RsvpNotFoundError",
  message,
});

export const UnauthorizedRsvpError = (message: string): RsvpError => ({
  name: "UnauthorizedRsvpError",
  message,
});

export const InvalidRsvpStateError = (message: string): RsvpError => ({
  name: "InvalidRsvpStateError",
  message,
});
