import type { Event } from "../../src/types/event";
import type { Rsvp } from "../../src/types/rsvp";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { CreateInMemoryRsvpRepository } from "../../src/repository/RsvpRepository";
import { CreateRsvpService } from "../../src/rsvps/RsvpService";
import type { ActingUser } from "../../src/events/EventService";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    title: "Spring Gala",
    description: "A big party.",
    location: "Campus Center",
    category: "social",
    status: "published",
    organizerId: "organizer-1",
    startDatetime: new Date("2026-06-01T18:00:00.000Z"),
    endDatetime: new Date("2026-06-01T21:00:00.000Z"),
    createdAt: new Date("2026-04-01T12:00:00.000Z"),
    updatedAt: new Date("2026-04-01T12:00:00.000Z"),
    ...overrides,
  };
}

function buildRsvp(overrides: Partial<Rsvp> = {}): Rsvp {
  return {
    id: "rsvp-1",
    userId: "member-1",
    eventId: "event-1",
    status: "attending",
    createdAt: new Date("2026-04-10T12:00:00.000Z"),
    updatedAt: new Date("2026-04-10T12:00:00.000Z"),
    ...overrides,
  };
}

const MEMBER: ActingUser = { userId: "member-1", role: "member" };
const ADMIN: ActingUser = { userId: "admin-1", role: "admin" };
const ORGANIZER: ActingUser = { userId: "organizer-1", role: "organizer" };

// A point in time safely before the future events.
const NOW = new Date("2026-04-15T12:00:00.000Z");

// ---------------------------------------------------------------------------
// getMemberDashboard
// ---------------------------------------------------------------------------

describe("RsvpService.getMemberDashboard", () => {
  it("returns empty sections when the member has no RSVPs", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.upcoming).toHaveLength(0);
      expect(result.value.past).toHaveLength(0);
    }
  });

  it("places an attending RSVP for a future published event in upcoming", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(buildEvent({ id: "evt-future", status: "published" }));
    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-a", userId: MEMBER.userId, eventId: "evt-future", status: "attending" }),
    );

    // Inject a fixed "now" by overriding Date — use a manual now arg approach.
    // Since the service uses `new Date()` internally we test relative to the
    // seeded event's startDatetime (2026-06-01) being in the future.
    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.upcoming).toHaveLength(1);
      expect(result.value.upcoming[0].rsvp.id).toBe("rsvp-a");
      expect(result.value.past).toHaveLength(0);
    }
  });

  it("places a cancelled RSVP in past regardless of event timing", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(buildEvent({ id: "evt-future", status: "published" }));
    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-b", userId: MEMBER.userId, eventId: "evt-future", status: "cancelled" }),
    );

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.upcoming).toHaveLength(0);
      expect(result.value.past).toHaveLength(1);
      expect(result.value.past[0].rsvp.id).toBe("rsvp-b");
    }
  });

  it("places an attending RSVP for a cancelled event in past", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(
      buildEvent({ id: "evt-cancelled", status: "cancelled" }),
    );
    await rsvpRepo.save(
      buildRsvp({
        id: "rsvp-c",
        userId: MEMBER.userId,
        eventId: "evt-cancelled",
        status: "attending",
      }),
    );

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.upcoming).toHaveLength(0);
      expect(result.value.past).toHaveLength(1);
    }
  });

  it("sorts multiple upcoming RSVPs by event startDatetime ascending", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await eventRepo.save(
      buildEvent({
        id: "evt-later",
        status: "published",
        startDatetime: new Date("2026-08-01T18:00:00.000Z"),
        endDatetime: new Date("2026-08-01T20:00:00.000Z"),
      }),
    );
    await eventRepo.save(
      buildEvent({
        id: "evt-sooner",
        status: "published",
        startDatetime: new Date("2026-06-01T18:00:00.000Z"),
        endDatetime: new Date("2026-06-01T20:00:00.000Z"),
      }),
    );
    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-later", userId: MEMBER.userId, eventId: "evt-later" }),
    );
    await rsvpRepo.save(
      buildRsvp({ id: "rsvp-sooner", userId: MEMBER.userId, eventId: "evt-sooner" }),
    );

    const result = await service.getMemberDashboard(MEMBER.userId, MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.upcoming.map((e) => e.rsvp.id)).toEqual([
        "rsvp-sooner",
        "rsvp-later",
      ]);
    }
  });

  it("rejects organizers with UnauthorizedRsvpError", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    const result = await service.getMemberDashboard(ORGANIZER.userId, ORGANIZER);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedRsvpError");
    }
  });
});

// ---------------------------------------------------------------------------
// cancelRsvp
// ---------------------------------------------------------------------------

describe("RsvpService.cancelRsvp", () => {
  it("cancels an attending RSVP owned by the actor", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    const rsvp = buildRsvp({ id: "rsvp-1", userId: MEMBER.userId, status: "attending" });
    await rsvpRepo.save(rsvp);

    const result = await service.cancelRsvp("rsvp-1", MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.status).toBe("cancelled");
    }
  });

  it("allows an admin to cancel another member's RSVP", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await rsvpRepo.save(buildRsvp({ id: "rsvp-1", userId: "other-member", status: "attending" }));

    const result = await service.cancelRsvp("rsvp-1", ADMIN);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.status).toBe("cancelled");
    }
  });

  it("returns UnauthorizedRsvpError when member tries to cancel another user's RSVP", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await rsvpRepo.save(buildRsvp({ id: "rsvp-1", userId: "other-member", status: "attending" }));

    const result = await service.cancelRsvp("rsvp-1", MEMBER);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedRsvpError");
    }
  });

  it("returns InvalidRsvpStateError when RSVP is already cancelled", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    await rsvpRepo.save(buildRsvp({ id: "rsvp-1", userId: MEMBER.userId, status: "cancelled" }));

    const result = await service.cancelRsvp("rsvp-1", MEMBER);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidRsvpStateError");
    }
  });

  it("returns RsvpNotFoundError for a non-existent RSVP id", async () => {
    const rsvpRepo = CreateInMemoryRsvpRepository();
    const eventRepo = CreateInMemoryEventRepository();
    const service = CreateRsvpService(rsvpRepo, eventRepo);

    const result = await service.cancelRsvp("does-not-exist", MEMBER);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("RsvpNotFoundError");
    }
  });
});
