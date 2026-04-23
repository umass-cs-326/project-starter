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

  it("sorts three upcoming RSVPs by event startDatetime ascending", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(
      buildEvent({
        id: "evt-c",
        status: "published",
        startDatetime: new Date("2027-12-01T10:00:00.000Z"),
        endDatetime: new Date("2027-12-01T11:00:00.000Z"),
      }),
    );
    await eventRepo.save(
      buildEvent({
        id: "evt-a",
        status: "published",
        startDatetime: new Date("2027-07-01T10:00:00.000Z"),
        endDatetime: new Date("2027-07-01T11:00:00.000Z"),
      }),
    );
    await eventRepo.save(
      buildEvent({
        id: "evt-b",
        status: "published",
        startDatetime: new Date("2027-09-01T10:00:00.000Z"),
        endDatetime: new Date("2027-09-01T11:00:00.000Z"),
      }),
    );

    await rsvpRepo.save(buildRsvp({ id: "rsvp-c", userId: MEMBER.userId, eventId: "evt-c" }));
    await rsvpRepo.save(buildRsvp({ id: "rsvp-a", userId: MEMBER.userId, eventId: "evt-a" }));
    await rsvpRepo.save(buildRsvp({ id: "rsvp-b", userId: MEMBER.userId, eventId: "evt-b" }));

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.upcoming.map((e) => e.rsvp.id)).toEqual([
        "rsvp-a",
        "rsvp-b",
        "rsvp-c",
      ]);
    }
  });

  it("returns separate correctly sorted lists when a member has both upcoming and past RSVPs", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(
      buildEvent({
        id: "evt-past",
        status: "published",
        startDatetime: new Date("2021-03-01T10:00:00.000Z"),
        endDatetime: new Date("2021-03-01T12:00:00.000Z"),
      }),
    );
    await eventRepo.save(
      buildEvent({
        id: "evt-future",
        status: "published",
        startDatetime: new Date("2027-08-01T10:00:00.000Z"),
        endDatetime: new Date("2027-08-01T12:00:00.000Z"),
      }),
    );

    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-past", userId: MEMBER.userId, eventId: "evt-past", status: "going" }),
    );
    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-future", userId: MEMBER.userId, eventId: "evt-future", status: "going" }),
    );

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.upcoming).toHaveLength(1);
      expect(result.value.upcoming[0].rsvp.id).toBe("rsvp-future");
      expect(result.value.past).toHaveLength(1);
      expect(result.value.past[0].rsvp.id).toBe("rsvp-past");
    }
  });

});