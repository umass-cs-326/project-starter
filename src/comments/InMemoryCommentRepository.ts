import type { IComment } from "./Comment";
import type { ICommentRepository } from "./CommentRepository";

// Seed comments so the comment thread has content during development.
const SEED_COMMENTS: IComment[] = [
  {
    id: "comment-1",
    eventId: "event-1",
    userId: "user-reader",
    content: "Looking forward to this! Will there be food?",
    createdAt: new Date("2026-04-02T10:00:00Z"),
  },
  {
    id: "comment-2",
    eventId: "event-1",
    userId: "user-admin",
    content: "Yes, we will have snacks available throughout the day.",
    createdAt: new Date("2026-04-02T11:30:00Z"),
  },
  {
    id: "comment-3",
    eventId: "event-2",
    userId: "user-staff",
    content: "Is parking available nearby?",
    createdAt: new Date("2026-04-04T13:00:00Z"),
  },
];

class InMemoryCommentRepository implements ICommentRepository {
  constructor(private readonly comments: IComment[]) {}

  async findByEventId(eventId: string): Promise<IComment[]> {
    return this.comments
      .filter((c) => c.eventId === eventId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async findById(id: string): Promise<IComment | null> {
    return this.comments.find((c) => c.id === id) ?? null;
  }

  async create(comment: IComment): Promise<IComment> {
    this.comments.push(comment);
    return comment;
  }

  async delete(id: string): Promise<boolean> {
    const index = this.comments.findIndex((c) => c.id === id);
    if (index === -1) return false;
    this.comments.splice(index, 1);
    return true;
  }
}

export function CreateInMemoryCommentRepository(): ICommentRepository {
  return new InMemoryCommentRepository([...SEED_COMMENTS]);
}
