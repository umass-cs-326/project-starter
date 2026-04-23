import type { Event } from "../../src/types/event";
import type { Rsvp } from "../../src/types/rsvp";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { CreateInMemoryRsvpRepository } from "../../src/repository/RsvpRepository";
import { CreateRsvpService } from "../../src/rsvps/RsvpService";
import type { ActingUser } from "../../src/events/EventService";

function buildEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    title: "Tech Talk",
    description: "A lecture on systems.",
    location: "Lecture Hall",
    category: "academic",
    status: "published",
    organizerId: "organizer-1",
    startDatetime: new Date("2026-09-01T14:00:00.000Z"),
    endDatetime: new Date("2026-09-01T16:00:00.000Z"),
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
const ADMIN: ActingUser = { userId: "admin-1", role: "admin" };

describe("RsvpService.getMemberDashboard — grouping", () => {
  it("places a going RSVP for a past-dated published event in the past section", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(
      buildEvent({
        id: "evt-past",
        status: "published",
        startDatetime: new Date("2020-01-01T10:00:00.000Z"),
        endDatetime: new Date("2020-01-01T12:00:00.000Z"),
      }),
    );
    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-past", userId: MEMBER.userId, eventId: "evt-past", status: "going" }),
    );

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.past).toHaveLength(1);
      expect(result.value.past[0].rsvp.id).toBe("rsvp-past");
      expect(result.value.upcoming).toHaveLength(0);
    }
  });

   it("rejects an admin actor with UnauthorizedRsvpError", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    const result = await service.getMemberDashboard(ADMIN.userId, ADMIN);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedRsvpError");
    }
  });

   it("places a waitlisted RSVP for a future published event in the upcoming section", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(
      buildEvent({
        id: "evt-future",
        status: "published",
        startDatetime: new Date("2027-06-15T09:00:00.000Z"),
        endDatetime: new Date("2027-06-15T11:00:00.000Z"),
      }),
    );
    await rsvpRepo.save(
      buildRsvp({
        id: "rsvp-waitlist",
        userId: MEMBER.userId,
        eventId: "evt-future",
        status: "waitlisted",
      }),
    );

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.upcoming).toHaveLength(1);
      expect(result.value.upcoming[0].rsvp.status).toBe("waitlisted");
      expect(result.value.past).toHaveLength(0);
    }
  });

    it("places a going RSVP for a cancelled event in the past section", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(
      buildEvent({
        id: "evt-cancelled",
        status: "cancelled",
        startDatetime: new Date("2027-06-01T10:00:00.000Z"),
        endDatetime: new Date("2027-06-01T12:00:00.000Z"),
      }),
    );
    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-cancelled", userId: MEMBER.userId, eventId: "evt-cancelled", status: "going" }),
    );

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.past).toHaveLength(1);
      expect(result.value.past[0].rsvp.id).toBe("rsvp-cancelled");
      expect(result.value.upcoming).toHaveLength(0);
    }
  });
});