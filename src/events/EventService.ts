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

export interface ActingUser {
  userId: string;
  role: "member" | "organizer" | "admin";
}

export interface IEventService {
  createEvent(
    input: CreateEventInput,
    organizerId: string,
  ): Promise<Result<Event, EventError>>;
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

  private canManageEvent(actor: ActingUser, event: Event): boolean {
    return (
      actor.role === "admin" ||
      (actor.role === "organizer" && actor.userId === event.organizerId)
    );
  }

  private assertPublishableEvent(event: Event): Result<Event, EventLifecycleError> {
    if (event.status === "draft") {
      return Ok(event);
    }

    if (event.status === "past") {
      return Err(
        InvalidEventStateTransitionError(
          "Past events cannot be published.",
        ),
      );
    }

    if (event.status === "cancelled") {
      return Err(
        InvalidEventStateTransitionError(
          "Cancelled events cannot be published.",
        ),
      );
    }

    return Err(
      InvalidEventStateTransitionError("Event is not in draft state."),
    );
  }

  private assertCancellableEvent(
    event: Event,
  ): Result<Event, EventLifecycleError> {
    if (event.status === "published") {
      return Ok(event);
    }

    if (event.status === "past") {
      return Err(
        InvalidEventStateTransitionError(
          "Past events cannot be cancelled.",
        ),
      );
    }

    if (event.status === "cancelled") {
      return Err(
        InvalidEventStateTransitionError(
          "Cancelled events cannot be cancelled again.",
        ),
      );
    }

    return Err(
      InvalidEventStateTransitionError("Event is not in published state."),
    );
  }

  async createEvent(
    input: CreateEventInput,
    organizerId: string,
  ): Promise<Result<Event, EventError>> {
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

    if (!organizerId.trim()) {
      return Err(ValidationError("Organizer is required."));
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

  async publishEvent(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>> {
    const event = await this.events.findById(eventId);

    if (!event) {
      return Err(EventNotFoundError("Event ID does not exist."));
    }

    if (!this.canManageEvent(actor, event)) {
      return Err(
        UnauthorizedEventLifecycleError(
          "Acting user is not permitted to publish this event.",
        ),
      );
    }

    const lifecycleCheck = this.assertPublishableEvent(event);
    if (!lifecycleCheck.ok) {
      return lifecycleCheck;
    }

    const updatedEvent = await this.events.updateStatusById(event.id, "published");

    if (!updatedEvent) {
      return Err(EventNotFoundError("Event ID does not exist."));
    }

    return Ok(updatedEvent);
  }

  async cancelEvent(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>> {
    const event = await this.events.findById(eventId);

    if (!event) {
      return Err(EventNotFoundError("Event ID does not exist."));
    }

    if (!this.canManageEvent(actor, event)) {
      return Err(
        UnauthorizedEventLifecycleError(
          "Acting user is not permitted to cancel this event.",
        ),
      );
    }

    const lifecycleCheck = this.assertCancellableEvent(event);
    if (!lifecycleCheck.ok) {
      return lifecycleCheck;
    }

    const updatedEvent = await this.events.updateStatusById(event.id, "cancelled");

    if (!updatedEvent) {
      return Err(EventNotFoundError("Event ID does not exist."));
    }

    return Ok(updatedEvent);
  }
}

export function CreateEventService(events: IEventRepository): IEventService {
  return new EventService(events);
}
