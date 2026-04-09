import type { Request, Response } from "express";
import type { ICommentService } from "./CommentService";
import type { IEventRepository } from "../events/Event";
import type { ILoggingService } from "../service/LoggingService";
import type { CommentError } from "./errors";

export interface ICommentController {
  listComments(res: Response, eventId: string): Promise<void>;
  postComment(req: Request, res: Response, eventId: string, userId: string): Promise<void>;
  deleteComment(
    req: Request,
    res: Response,
    commentId: string,
    eventId: string,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<void>;
}

class CommentController implements ICommentController {
  constructor(
    private readonly commentService: ICommentService,
    private readonly eventRepo: IEventRepository,
    private readonly logger: ILoggingService,
  ) {}

  async listComments(res: Response, eventId: string): Promise<void> {
    const result = await this.commentService.listComments(eventId);
    if (!result.ok) {
      const err = result.value as CommentError;
      const status = err.name === "EventNotFound" ? 404 : 500;
      res.status(status).render("partials/error", { message: err.message, layout: false });
      return;
    }
    res.render("comments/comment-list", { comments: result.value, eventId, layout: false });
  }

  async postComment(
    req: Request,
    res: Response,
    eventId: string,
    userId: string,
  ): Promise<void> {
    const content = typeof req.body.content === "string" ? req.body.content : "";
    this.logger.info(`POST /events/${eventId}/comments by user ${userId}`);

    const result = await this.commentService.postComment(eventId, userId, content);
    if (!result.ok) {
      const err = result.value as CommentError;
      res.status(400).render("partials/error", { message: err.message, layout: false });
      return;
    }

    // Re-render the full comment list so HTMX can swap it in.
    const listResult = await this.commentService.listComments(eventId);
    if (!listResult.ok) {
      res.status(500).render("partials/error", { message: "Could not reload comments.", layout: false });
      return;
    }
    res.render("comments/comment-list", { comments: listResult.value, eventId, layout: false });
  }

  async deleteComment(
    req: Request,
    res: Response,
    commentId: string,
    eventId: string,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<void> {
    this.logger.info(`DELETE comment ${commentId} by user ${requestingUserId}`);

    const event = await this.eventRepo.findById(eventId);
    const organizerId = event?.organizerId ?? "";

    const result = await this.commentService.deleteComment(
      commentId,
      requestingUserId,
      requestingUserRole,
      organizerId,
    );

    if (!result.ok) {
      const err = result.value as CommentError;
      const status = err.name === "CommentNotFound" ? 404 : 403;
      res.status(status).render("partials/error", { message: err.message, layout: false });
      return;
    }

    // Re-render the updated comment list.
    const listResult = await this.commentService.listComments(eventId);
    if (!listResult.ok) {
      res.status(500).render("partials/error", { message: "Could not reload comments.", layout: false });
      return;
    }
    res.render("comments/comment-list", { comments: listResult.value, eventId, layout: false });
  }
}

export function CreateCommentController(
  commentService: ICommentService,
  eventRepo: IEventRepository,
  logger: ILoggingService,
): ICommentController {
  return new CommentController(commentService, eventRepo, logger);
}
