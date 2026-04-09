import type { Response } from "express";
import type { IAttendeeListService } from "./AttendeeListService";
import type { ILoggingService } from "../service/LoggingService";
import type { AttendeeListError } from "./errors";
import type { IAppBrowserSession } from "../session/AppSession";

export interface IAttendeeListController {
  showAttendees(
    res: Response,
    eventId: string,
    requestingUserId: string,
    requestingUserRole: string,
    eventTitle: string,
    browserSession: IAppBrowserSession,
  ): Promise<void>;
}

class AttendeeListController implements IAttendeeListController {
  constructor(
    private readonly attendeeListService: IAttendeeListService,
    private readonly logger: ILoggingService,
  ) {}

  async showAttendees(
    res: Response,
    eventId: string,
    requestingUserId: string,
    requestingUserRole: string,
    eventTitle: string,
    browserSession: IAppBrowserSession,
  ): Promise<void> {
    this.logger.info(`GET /events/${eventId}/attendees for user ${requestingUserId}`);

    const result = await this.attendeeListService.getGroupedAttendees(
      eventId,
      requestingUserId,
      requestingUserRole,
    );

    if (!result.ok) {
      const err = result.value as AttendeeListError;
      const status = err.name === "EventNotFound" ? 404 : 403;
      res.status(status).render("partials/error", { message: err.message, layout: false });
      return;
    }

    res.render("rsvp/attendees", {
      eventId,
      eventTitle,
      grouped: result.value,
      session: browserSession,
    });
  }
}

export function CreateAttendeeListController(
  attendeeListService: IAttendeeListService,
  logger: ILoggingService,
): IAttendeeListController {
  return new AttendeeListController(attendeeListService, logger);
}
