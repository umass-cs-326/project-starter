import type { IComment } from "./Comment";

export interface ICommentRepository {
  findByEventId(eventId: string): Promise<IComment[]>;
  findById(id: string): Promise<IComment | null>;
  create(comment: IComment): Promise<IComment>;
  delete(id: string): Promise<boolean>;
}
