import { CreateAdminUserService } from "./auth/AdminUserService";
import { CreateAuthController } from "./auth/AuthController";
import { CreateAuthService } from "./auth/AuthService";
import { CreateInMemoryUserRepository } from "./auth/InMemoryUserRepository";
import { CreatePasswordHasher } from "./auth/PasswordHasher";
import { CreateApp } from "./app";
import type { IApp } from "./contracts";
import { CreateLoggingService } from "./service/LoggingService";
import type { ILoggingService } from "./service/LoggingService";

// Feature 12 — Attendee List
import { CreateInMemoryEventRepository } from "./events/InMemoryEventRepository";
import { CreateInMemoryRsvpRepository } from "./rsvp/InMemoryRsvpRepository";
import { CreateAttendeeListService } from "./rsvp/AttendeeListService";
import { CreateAttendeeListController } from "./rsvp/AttendeeListController";

// Feature 13 — Comments
import { CreateInMemoryCommentRepository } from "./comments/InMemoryCommentRepository";
import { CreateCommentService } from "./comments/CommentService";
import { CreateCommentController } from "./comments/CommentController";

export function createComposedApp(logger?: ILoggingService): IApp {
  const resolvedLogger = logger ?? CreateLoggingService();

  // ── Authentication & authorization ──────────────────────────────
  const authUsers = CreateInMemoryUserRepository();
  const passwordHasher = CreatePasswordHasher();
  const authService = CreateAuthService(authUsers, passwordHasher);
  const adminUserService = CreateAdminUserService(authUsers, passwordHasher);
  const authController = CreateAuthController(authService, adminUserService, resolvedLogger);

  // ── Shared repositories ─────────────────────────────────────────
  const eventRepo = CreateInMemoryEventRepository();

  // ── Feature 12: Attendee List ───────────────────────────────────
  const rsvpRepo = CreateInMemoryRsvpRepository();
  const attendeeListService = CreateAttendeeListService(eventRepo, rsvpRepo, authUsers);
  const attendeeListController = CreateAttendeeListController(attendeeListService, resolvedLogger);

  // ── Feature 13: Comments ────────────────────────────────────────
  const commentRepo = CreateInMemoryCommentRepository();
  const commentService = CreateCommentService(eventRepo, commentRepo, authUsers);
  const commentController = CreateCommentController(commentService, eventRepo, resolvedLogger);

  return CreateApp(authController, resolvedLogger, attendeeListController, commentController, eventRepo);
}
