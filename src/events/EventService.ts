import { randomUUID } from "node:crypto";
import { Err, Ok, type Result } from "../lib/result";
import type { IEventRepository } from "../repository/EventRepository";
import type { Event } from "../types/event";
import {
  EventNotFoundError,
  InvalidEventStateTransitionError,
  UnauthorizedEventLifecycleError,
  ValidationError,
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
  getEventById(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>>;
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
}

class EventService implements IEventService {
  constructor(private readonly events: IEventRepository) {}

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

  private canManageEvent(actor: ActingUser, event: Event): boolean {
    return (
      actor.role === "admin" ||
      (actor.role === "organizer" && actor.userId === event.organizerId)
    );
  }

  private getPublishTransitionError(event: Event): EventLifecycleError | null {
    if (event.status === "draft") {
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

  async createEvent(
    input: CreateEventInput,
    organizerId: string,
  ): Promise<Result<Event, EventError>> {
    if (!organizerId.trim()) {
      return Err(ValidationError("Organizer is required."));
    }

    const fieldsResult = this.validateEventFields(input);
    if (!fieldsResult.ok) {
      return fieldsResult;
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
    if (!fieldsResult.ok) {
      return fieldsResult;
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
}

export function CreateEventService(events: IEventRepository): IEventService {
  return new EventService(events);
}
