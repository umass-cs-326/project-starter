import path from "node:path";
import express, { Request, RequestHandler, Response } from "express";
import session from "express-session";
import Layouts from "express-ejs-layouts";
import { IAuthController } from "./auth/AuthController";
import {
  AuthenticationRequired,
  AuthorizationRequired,
} from "./auth/errors";
import type { UserRole } from "./auth/User";
import { IApp } from "./contracts";
import {
  getAuthenticatedUser,
  isAuthenticatedSession,
  AppSessionStore,
  recordPageView,
  touchAppSession,
} from "./session/AppSession";
import { ILoggingService } from "./service/LoggingService";
import type { IAttendeeListController } from "./rsvp/AttendeeListController";
import type { ICommentController } from "./comments/CommentController";
import type { IEventRepository } from "./events/Event";

type AsyncRequestHandler = RequestHandler;

function asyncHandler(fn: AsyncRequestHandler) {
  return function wrapped(req: Request, res: Response, next: (value?: unknown) => void) {
    return Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function sessionStore(req: Request): AppSessionStore {
  return req.session as AppSessionStore;
}

class ExpressApp implements IApp {
  private readonly app: express.Express;

  constructor(
    private readonly authController: IAuthController,
    private readonly logger: ILoggingService,
    private readonly attendeeListController: IAttendeeListController,
    private readonly commentController: ICommentController,
    private readonly eventRepo: IEventRepository,
  ) {
    this.app = express();
    this.registerMiddleware();
    this.registerTemplating();
    this.registerRoutes();
  }

  private registerMiddleware(): void {
    // Serve static files from src/static (create this directory to add your own assets)
    this.app.use(express.static(path.join(process.cwd(), "src/static")));
    this.app.use(
      session({
        name: "app.sid",
        secret: process.env.SESSION_SECRET ?? "project-starter-demo-secret",
        resave: false,
        saveUninitialized: false,
        cookie: {
          httpOnly: true,
          sameSite: "lax",
        },
      }),
    );
    this.app.use(Layouts);
    this.app.use(express.urlencoded({ extended: true }));
  }

  private registerTemplating(): void {
    this.app.set("view engine", "ejs");
    this.app.set("views", path.join(process.cwd(), "src/views"));
    this.app.set("layout", "layouts/base");
  }

  private isHtmxRequest(req: Request): boolean {
    return req.get("HX-Request") === "true";
  }

  /**
   * Middleware helper: returns true if the request is from an authenticated user.
   * If the user is not authenticated, it handles the response (redirect or 401).
   */
  private requireAuthenticated(req: Request, res: Response): boolean {
    const store = sessionStore(req);
    touchAppSession(store);

    if (getAuthenticatedUser(store)) {
      return true;
    }

    this.logger.warn("Blocked unauthenticated request to a protected route");
    if (this.isHtmxRequest(req) || req.method !== "GET") {
      res.status(401).render("partials/error", {
        message: AuthenticationRequired("Please log in to continue.").message,
        layout: false,
      });
      return false;
    }

    res.redirect("/login");
    return false;
  }

  /**
   * Middleware helper: returns true if the authenticated user has one of the
   * allowed roles. Calls requireAuthenticated first, so unauthenticated
   * requests are handled automatically.
   */
  private requireRole(
    req: Request,
    res: Response,
    allowedRoles: UserRole[],
    message: string,
  ): boolean {
    if (!this.requireAuthenticated(req, res)) {
      return false;
    }

    const currentUser = getAuthenticatedUser(sessionStore(req));
    if (currentUser && allowedRoles.includes(currentUser.role)) {
      return true;
    }

    this.logger.warn(
      `Blocked unauthorized request for role ${currentUser?.role ?? "unknown"}`,
    );
    res.status(403).render("partials/error", {
      message: AuthorizationRequired(message).message,
      layout: false,
    });
    return false;
  }

  private registerRoutes(): void {
    // ── Public routes ────────────────────────────────────────────────

    this.app.get(
      "/",
      asyncHandler(async (req, res) => {
        this.logger.info("GET /");
        const store = sessionStore(req);
        res.redirect(isAuthenticatedSession(store) ? "/home" : "/login");
      }),
    );

    this.app.get(
      "/login",
      asyncHandler(async (req, res) => {
        const store = sessionStore(req);
        const browserSession = recordPageView(store);

        if (getAuthenticatedUser(store)) {
          res.redirect("/home");
          return;
        }

        await this.authController.showLogin(res, browserSession);
      }),
    );

    this.app.post(
      "/login",
      asyncHandler(async (req, res) => {
        const email = typeof req.body.email === "string" ? req.body.email : "";
        const password = typeof req.body.password === "string" ? req.body.password : "";
        await this.authController.loginFromForm(res, email, password, sessionStore(req));
      }),
    );

    this.app.post(
      "/logout",
      asyncHandler(async (req, res) => {
        await this.authController.logoutFromForm(res, sessionStore(req));
      }),
    );

    // ── Admin routes ─────────────────────────────────────────────────

    this.app.get(
      "/admin/users",
      asyncHandler(async (req, res) => {
        if (!this.requireRole(req, res, ["admin"], "Only Admin can manage users.")) {
          return;
        }

        const browserSession = recordPageView(sessionStore(req));
        await this.authController.showAdminUsers(res, browserSession);
      }),
    );

    this.app.post(
      "/admin/users",
      asyncHandler(async (req, res) => {
        if (!this.requireRole(req, res, ["admin"], "Only Admin can manage users.")) {
          return;
        }

        const roleValue = typeof req.body.role === "string" ? req.body.role : "user";
        const role: UserRole =
          roleValue === "admin" || roleValue === "staff" || roleValue === "user"
            ? roleValue
            : "user";

        await this.authController.createUserFromForm(
          res,
          {
            email: typeof req.body.email === "string" ? req.body.email : "",
            displayName:
              typeof req.body.displayName === "string" ? req.body.displayName : "",
            password: typeof req.body.password === "string" ? req.body.password : "",
            role,
          },
          touchAppSession(sessionStore(req)),
        );
      }),
    );

    this.app.post(
      "/admin/users/:id/delete",
      asyncHandler(async (req, res) => {
        if (!this.requireRole(req, res, ["admin"], "Only Admin can manage users.")) {
          return;
        }

        const session = touchAppSession(sessionStore(req));
        const currentUser = getAuthenticatedUser(sessionStore(req));
        if (!currentUser) {
          res.status(401).render("partials/error", {
            message: AuthenticationRequired("Please log in to continue.").message,
            layout: false,
          });
          return;
        }

        await this.authController.deleteUserFromForm(
          res,
          typeof req.params.id === "string" ? req.params.id : "",
          currentUser.userId,
          session,
        );
      }),
    );

    // ── Events list (demo landing page) ─────────────────────────────
    this.app.get(
      "/events",
      asyncHandler(async (req, res) => {
        if (!this.requireAuthenticated(req, res)) return;
        const currentUser = getAuthenticatedUser(sessionStore(req));
        // For Sprint 1 we list seed events directly from the event repo.
        const events = [
          await this.eventRepo.findById("event-1"),
          await this.eventRepo.findById("event-2"),
        ].filter(Boolean);
        res.render("events/list", { events, currentUser, session: recordPageView(sessionStore(req)) });
      }),
    );

    // ── Authenticated home page ──────────────────────────────────────
    // TODO: Replace this placeholder with your project's main page.

    this.app.get(
      "/home",
      asyncHandler(async (req, res) => {
        if (!this.requireAuthenticated(req, res)) {
          return;
        }

        const browserSession = recordPageView(sessionStore(req));
        this.logger.info(`GET /home for ${browserSession.browserLabel}`);
        res.render("home", { session: browserSession, pageError: null });
      }),
    );

    // ── Event detail page (demo — shows comments + attendee list link) ─
    this.app.get(
      "/events/:eventId",
      asyncHandler(async (req, res) => {
        if (!this.requireAuthenticated(req, res)) return;

        const currentUser = getAuthenticatedUser(sessionStore(req));
        const event = await this.eventRepo.findById(req.params.eventId as string);
        if (!event) {
          res.status(404).render("partials/error", { message: "Event not found.", layout: false });
          return;
        }

        // Comments are loaded via HTMX (hx-get on page load) to keep the page clean.
        res.render("events/detail", {
          event,
          currentUser,
          session: recordPageView(sessionStore(req)),
        });
      }),
    );

    // ── Feature 12: Attendee List ─────────────────────────────────────
    // Only the event organizer or an admin can view this page.
    this.app.get(
      "/events/:eventId/attendees",
      asyncHandler(async (req, res) => {
        if (!this.requireAuthenticated(req, res)) return;

        const currentUser = getAuthenticatedUser(sessionStore(req));
        if (!currentUser) return;

        const { eventId } = req.params;
        const event = await this.eventRepo.findById(eventId as string);
        const eventTitle = event?.title ?? "Unknown Event";

        await this.attendeeListController.showAttendees(
          res,
          eventId as string,
          currentUser.userId,
          currentUser.role,
          eventTitle,
          recordPageView(sessionStore(req)),
        );
      }),
    );

    // ── Feature 13: Comments ──────────────────────────────────────────

    // GET comments partial (used by HTMX to load the comment list).
    this.app.get(
      "/events/:eventId/comments",
      asyncHandler(async (req, res) => {
        if (!this.requireAuthenticated(req, res)) return;
        await this.commentController.listComments(res, req.params.eventId as string);
      }),
    );

    // POST a new comment.
    this.app.post(
      "/events/:eventId/comments",
      asyncHandler(async (req, res) => {
        if (!this.requireAuthenticated(req, res)) return;

        const currentUser = getAuthenticatedUser(sessionStore(req));
        if (!currentUser) return;

        await this.commentController.postComment(
          req,
          res,
          req.params.eventId as string,
          currentUser.userId,
        );
      }),
    );

    // POST to delete a comment (HTML forms can't send DELETE, so we use POST).
    this.app.post(
      "/events/:eventId/comments/:commentId/delete",
      asyncHandler(async (req, res) => {
        if (!this.requireAuthenticated(req, res)) return;

        const currentUser = getAuthenticatedUser(sessionStore(req));
        if (!currentUser) return;

        await this.commentController.deleteComment(
          req,
          res,
          req.params.commentId as string,
          req.params.eventId as string,
          currentUser.userId,
          currentUser.role,
        );
      }),
    );

    // ── Error handler ────────────────────────────────────────────────

    this.app.use((err: unknown, _req: Request, res: Response, _next: (value?: unknown) => void) => {
      const message = err instanceof Error ? err.message : "Unexpected server error.";
      this.logger.error(message);
      res.status(500).render("partials/error", {
        message: "Unexpected server error.",
        layout: false,
      });
    });
  }

  getExpressApp(): express.Express {
    return this.app;
  }
}

export function CreateApp(
  authController: IAuthController,
  logger: ILoggingService,
  attendeeListController: IAttendeeListController,
  commentController: ICommentController,
  eventRepo: IEventRepository,
): IApp {
  return new ExpressApp(authController, logger, attendeeListController, commentController, eventRepo);
}
