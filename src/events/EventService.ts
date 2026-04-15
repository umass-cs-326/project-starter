import { randomUUID } from "node:crypto";
import { Err, Ok, type Result } from "../lib/result";
import type { IEventRepository } from "../repository/EventRepository";
import type { Event } from "../types/event";
import {
  InvalidEventStateTransitionError,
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
    return Err(
      InvalidEventStateTransitionError(
        `Lifecycle publishing is not implemented yet for ${eventId} by ${actor.userId}.`,
      ),
    );
  }

  async cancelEvent(
    eventId: string,
    actor: ActingUser,
  ): Promise<Result<Event, EventLifecycleError>> {
    return Err(
      InvalidEventStateTransitionError(
        `Lifecycle cancellation is not implemented yet for ${eventId} by ${actor.userId}.`,
      ),
    );
  }
}

export function CreateEventService(events: IEventRepository): IEventService {
  return new EventService(events);
}
