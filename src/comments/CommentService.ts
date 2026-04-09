import { randomUUID } from "node:crypto";
import { Ok, Err, type Result } from "../lib/result";
import type { IEventRepository } from "../events/Event";
import type { IUserRepository } from "../auth/UserRepository";
import type { ICommentRepository } from "./CommentRepository";
import type { ICommentWithAuthor } from "./Comment";
import {
  EmptyContent,
  CommentNotFound,
  CommentEventNotFound,
  UnauthorizedDeletion,
  type CommentError,
} from "./errors";

export interface ICommentService {
  listComments(eventId: string): Promise<Result<ICommentWithAuthor[], CommentError>>;
  postComment(
    eventId: string,
    userId: string,
    content: string,
  ): Promise<Result<ICommentWithAuthor, CommentError>>;
  deleteComment(
    commentId: string,
    requestingUserId: string,
    requestingUserRole: string,
    eventOrganizerId: string,
  ): Promise<Result<boolean, CommentError>>;
}

class CommentService implements ICommentService {
  constructor(
    private readonly eventRepo: IEventRepository,
    private readonly commentRepo: ICommentRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  private async enrichComment(
    comment: { id: string; eventId: string; userId: string; content: string; createdAt: Date },
  ): Promise<ICommentWithAuthor> {
    const userResult = await this.userRepo.findById(comment.userId);
    const authorName =
      userResult.ok && userResult.value
        ? userResult.value.displayName
        : "Unknown User";
    return { ...comment, authorName };
  }

  async listComments(eventId: string): Promise<Result<ICommentWithAuthor[], CommentError>> {
    const event = await this.eventRepo.findById(eventId);
    if (!event) return Err(CommentEventNotFound(eventId));

    const comments = await this.commentRepo.findByEventId(eventId);
    const enriched = await Promise.all(comments.map((c) => this.enrichComment(c)));
    return Ok(enriched);
  }

  async postComment(
    eventId: string,
    userId: string,
    content: string,
  ): Promise<Result<ICommentWithAuthor, CommentError>> {
    // Validate content.
    if (!content.trim()) return Err(EmptyContent());

    // Verify event exists.
    const event = await this.eventRepo.findById(eventId);
    if (!event) return Err(CommentEventNotFound(eventId));

    const newComment = await this.commentRepo.create({
      id: randomUUID(),
      eventId,
      userId,
      content: content.trim(),
      createdAt: new Date(),
    });

    return Ok(await this.enrichComment(newComment));
  }

  async deleteComment(
    commentId: string,
    requestingUserId: string,
    requestingUserRole: string,
    eventOrganizerId: string,
  ): Promise<Result<boolean, CommentError>> {
    const comment = await this.commentRepo.findById(commentId);
    if (!comment) return Err(CommentNotFound(commentId));

    // Permission: author can delete their own comment; organizer can delete any
    // comment on their event; admin can delete any comment anywhere.
    const isAuthor = comment.userId === requestingUserId;
    const isOrganizer = requestingUserId === eventOrganizerId;
    const isAdmin = requestingUserRole === "admin";

    if (!isAuthor && !isOrganizer && !isAdmin) {
      return Err(UnauthorizedDeletion());
    }

    await this.commentRepo.delete(commentId);
    return Ok(true);
  }
}

export function CreateCommentService(
  eventRepo: IEventRepository,
  commentRepo: ICommentRepository,
  userRepo: IUserRepository,
): ICommentService {
  return new CommentService(eventRepo, commentRepo, userRepo);
}
