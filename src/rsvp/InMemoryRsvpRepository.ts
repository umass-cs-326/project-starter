import type { IRsvp } from "./Rsvp";
import type { IRsvpRepository } from "./RsvpRepository";

// Seed RSVPs so the attendee list has data to display during development.
const SEED_RSVPS: IRsvp[] = [
  // event-1: Campus Coding Hackathon
  {
    id: "rsvp-1",
    eventId: "event-1",
    userId: "user-reader",
    status: "attending",
    createdAt: new Date("2026-04-02T08:00:00Z"),
  },
  {
    id: "rsvp-2",
    eventId: "event-1",
    userId: "user-admin",
    status: "waitlisted",
    createdAt: new Date("2026-04-02T09:30:00Z"),
  },
  // event-2: Spring Volunteer Fair
  {
    id: "rsvp-3",
    eventId: "event-2",
    userId: "user-reader",
    status: "cancelled",
    createdAt: new Date("2026-04-04T11:00:00Z"),
  },
  {
    id: "rsvp-4",
    eventId: "event-2",
    userId: "user-staff",
    status: "attending",
    createdAt: new Date("2026-04-04T12:15:00Z"),
  },
];

class InMemoryRsvpRepository implements IRsvpRepository {
  constructor(private readonly rsvps: IRsvp[]) {}

  async findByEventId(eventId: string): Promise<IRsvp[]> {
    return this.rsvps.filter((r) => r.eventId === eventId);
  }
}

export function CreateInMemoryRsvpRepository(): IRsvpRepository {
  return new InMemoryRsvpRepository([...SEED_RSVPS]);
}
