export interface IComment {
  id: string;
  eventId: string;
  userId: string;       // author's userId
  content: string;
  createdAt: Date;
}

// A comment enriched with the author's display name — used for the view.
export interface ICommentWithAuthor {
  id: string;
  eventId: string;
  userId: string;
  authorName: string;
  content: string;
  createdAt: Date;
}
