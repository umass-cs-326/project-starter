import { randomUUID } from "node:crypto";
import { Err, Ok, type Result } from "../lib/result";
import type { IUserRepository } from "../auth/UserRepository";
import type { IEventRepository } from "../repository/EventRepository";
import type {
  Event,
  EventDetailViewData,
  EventListFilters,
  EventListTimeframe,
  EventListViewData,
  OrganizerDashboardData,
} from "../types/event";
import {
  DatabaseError,
  EventNotFoundError,
  InvalidEventStateTransitionError,
  UnauthorizedUserError,
  UnauthorizedEventLifecycleError,
  ValidationError,
  type AppError,
  type EventError,
  type EventLifecycleError,
} from "./errors";

export interface CreateEventInput {
  title: string;
  description: string;
  location: string;
  category: string;
  startDatetime: string;
  endDatetime: string;
}

export type EditEventInput = CreateEventInput;

export interface ActingUser {
  userId: string;
  role: "member" | "organizer" | "admin";
}

export interface IEventService {
  listPublishedEvents(
    filters: { category: string; timeframe: string },
    now?: Date,
  ): Promise<Result<EventListViewData, never>>;
  getEventById(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>>;
  /**
   * Feature 2: Looks up an event by ID and enriches it with the organizer's
   * display name. Applies the same draft-visibility rule as getEventById.
   */
  getEventDetailById(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<EventDetailViewData, EventLifecycleError>>;
  createEvent(
    input: CreateEventInput,
    organizerId: string,
  ): Promise<Result<Event, EventError>>;
  editEvent(
    eventId: string,
    input: EditEventInput,
    actor: ActingUser,
  ): Promise<Result<Event, EventError | EventLifecycleError>>;
  publishEvent(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>>;
  cancelEvent(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>>;
  getDashboardData(
    actor: ActingUser,
  ): Promise<Result<OrganizerDashboardData, AppError>>;
}

class EventService implements IEventService {
  constructor(
    private readonly events: IEventRepository,
    private readonly users: IUserRepository | null = null,
  ) {}

  private validateEventFields(input: CreateEventInput): Result<
    {
      title: string;
      description: string;
      location: string;
      category: string;
      startDatetime: Date;
      endDatetime: Date;
    },
    EventError
  > {
    const title = input.title.trim();
    if (!title) {
      return Err(ValidationError("Title is required."));
    }

    const description = input.description.trim();
    if (!description) {
      return Err(ValidationError("Description is required."));
    }

    const location = input.location.trim();
    if (!location) {
      return Err(ValidationError("Location is required."));
    }

    const category = input.category.trim();
    if (!category) {
      return Err(ValidationError("Category is required."));
    }

    const startDatetime = new Date(input.startDatetime);
    if (Number.isNaN(startDatetime.getTime())) {
      return Err(ValidationError("Start time is required."));
    }

    const endDatetime = new Date(input.endDatetime);
    if (Number.isNaN(endDatetime.getTime())) {
      return Err(ValidationError("End time is required."));
    }

    if (endDatetime <= startDatetime) {
      return Err(ValidationError("End time must be after start time."));
    }

    return Ok({ title, description, location, category, startDatetime, endDatetime });
  }

  private normalizeTimeframe(timeframe: string): EventListTimeframe {
    if (timeframe === "week" || timeframe === "weekend") {
      return timeframe;
    }

    return "all";
  }

  private isUpcoming(event: Event, now: Date): boolean {
    return event.startDatetime.getTime() >= now.getTime();
  }

  private isWithinWeek(event: Event, now: Date): boolean {
    const weekEnd = now.getTime() + 7 * 24 * 60 * 60 * 1000;
    const start = event.startDatetime.getTime();
    return start >= now.getTime() && start < weekEnd;
  }

  private getUpcomingWeekendWindow(now: Date): { start: Date; end: Date } {
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);

    const day = start.getUTCDay();
    const daysUntilSaturday = day === 6 ? 0 : day === 0 ? -1 : 6 - day;
    start.setUTCDate(start.getUTCDate() + daysUntilSaturday);

    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 2);

    return { start, end };
  }

  private isWithinWeekend(event: Event, now: Date): boolean {
    const { start, end } = this.getUpcomingWeekendWindow(now);
    const eventStart = event.startDatetime.getTime();
    return eventStart >= start.getTime() && eventStart < end.getTime();
  }

  private buildPublishedEventList(
    events: Event[],
    filters: EventListFilters,
    now: Date,
  ): EventListViewData {
    const upcomingPublishedEvents = events
      .filter((event) => event.status === "published")
      .filter((event) => new Date(event.endDatetime).getTime() > now.getTime())
      .sort((left, right) => left.startDatetime.getTime() - right.startDatetime.getTime());

    const availableCategories = Array.from(
      new Set(upcomingPublishedEvents.map((event) => event.category)),
    ).sort((left, right) => left.localeCompare(right));

    const categoryFilteredEvents = filters.category
      ? upcomingPublishedEvents.filter((event) => event.category === filters.category)
      : upcomingPublishedEvents;

    const timeframeFilteredEvents = categoryFilteredEvents.filter((event) => {
      if (filters.timeframe === "week") {
        return this.isWithinWeek(event, now);
      }

      if (filters.timeframe === "weekend") {
        return this.isWithinWeekend(event, now);
      }

      return true;
    });

    return {
      events: timeframeFilteredEvents,
      filters,
      availableCategories,
    };
  }

  async listPublishedEvents(
    filters: { category: string; timeframe: string },
    now: Date = new Date(),
  ): Promise<Result<EventListViewData, never>> {
    const normalizedFilters: EventListFilters = {
      category: filters.category.trim(),
      timeframe: this.normalizeTimeframe(filters.timeframe),
    };

    const events = await this.events.findAll();
    return Ok(this.buildPublishedEventList(events, normalizedFilters, now));
  }

  private canManageEvent(actor: ActingUser, event: Event): boolean {
    return (
      actor.role === "admin" ||
      (actor.role === "organizer" && actor.userId === event.organizerId)
    );
  }

  private getPublishTransitionError(event: Event): EventLifecycleError | null {
    if (event.status === "draft") {
      if (this.isPastEvent(event)) {
        return Errors.InvalidEventStateTransitionError(
          "Past events cannot be published.",
        );
      }

      return null;
    }

    if (event.status === "past") {
      return InvalidEventStateTransitionError(
        "Past events cannot be published.",
      );
    }

    if (event.status === "cancelled") {
      return InvalidEventStateTransitionError(
        "Cancelled events cannot be published.",
      );
    }

    return InvalidEventStateTransitionError("Event is not in draft state.");
  }

  private getCancelTransitionError(event: Event): EventLifecycleError | null {
    if (event.status === "published") {
      if (this.isPastEvent(event)) {
        return Errors.InvalidEventStateTransitionError(
          "Past events cannot be cancelled.",
        );
      }

      return null;
    }

    if (event.status === "past") {
      return InvalidEventStateTransitionError(
        "Past events cannot be cancelled.",
      );
    }

    if (event.status === "cancelled") {
      return InvalidEventStateTransitionError(
        "Cancelled events cannot be cancelled again.",
      );
    }

    return InvalidEventStateTransitionError(
      "Event is not in published state.",
    );
  }

  private getEditStateError(event: Event): EventLifecycleError | null {
    if (event.status === "draft" || event.status === "published") {
      if (this.isPastEvent(event)) {
        return Errors.InvalidEventStateTransitionError(
          "Past events cannot be edited.",
        );
      }

      return null;
    }

    if (event.status === "cancelled") {
      return InvalidEventStateTransitionError(
        "Cancelled events cannot be edited.",
      );
    }

    if (event.status === "past") {
      return InvalidEventStateTransitionError(
        "Past events cannot be edited.",
      );
    }

    return InvalidEventStateTransitionError("Event is not in an editable state.");
  }

  private async transitionEvent(
    eventId: string,
    actor: ActingUser,
    targetStatus: "published" | "cancelled",
    unauthorizedMessage: string,
    getTransitionError: (event: Event) => EventLifecycleError | null,
  ): Promise<Result<Event, EventLifecycleError>> {
    const event = await this.events.findById(eventId);

    if (!event) {
      return Err(EventNotFoundError("Event ID does not exist."));
    }

    if (!this.canManageEvent(actor, event)) {
      return Err(UnauthorizedEventLifecycleError(unauthorizedMessage));
    }

    const transitionError = getTransitionError(event);
    if (transitionError) {
      return Err(transitionError);
    }

    const updatedEvent = await this.events.updateStatusById(event.id, targetStatus);

    if (!updatedEvent) {
      return Err(EventNotFoundError("Event ID does not exist."));
    }

    return Ok(updatedEvent);
  }

  async getEventById(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>> {
    const event = await this.events.findById(eventId);

    if (!event) {
      return Err(EventNotFoundError("Event ID does not exist."));
    }

    if (event.status === "draft" && !this.canManageEvent(actor, event)) {
      return Err(
        UnauthorizedEventLifecycleError(
          "Acting user is not permitted to view this draft event.",
        ),
      );
    }

    return Ok(event);
  }

  async getEventDetailById(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<EventDetailViewData, EventLifecycleError>> {
    const eventResult = await this.getEventById(eventId, actor);
    if (eventResult.ok === false) {
      return eventResult;
    }

    const event = eventResult.value;
    let organizerName = "Unknown Organizer";

    if (this.users) {
      const userResult = await this.users.findById(event.organizerId);
      if (userResult.ok && userResult.value) {
        organizerName = userResult.value.displayName;
      }
    }

    return Ok({ event, organizerName });
  }

  async createEvent(
    input: CreateEventInput,
    organizerId: string,
  ): Promise<Result<Event, EventError>> {
    if (!organizerId.trim()) {
      return Err(ValidationError("Organizer is required."));
    }

    const fieldsResult = this.validateEventFields(input);
    if (fieldsResult.ok === false) {
      return Err(fieldsResult.value);
    }

    const { title, description, location, category, startDatetime, endDatetime } =
      fieldsResult.value;

    const now = new Date();
    const event: Event = {
      id: randomUUID(),
      title,
      description,
      location,
      category,
      status: "draft",
      organizerId: organizerId.trim(),
      startDatetime,
      endDatetime,
      createdAt: now,
      updatedAt: now,
    };

    await this.events.save(event);
    return Ok(event);
  }

  async editEvent(
    eventId: string,
    input: EditEventInput,
    actor: ActingUser,
  ): Promise<Result<Event, EventError | EventLifecycleError>> {
    const event = await this.events.findById(eventId);

    if (!event) {
      return Err(EventNotFoundError("Event ID does not exist."));
    }

    if (!this.canManageEvent(actor, event)) {
      return Err(
        UnauthorizedEventLifecycleError(
          "Acting user is not permitted to edit this event.",
        ),
      );
    }

    const stateError = this.getEditStateError(event);
    if (stateError) {
      return Err(stateError);
    }

    const fieldsResult = this.validateEventFields(input);
    if (fieldsResult.ok === false) {
      return Err(fieldsResult.value);
    }

    const updatedEvent = await this.events.updateById(eventId, fieldsResult.value);

    if (!updatedEvent) {
      return Err(EventNotFoundError("Event ID does not exist."));
    }

    return Ok(updatedEvent);
  }

  async publishEvent(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>> {
    return this.transitionEvent(
      eventId,
      actor,
      "published",
      "Acting user is not permitted to publish this event.",
      (event) => this.getPublishTransitionError(event),
    );
  }

  async cancelEvent(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>> {
    return this.transitionEvent(
      eventId,
      actor,
      "cancelled",
      "Acting user is not permitted to cancel this event.",
      (event) => this.getCancelTransitionError(event),
    );
  }
  async getDashboardData(
    actor: ActingUser,
  ): Promise<Result<OrganizerDashboardData, AppError>> {
    if (actor.role === "member") {
      return Err(UnauthorizedUserError("Members do not have access to the dashboard."));
    }

    try {
      const data =
        actor.role === "admin"
          ? await this.events.getDashboardData()
          : await this.events.getEventsByOrganizer(actor.userId);

      return Ok(data);
    } catch (error) {
      void error;
      return Err(DatabaseError("An error occurred while fetching dashboard data."));
    }
  }
  async getArchive(category?: string): Promise<Result<Event[], AppError>> {
      // the repo already handles filtering and sorting
      const events = await this.events.getArchivedEvents(category);
      return Ok(events);
    }

  async getEventDetailById(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<EventDetailViewData, AppError>> {
    eventId = eventId.trim();
    const eventResult = await this.getEventById(eventId, actor);
    if (eventResult.ok === false) {
      return eventResult;
    }

    const event = eventResult.value;
    let organizerName = "Unknown Organizer";

    if (this.users) {
      const userResult = await this.users.findById(event.organizerId);
      if (userResult.ok && userResult.value) {
        organizerName = userResult.value.displayName || "Unknown Organizer";
      }
    }

    return Ok({ event, organizerName });
  }
}

export function CreateEventService(
  events: IEventRepository,
  users: IUserRepository | null = null,
): IEventService {
  return new EventService(events, users);
}
