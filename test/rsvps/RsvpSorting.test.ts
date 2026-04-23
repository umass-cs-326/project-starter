import type { Event } from "../../src/types/event";
import type { Rsvp } from "../../src/types/rsvp";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { CreateInMemoryRsvpRepository } from "../../src/repository/RsvpRepository";
import { CreateRsvpService } from "../../src/rsvps/RsvpService";
import type { ActingUser } from "../../src/events/EventService";

function buildEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    title: "Event",
    description: "Description.",
    location: "Somewhere",
    category: "social",
    status: "published",
    organizerId: "organizer-1",
    startDatetime: new Date("2027-01-01T12:00:00.000Z"),
    endDatetime: new Date("2027-01-01T14:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function buildRsvp(overrides: Partial<Rsvp> = {}): Rsvp {
  return {
    id: "rsvp-1",
    userId: "member-1",
    eventId: "event-1",
    status: "going",
    createdAt: new Date("2026-04-01T00:00:00.000Z"),
    updatedAt: new Date("2026-04-01T00:00:00.000Z"),
    ...overrides,
  };
}

const MEMBER: ActingUser = { userId: "member-1", role: "member" };

describe("RsvpService.getMemberDashboard — sorting", () => {
  it("sorts past RSVPs by event startDatetime descending (most recent past first)", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(
      buildEvent({
        id: "evt-old",
        status: "published",
        startDatetime: new Date("2020-01-01T10:00:00.000Z"),
        endDatetime: new Date("2020-01-01T12:00:00.000Z"),
      }),
    );
    await eventRepo.save(
      buildEvent({
        id: "evt-recent",
        status: "published",
        startDatetime: new Date("2025-06-01T10:00:00.000Z"),
        endDatetime: new Date("2025-06-01T12:00:00.000Z"),
      }),
    );

    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-old", userId: MEMBER.userId, eventId: "evt-old", status: "going" }),
    );
    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-recent", userId: MEMBER.userId, eventId: "evt-recent", status: "going" }),
    );

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.past.map((e) => e.rsvp.id)).toEqual([
        "rsvp-recent",
        "rsvp-old",
      ]);
    }
  });
});