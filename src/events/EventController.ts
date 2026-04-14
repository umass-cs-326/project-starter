import type { Response } from "express";
import type { IAppBrowserSession } from "../session/AppSession";
import type { ILoggingService } from "../service/LoggingService";
import type { CreateEventInput, IEventService } from "./EventService";
import type { EventError } from "./errors";

export interface EventFormValues {
  title: string;
  description: string;
  location: string;
  category: string;
  startDatetime: string;
  endDatetime: string;
}

export interface IEventController {
  showCreateEventForm(
    res: Response,
    session: IAppBrowserSession,
    formValues?: EventFormValues,
    pageError?: string | null,
  ): Promise<void>;
  createEventFromForm(
    res: Response,
    input: EventFormValues,
    organizerId: string,
    session: IAppBrowserSession,
  ): Promise<void>;
}

const EMPTY_FORM_VALUES: EventFormValues = {
  title: "",
  description: "",
  location: "",
  category: "",
  startDatetime: "",
  endDatetime: "",
};

class EventController implements IEventController {
  constructor(
    private readonly service: IEventService,
    private readonly logger: ILoggingService,
  ) {}

  private mapErrorStatus(error: EventError): number {
    if (error.name === "ValidationError") {
      return 400;
    }

    return 500;
  }

  async showCreateEventForm(
    res: Response,
    session: IAppBrowserSession,
    formValues: EventFormValues = EMPTY_FORM_VALUES,
    pageError: string | null = null,
  ): Promise<void> {
    res.render("events/new", {
      formValues,
      pageError,
      session,
    });
  }

  async createEventFromForm(
    res: Response,
    input: EventFormValues,
    organizerId: string,
    session: IAppBrowserSession,
  ): Promise<void> {
    const result = await this.service.createEvent(input, organizerId);

    if (result.ok === false) {
      const status = this.mapErrorStatus(result.value);
      const log = status >= 500 ? this.logger.error : this.logger.warn;
      log.call(this.logger, `Create event failed: ${result.value.message}`);
      res.status(status);
      await this.showCreateEventForm(res, session, input, result.value.message);
      return;
    }

    this.logger.info(`Created event ${result.value.id} for organizer ${organizerId}`);
    res.redirect("/home");
  }
}

export function CreateEventController(
  service: IEventService,
  logger: ILoggingService,
): IEventController {
  return new EventController(service, logger);
}
