import { CreateEventService } from "../../src/events/EventService";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { CreateInMemoryUserRepository } from "../../src/auth/InMemoryUserRepository";
import type { Event } from "../../src/types/event";
import type { ActingUser } from "../../src/events/EventService";

function buildEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    title: "Annual Conference",
    description: "A yearly gathering.",
    location: "Main Hall",
    category: "career",
    status: "published",
    organizerId: "user-staff",
    startDatetime: new Date("2027-03-01T10:00:00.000Z"),
    endDatetime: new Date("2027-03-01T18:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}