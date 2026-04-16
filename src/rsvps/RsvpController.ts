import type { Response } from "express";
import type { IAppBrowserSession } from "../session/AppSession";
import type { ILoggingService } from "../service/LoggingService";
import type { ActingUser } from "../events/EventService";
import type { IRsvpService } from "./RsvpService";
import type { RsvpError } from "./errors";

export interface IRsvpController {
  showMemberDashboard(
    res: Response,
    session: IAppBrowserSession,
  ): Promise<void>;

  cancelRsvpFromRequest(
    res: Response,
    rsvpId: string,
    session: IAppBrowserSession,
  ): Promise<void>;
}

class RsvpController implements IRsvpController {
  constructor(
    private readonly service: IRsvpService,
    private readonly logger: ILoggingService,
  ) {}

  private resolveActingUser(session: IAppBrowserSession): ActingUser | null {
    const user = session.authenticatedUser;
    if (!user) {
      return null;
    }
    const role =
      user.role === "admin"
        ? "admin"
        : user.role === "staff"
          ? "organizer"
          : "member";
    return { userId: user.userId, role };
  }

  private mapErrorStatus(error: RsvpError): number {
    if (error.name === "RsvpNotFoundError") return 404;
    if (error.name === "UnauthorizedRsvpError") return 403;
    return 400;
  }

  async showMemberDashboard(
    res: Response,
    session: IAppBrowserSession,
  ): Promise<void> {
    const actor = this.resolveActingUser(session);

    if (!actor) {
      res.status(401).render("partials/error", {
        message: "Please log in to continue.",
        layout: false,
      });
      return;
    }

    const userId = session.authenticatedUser!.userId;
    const result = await this.service.getMemberDashboard(userId, actor);

    if (result.ok === false) {
      const status = this.mapErrorStatus(result.value);
      this.logger.warn(`Dashboard access denied: ${result.value.message}`);
      res.status(status).render("partials/error", {
        message: result.value.message,
        layout: false,
      });
      return;
    }

    res.render("rsvps/dashboard", {
      session,
      dashboard: result.value,
      pageError: null,
    });
  }

  async cancelRsvpFromRequest(
    res: Response,
    rsvpId: string,
    session: IAppBrowserSession,
  ): Promise<void> {
    const actor = this.resolveActingUser(session);

    if (!actor) {
      res.status(401).render("partials/error", {
        message: "Please log in to continue.",
        layout: false,
      });
      return;
    }

    const isHtmxRequest = res.req?.get("HX-Request") === "true";

    const result = await this.service.cancelRsvp(rsvpId, actor);

    if (result.ok === false) {
      const status = this.mapErrorStatus(result.value);
      this.logger.warn(`Cancel RSVP failed: ${result.value.message}`);

      if (isHtmxRequest) {
        res.status(status).render("rsvps/partials/cancel-error", {
          error: result.value.message,
          layout: false,
        });
        return;
      }

      res.status(status).redirect("/dashboard");
      return;
    }

    this.logger.info(`Cancelled RSVP ${rsvpId} for user ${actor.userId}`);

    if (isHtmxRequest) {
      // Re-fetch dashboard to re-render the upcoming section in place.
      const userId = session.authenticatedUser!.userId;
      const dashResult = await this.service.getMemberDashboard(userId, actor);

      if (dashResult.ok) {
        res.render("rsvps/partials/upcoming-section", {
          upcoming: dashResult.value.upcoming,
          layout: false,
        });
        return;
      }
    }

    res.redirect("/dashboard");
  }
}

export function CreateRsvpController(
  service: IRsvpService,
  logger: ILoggingService,
): IRsvpController {
  return new RsvpController(service, logger);
}
