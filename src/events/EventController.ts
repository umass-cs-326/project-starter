import type { Response } from "express";
import type { IAppBrowserSession } from "../session/AppSession";
import type { ILoggingService } from "../service/LoggingService";
import type { ActingUser, IEventService } from "./EventService";
import type { AppError, EventError, EventLifecycleError } from "./errors";

export interface EventFormValues {
  title: string;
  description: string;
  location: string;
  category: string;
  startDatetime: string;
  endDatetime: string;
}

export interface IEventController {
  showEventList(
    res: Response,
    query: { category?: string; timeframe?: string },
    session: IAppBrowserSession,
  ): Promise<void>;
  showEventDetail(
    res: Response,
    eventId: string,
    session: IAppBrowserSession,
  ): Promise<void>;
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
  publishEventFromRequest(
    res: Response,
    eventId: string,
    session: IAppBrowserSession,
  ): Promise<void>;
  cancelEventFromRequest(
    res: Response,
    eventId: string,
    session: IAppBrowserSession,
  ): Promise<void>;
  showEditEventForm(
    res: Response,
    eventId: string,
    session: IAppBrowserSession,
    formValues?: EventFormValues,
    pageError?: string | null,
  ): Promise<void>;
  editEventFromForm(
    res: Response,
    eventId: string,
    input: EventFormValues,
    session: IAppBrowserSession,
  ): Promise<void>;
  showEventDashboard(
    res: Response,
    session: IAppBrowserSession,
    category?: string
  ): Promise<void>;
  showEventArchive(
    res: Response, 
    session: IAppBrowserSession,
    category?: string
  ): Promise<void>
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

  private mapLifecycleErrorStatus(error: EventLifecycleError): number {
    if (error.name === "EventNotFoundError") {
      return 404;
    }

    if (error.name === "UnauthorizedEventLifecycleError") {
      return 403;
    }

    if (error.name === "InvalidEventStateTransitionError") {
      return 400;
    }

    return 500;
  }

  private mapErrorToStatus(error: AppError): number {
    if (error.name === "ValidationError") {
      return 400;
    }

    if (error.name === "EventNotFoundError") {
      return 404;
    }

    if (
      error.name === "UnauthorizedEventLifecycleError" ||
      error.name === "UnauthorizedUserError"
    ) {
      return 403;
    }

    if (error.name === "InvalidEventStateTransitionError") {
      return 400;
    }

    return 500;
  }

  private resolveActingUser(session: IAppBrowserSession): ActingUser | null {
    const authenticatedUser = session.authenticatedUser;

    if (!authenticatedUser) {
      return null;
    }

    const role =
      authenticatedUser.role === "admin"
        ? "admin"
        : authenticatedUser.role === "staff"
          ? "organizer"
          : "member";

    return {
      userId: authenticatedUser.userId,
      role,
    };
  }

  private async handleLifecycleAction(
    res: Response,
    eventId: string,
    session: IAppBrowserSession,
    action: "publish" | "cancel",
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
    const isDashboardSource = res.req?.body?.source === "dashboard";

    const result =
      action === "publish"
        ? await this.service.publishEvent(eventId, actor)
        : await this.service.cancelEvent(eventId, actor);

    if (result.ok === false) {
      const status = this.mapLifecycleErrorStatus(result.value);
      const log = status >= 500 ? this.logger.error : this.logger.warn;
      log.call(
        this.logger,
        `${action === "publish" ? "Publish" : "Cancel"} event failed: ${result.value.message}`,
      );

      if (isHtmxRequest) {
        if (isDashboardSource) {
          await this.renderDashboardPartial(res, actor, session, result.value.message);
          return;
        }
        await this.renderLifecyclePanel(
          res,
          actor,
          eventId,
          session,
          status,
          result.value.message,
          null,
        );
        return;
      }

      const lookup = await this.service.getEventById(eventId, actor);
      if (lookup.ok) {
        res.status(status).render("events/detail", {
          session,
          event: lookup.value,
          pageError: result.value.message,
        });
        return;
      }

      res.status(status).render("partials/error", {
        message: result.value.message,
        layout: false,
      });
      return;
    }

    this.logger.info(
      `${action === "publish" ? "Published" : "Cancelled"} event ${result.value.id} for ${actor.userId}`,
    );

    if (isHtmxRequest && isDashboardSource) {
      await this.renderDashboardPartial(res, actor, session);
      return;
    }

    if (isHtmxRequest) {
      await this.renderLifecyclePanel(
        res,
        actor,
        result.value.id,
        session,
        200,
        null,
        action === "publish" ? "Event published." : "Event cancelled.",
      );
      return;
    }

    res.redirect(`/events/${encodeURIComponent(result.value.id)}`);
  }

  private async renderDashboardPartial(
    res: Response,
    actor: ActingUser,
    session: IAppBrowserSession,
    dashboardError: string | null = null,
  ): Promise<void> {
    const eventsData = await this.service.getDashboardData(actor);
    if (eventsData.ok === false) {
      const status = this.mapErrorToStatus(eventsData.value);
      res.status(status).render("partials/error", {
        message: eventsData.value.message,
        layout: false,
      });
      return;
    }
    res.status(200).render("events/partials/dashboard", {
      layout: false,
      session,
      dashboardData: eventsData.value,
      isAdmin: actor.role === "admin",
      dashboardError,
    });
  }

  private async renderLifecyclePanel(
    res: Response,
    actor: ActingUser,
    eventId: string,
    session: IAppBrowserSession,
    status: number,
    lifecycleError: string | null,
    lifecycleSuccess: string | null,
  ): Promise<void> {
    const lookup = await this.service.getEventById(eventId, actor);

    if (lookup.ok === false) {
      res.status(status).render("partials/error", {
        message: lifecycleError ?? lookup.value.message,
        layout: false,
      });
      return;
    }

    res.status(status).render("events/partials/lifecycle-panel", {
      layout: false,
      event: lookup.value,
      session,
      lifecycleError,
      lifecycleSuccess,
    });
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

  async showEventList(
    res: Response,
    query: { category?: string; timeframe?: string },
    session: IAppBrowserSession,
  ): Promise<void> {
    const category = typeof query.category === "string" ? query.category : "";
    const timeframe = typeof query.timeframe === "string" ? query.timeframe : "";
    const result = await this.service.listPublishedEvents({ category, timeframe });

    if (result.ok === false) {
      const isHtmxRequest = res.req?.get("HX-Request") === "true";
      const status = result.value.name === "InvalidFilterError" ? 400 : 500;
      const log = status >= 500 ? this.logger.error : this.logger.warn;
      log.call(this.logger, `Event list failed: ${result.value.message}`);

      if (isHtmxRequest) {
        res.status(status).render("partials/error", {
          message: result.value.message,
          layout: false,
        });
        return;
      }

      res.status(status).render("events/index", {
        session,
        pageError: result.value.message,
        events: [],
        filters: { category, timeframe: "all" },
        availableCategories: [],
      });
      return;
    }

    const isHtmxRequest = res.req?.get("HX-Request") === "true";

    if (isHtmxRequest) {
      res.render("events/partials/list", {
        layout: false,
        events: result.value.events,
      });
      return;
    }

    res.render("events/index", {
      session,
      pageError: null,
      events: result.value.events,
      filters: result.value.filters,
      availableCategories: result.value.availableCategories,
    });
  }

  async showEventDetail(
    res: Response,
    eventId: string,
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

    const result = await this.service.getEventDetailById(eventId, actor);

    if (result.ok === false) {
      const status = this.mapErrorToStatus(result.value);
      const log = status >= 500 ? this.logger.error : this.logger.warn;
      log.call(this.logger, `Load event detail failed for event "${eventId}": ${result.value.message}`);
      res.status(status).render("partials/error", {
        message: result.value.message,
        layout: false,
      });
      return;
    }

    const { event, organizerName } = result.value;
    res.render("events/detail", {
      session,
      event,
      organizerName,
      pageError: null,
    });
  }

  async createEventFromForm(
    res: Response,
    input: EventFormValues,
    organizerId: string,
    session: IAppBrowserSession,
  ): Promise<void> {
    const result = await this.service.createEvent(input, organizerId);
    const isHtmxRequest = res.req?.get("HX-Request") === "true";

    if (result.ok === false) {
      const status = this.mapErrorStatus(result.value);
      const log = status >= 500 ? this.logger.error : this.logger.warn;
      log.call(this.logger, `Create event failed: ${result.value.message}`);
      res.status(status);

      if (isHtmxRequest) {
        res.render("events/partials/create-form", {
          layout: false,
          formValues: input,
          pageError: result.value.message,
        });
        return;
      }

      await this.showCreateEventForm(res, session, input, result.value.message);
      return;
    }

    this.logger.info(`Created event ${result.value.id} for organizer ${organizerId}`);

    if (isHtmxRequest) {
      res.set("HX-Redirect", "/home");
      res.status(200).send("");
      return;
    }

    res.redirect("/home");
  }

  async publishEventFromRequest(
    res: Response,
    eventId: string,
    session: IAppBrowserSession,
  ): Promise<void> {
    await this.handleLifecycleAction(res, eventId, session, "publish");
  }

  async cancelEventFromRequest(
    res: Response,
    eventId: string,
    session: IAppBrowserSession,
  ): Promise<void> {
    await this.handleLifecycleAction(res, eventId, session, "cancel");
  }

  async showEditEventForm(
    res: Response,
    eventId: string,
    session: IAppBrowserSession,
    formValues?: EventFormValues,
    pageError: string | null = null,
  ): Promise<void> {
    const actor = this.resolveActingUser(session);
    if (!actor) {
      res.status(401).render("partials/error", {
        message: "Please log in to continue.",
        layout: false,
      });
      return;
    }

    const result = await this.service.getEventById(eventId, actor);

    if (result.ok === false) {
      const status = this.mapErrorToStatus(result.value);
      const log = status >= 500 ? this.logger.error : this.logger.warn;
      log.call(this.logger, `Load event for edit failed: ${result.value.message}`);
      res.status(status).render("partials/error", {
        message: result.value.message,
        layout: false,
      });
      return;
    }

    const event = result.value;

    const isPast =
      event.status === "past" ||
      (event.status !== "cancelled" && event.endDatetime.getTime() <= Date.now());

    if (event.status === "cancelled" || isPast) {
      const message =
        event.status === "cancelled"
          ? "Cancelled events cannot be edited."
          : "Past events cannot be edited.";
      const isHtmxRequest = res.req?.get("HX-Request") === "true";
      if (isHtmxRequest) {
        res.status(400).render("partials/error", { message, layout: false });
        return;
      }
      const detail = await this.service.getEventDetailById(eventId, actor);
      const organizerName = detail.ok ? detail.value.organizerName : null;
      res.status(400).render("events/detail", { session, event, organizerName, pageError: message });
      return;
    }

    const resolvedFormValues: EventFormValues = formValues ?? {
      title: event.title,
      description: event.description,
      location: event.location,
      category: event.category,
      startDatetime: event.startDatetime.toISOString().slice(0, 16),
      endDatetime: event.endDatetime.toISOString().slice(0, 16),
    };

    const isHtmxRequest = res.req?.get("HX-Request") === "true";

    res.render("events/edit", {
      session,
      event,
      formValues: resolvedFormValues,
      pageError,
      ...(isHtmxRequest ? { layout: false } : {}),
    });
  }

  async editEventFromForm(
    res: Response,
    eventId: string,
    input: EventFormValues,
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

    const result = await this.service.editEvent(eventId, input, actor);

    if (result.ok === false) {
      const error = result.value;
      const status = this.mapErrorToStatus(error);
      const log = status >= 500 ? this.logger.error : this.logger.warn;
      log.call(this.logger, `Edit event failed: ${error.message}`);
      res.status(status);
      await this.showEditEventForm(res, eventId, session, input, error.message);
      return;
    }

    this.logger.info(`Edited event ${result.value.id} by ${actor.userId}`);

    const isHtmxRequest = res.req?.get("HX-Request") === "true";
    if (isHtmxRequest) {
      res.set("HX-Redirect", `/events/${encodeURIComponent(result.value.id)}`);
      res.status(200).end();
      return;
    }

    res.redirect(`/events/${encodeURIComponent(result.value.id)}`);
  }

  async showEventDashboard(
    res: Response,
    session: IAppBrowserSession,
  ): Promise<void> {
    const actor = this.resolveActingUser(session);

    if (!actor) {
      res.status(401).render("partials/error", {
        message: "Please log in.",
        layout: false,
      });
      return;
    }

    const eventsData = await this.service.getDashboardData(actor);

    if (eventsData.ok === false) {
      const status = this.mapErrorToStatus(eventsData.value);
      res.status(status).render("partials/error", {
        message: eventsData.value.message,
        layout: false,
      });
      return;
    }

    res.render("events/partials/dashboard", {
      session,
      dashboardData: eventsData.value,
      isAdmin: actor.role === "admin",
    });
  }

  async showEventArchive(
  res: Response, 
  session: IAppBrowserSession,
  category?: string
  ): Promise<void> {
    const actor = this.resolveActingUser(session);
    if (!actor) {
      return res.status(401).render("partials/error", { message: "Please log in." });
    }
    // 3. Service Call (Result Pattern)
    const archiveResult = await this.service.getArchive(category);

    if (archiveResult.ok === false) {
      const status = this.mapErrorToStatus(archiveResult.value);
      return res.status(status).render("partials/error", { 
        message: archiveResult.value.message 
      });
    }
    
    res.render("events/partials/archive", {
      session,
      events: archiveResult.value, 
      selectedCategory: category,
      isAdmin: actor.role === "admin"
    });
  }
}

export function CreateEventController(
  service: IEventService,
  logger: ILoggingService,
): IEventController {
  return new EventController(service, logger);
}
