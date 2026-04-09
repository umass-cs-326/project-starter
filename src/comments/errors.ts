export type CommentError =
  | { name: "EmptyContent"; message: string }
  | { name: "CommentNotFound"; message: string }
  | { name: "EventNotFound"; message: string }
  | { name: "UnauthorizedDeletion"; message: string };

export const EmptyContent = (): CommentError => ({
  name: "EmptyContent",
  message: "Comment cannot be empty.",
});

export const CommentNotFound = (commentId: string): CommentError => ({
  name: "CommentNotFound",
  message: `Comment '${commentId}' was not found.`,
});

export const CommentEventNotFound = (eventId: string): CommentError => ({
  name: "EventNotFound",
  message: `Event '${eventId}' was not found.`,
});

export const UnauthorizedDeletion = (): CommentError => ({
  name: "UnauthorizedDeletion",
  message: "You do not have permission to delete this comment.",
});
