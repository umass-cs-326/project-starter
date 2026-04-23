import type { Event } from "../../src/types/event";
import type { Rsvp } from "../../src/types/rsvp";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { CreateInMemoryRsvpRepository } from "../../src/repository/RsvpRepository";
import { CreateRsvpService } from "../../src/rsvps/RsvpService";
import type { ActingUser } from "../../src/events/EventService";

function buildEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    title: "Members Only",
    description: "RSVP required.",
    location: "Campus",
    category: "social",
    status: "published",
    organizerId: "organizer-1",
    startDatetime: new Date("2027-07-04T18:00:00.000Z"),
    endDatetime: new Date("2027-07-04T21:00:00.000Z"),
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
const OTHER_MEMBER: ActingUser = { userId: "member-2", role: "member" };
const ADMIN: ActingUser = { userId: "admin-1", role: "admin" };
const ORGANIZER: ActingUser = { userId: "organizer-1", role: "organizer" };

describe("RsvpService.getMemberDashboard — access restriction", () => {
  it("rejects an admin actor with UnauthorizedRsvpError", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    const result = await service.getMemberDashboard(ADMIN.userId, ADMIN);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedRsvpError");
      expect(result.value.message).toContain("Only members");
    }
  });

    it("rejects an organizer actor with UnauthorizedRsvpError", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    const result = await service.getMemberDashboard(ORGANIZER.userId, ORGANIZER);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedRsvpError");
      expect(result.value.message).toContain("Only members");
    }
  });

   it("returns only the requesting member's own RSVPs and not another member's", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(buildEvent({ id: "event-1", status: "published" }));

    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-member1", userId: MEMBER.userId, eventId: "event-1" }),
    );
    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-member2", userId: OTHER_MEMBER.userId, eventId: "event-1" }),
    );

    const result = await service.getMemberDashboard(OTHER_MEMBER.userId, OTHER_MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      const allRsvpIds = [
        ...result.value.upcoming,
        ...result.value.past,
      ].map((e) => e.rsvp.id);

      expect(allRsvpIds).toContain("rsvp-member2");
      expect(allRsvpIds).not.toContain("rsvp-member1");
    }
  });
});