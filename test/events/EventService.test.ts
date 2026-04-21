import { CreateInMemoryUserRepository } from "../../src/auth/InMemoryUserRepository";
import type { IEventRecord } from "../../src/events/Event";
import { CreateInMemoryEventRepository } from "../../src/events/InMemoryEventRepository";
import { CreateInMemoryRsvpRepository } from "../../src/events/InMemoryRsvpRepository";
import { CreateEventService, type SessionContext } from "../../src/events/EventService";

const adminCtx = { userId: "user-admin", role: "admin" as const };
const staffCtx = { userId: "user-staff", role: "staff" as const };
const staffCtx2 = { userId: "user-staff-2", role: "staff" as const };
const userCtx2 = { userId: "user-member", role: "user" as const };

function eventRecord(
  id: string,
  overrides: Partial<IEventRecord> = {},
): IEventRecord {
  const now = new Date().toISOString();
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const end = new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString();

  return {
    id,
    title: "Sample Event",
    description: "Sample description",
    location: "Campus Hall",
    startTime: start,
    endTime: end,
    status: "published",
    organizerId: "user-staff",
    createdAt: now,
    updatedAt: now,
    capacity: null,
    tags: ["General"],
    ...overrides,
  };
}

function startOfDay(date: Date): Date {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function upcomingWeekendSaturday(): Date {
  const now = new Date();
  const day = now.getDay();
  const saturday = startOfDay(now);

  if (day === 0) {
    saturday.setDate(saturday.getDate() - 1);
    return saturday;
  }

  const daysUntilSaturday = (6 - day + 7) % 7;
  saturday.setDate(saturday.getDate() + daysUntilSaturday);
  return saturday;
}

function userCtx(overrides: Partial<SessionContext> = {}): SessionContext {
  return {
    userId: "user-reader",
    role: "user",
    ...overrides,
  };
}

function createService() {
  return CreateEventService(
    CreateInMemoryEventRepository(),
    CreateInMemoryRsvpRepository(),
    CreateInMemoryUserRepository(),
  );
}

const validInput = {
  title: "Test Event",
  description: "A test event",
  location: "Room 101",
  startTime: "2099-01-01T10:00",
  endTime: "2099-01-01T12:00",
  capacity: null,
  tags: [],
};

describe("EventService filters", () => {
  it("returns all upcoming published events when no filters are provided", async () => {
    const events = CreateInMemoryEventRepository();
    const rsvps = CreateInMemoryRsvpRepository();
    const users = CreateInMemoryUserRepository();
    const service = CreateEventService(events, rsvps, users);

    const now = Date.now();
    await events.save(eventRecord("published-upcoming-1"));
    await events.save(eventRecord("published-upcoming-2", { title: "Second Event" }));
    await events.save(eventRecord("draft-upcoming", { status: "draft" }));
    await events.save(
      eventRecord("published-past", {
        startTime: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
        endTime: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
      }),
    );

    const result = await service.searchEvents(userCtx(), {});

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.map((event) => event.id)).toEqual([
        "published-upcoming-1",
        "published-upcoming-2",
      ]);
    }
  });

  it("applies q, category, and timeframe together", async () => {
    const events = CreateInMemoryEventRepository();
    const rsvps = CreateInMemoryRsvpRepository();
    const users = CreateInMemoryUserRepository();
    const service = CreateEventService(events, rsvps, users);

    const saturday = upcomingWeekendSaturday();
    const saturdayStart = new Date(saturday);
    saturdayStart.setHours(10, 0, 0, 0);
    const saturdayEnd = new Date(saturday);
    saturdayEnd.setHours(12, 0, 0, 0);

    await events.save(
      eventRecord("weekend-match", {
        title: "Music Night",
        location: "Main Stage",
        startTime: saturdayStart.toISOString(),
        endTime: saturdayEnd.toISOString(),
        tags: ["Music"],
      }),
    );
    await events.save(
      eventRecord("category-miss", {
        title: "Music Workshop",
        startTime: saturdayStart.toISOString(),
        endTime: saturdayEnd.toISOString(),
        tags: ["Tech"],
      }),
    );
    await events.save(
      eventRecord("query-miss", {
        title: "Career Fair",
        startTime: saturdayStart.toISOString(),
        endTime: saturdayEnd.toISOString(),
        tags: ["Music"],
      }),
    );

    const result = await service.searchEvents(userCtx(), {
      q: "music",
      category: "Music",
      timeframe: "weekend",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.map((event) => event.id)).toEqual(["weekend-match"]);
    }
  });

  it("returns a typed error for invalid timeframe values", async () => {
    const events = CreateInMemoryEventRepository();
    const rsvps = CreateInMemoryRsvpRepository();
    const users = CreateInMemoryUserRepository();
    const service = CreateEventService(events, rsvps, users);

    const result = await service.searchEvents(userCtx(), {
      timeframe: "next-month",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidFilterValue");
      expect(result.value.message).toContain("Timeframe");
    }
  });

  it("returns a typed error for invalid category values", async () => {
    const events = CreateInMemoryEventRepository();
    const rsvps = CreateInMemoryRsvpRepository();
    const users = CreateInMemoryUserRepository();
    const service = CreateEventService(events, rsvps, users);

    const result = await service.searchEvents(userCtx(), {
      category: "Music!!",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidFilterValue");
      expect(result.value.message).toContain("Category");
    }
  });
});

// ── Feature 1 — Event Creation ────────────────────────────────────

describe("EventService.createEvent", () => {
  it("happy path: staff can create a draft event", async () => {
    const service = createService();
    const result = await service.createEvent(staffCtx, validInput);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.title).toBe("Test Event");
      expect(result.value.status).toBe("draft");
      expect(result.value.organizerId).toBe("user-staff");
    }
  });

  it("happy path: admin can create a draft event", async () => {
    const service = createService();
    const result = await service.createEvent(adminCtx, validInput);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.status).toBe("draft");
      expect(result.value.organizerId).toBe("user-admin");
    }
  });

  it("error: member cannot create an event", async () => {
    const service = createService();
    const result = await service.createEvent(userCtx2, validInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("Forbidden");
    }
  });

  it("error: title is required", async () => {
    const service = createService();
    const result = await service.createEvent(staffCtx, { ...validInput, title: "" });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("ValidationError");
      if (result.value.name === "ValidationError") {
        expect(result.value.fields?.title).toBeDefined();
      }
    }
  });

  it("error: location is required", async () => {
    const service = createService();
    const result = await service.createEvent(staffCtx, { ...validInput, location: "" });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("ValidationError");
      if (result.value.name === "ValidationError") {
        expect(result.value.fields?.location).toBeDefined();
      }
    }
  });

  it("error: endTime must be after startTime", async () => {
    const service = createService();
    const result = await service.createEvent(staffCtx, {
      ...validInput,
      startTime: "2099-01-01T12:00",
      endTime: "2099-01-01T10:00",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("ValidationError");
      if (result.value.name === "ValidationError") {
        expect(result.value.fields?.endTime).toBeDefined();
      }
    }
  });

  it("error: startTime must be in the future", async () => {
    const service = createService();
    const result = await service.createEvent(staffCtx, {
      ...validInput,
      startTime: "2000-01-01T10:00",
      endTime: "2000-01-01T12:00",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("ValidationError");
      if (result.value.name === "ValidationError") {
        expect(result.value.fields?.startTime).toBeDefined();
      }
    }
  });

  it("error: capacity must be a positive integer", async () => {
    const service = createService();
    const result = await service.createEvent(staffCtx, { ...validInput, capacity: -5 });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("ValidationError");
    }
  });

  it("sets organizerId from session not from input", async () => {
    const service = createService();
    const result = await service.createEvent(staffCtx, validInput);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.organizerId).toBe(staffCtx.userId);
    }
  });
});

// ── Feature 2 — Event Detail Page ────────────────────────────────

describe("EventService.getEventById", () => {
  it("happy path: returns a published event to any authenticated user", async () => {
    const service = createService();
    const created = await service.createEvent(staffCtx, validInput);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await service.publishEvent(staffCtx, created.value.id);
    const result = await service.getEventById(userCtx2, created.value.id);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.status).toBe("published");
    }
  });

  it("happy path: staff can view their own draft event", async () => {
    const service = createService();
    const created = await service.createEvent(staffCtx, validInput);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const result = await service.getEventById(staffCtx, created.value.id);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.status).toBe("draft");
    }
  });

  it("happy path: admin can view any draft event", async () => {
    const service = createService();
    const created = await service.createEvent(staffCtx, validInput);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const result = await service.getEventById(adminCtx, created.value.id);
    expect(result.ok).toBe(true);
  });

  it("error: returns EventNotFound for a missing event", async () => {
    const service = createService();
    const result = await service.getEventById(staffCtx, "non-existent-id");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFound");
    }
  });

  it("error: member cannot view a draft event", async () => {
    const service = createService();
    const created = await service.createEvent(staffCtx, validInput);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const result = await service.getEventById(userCtx2, created.value.id);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFound");
    }
  });

  it("error: staff cannot view another staff member's draft event", async () => {
    const service = createService();
    const created = await service.createEvent(staffCtx, validInput);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const result = await service.getEventById(staffCtx2, created.value.id);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFound");
    }
  });
});