import type { Event } from "../../src/types/event";
import type { IUserRepository } from "../../src/auth/UserRepository";
import { Ok } from "../../src/lib/result";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { CreateEventService } from "../../src/events/EventService";

function buildMockUserRepo(users: Array<{ id: string; displayName: string }> = []): IUserRepository {
  return {
    findById: async (id) => {
      const match = users.find((u) => u.id === id);
      if (!match) return Ok(null);
      return Ok({ id: match.id, displayName: match.displayName, email: "", role: "staff", passwordHash: "" });
    },
    findByEmail: async () => Ok(null),
    listUsers: async () => Ok([]),
    createUser: async (u) => Ok(u),
    deleteUser: async () => Ok(true),
  };
}

function buildEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    title: "Launch Party",
    description: "Celebrate the release.",
    location: "Campus Center",
    category: "social",
    status: "draft",
    organizerId: "user-admin",
    startDatetime: new Date("2026-05-01T18:00:00.000Z"),
    endDatetime: new Date("2026-05-01T20:00:00.000Z"),
    createdAt: new Date("2026-04-14T12:00:00.000Z"),
    updatedAt: new Date("2026-04-14T12:00:00.000Z"),
    ...overrides,
  };
}

describe("EventService", () => {
  it("lists only published upcoming events and derives sorted categories", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "published-social",
        title: "Published Social",
        status: "published",
        category: "social",
        startDatetime: new Date("2026-04-16T18:00:00.000Z"),
        endDatetime: new Date("2026-04-16T20:00:00.000Z"),
      }),
    );
    await repository.save(
      buildEvent({
        id: "published-academic",
        title: "Published Academic",
        status: "published",
        category: "academic",
        startDatetime: new Date("2026-04-18T18:00:00.000Z"),
        endDatetime: new Date("2026-04-18T20:00:00.000Z"),
      }),
    );
    await repository.save(
      buildEvent({
        id: "draft-social",
        title: "Draft Social",
        status: "draft",
        category: "social",
        startDatetime: new Date("2026-04-17T18:00:00.000Z"),
        endDatetime: new Date("2026-04-17T20:00:00.000Z"),
      }),
    );
    await repository.save(
      buildEvent({
        id: "past-published",
        title: "Past Published",
        status: "published",
        category: "career",
        startDatetime: new Date("2026-04-10T18:00:00.000Z"),
        endDatetime: new Date("2026-04-10T20:00:00.000Z"),
      }),
    );

    const result = await service.listPublishedEvents(
      { category: "", timeframe: "all" },
      new Date("2026-04-15T12:00:00.000Z"),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.events.map((event) => event.id)).toEqual([
        "published-social",
        "published-academic",
      ]);
      expect(result.value.availableCategories).toEqual(["academic", "social"]);
      expect(result.value.filters).toEqual({
        category: "",
        timeframe: "all",
      });
    }
  });

  it("filters published events by exact category", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "social-event",
        status: "published",
        category: "social",
        startDatetime: new Date("2026-04-16T18:00:00.000Z"),
        endDatetime: new Date("2026-04-16T20:00:00.000Z"),
      }),
    );
    await repository.save(
      buildEvent({
        id: "career-event",
        status: "published",
        category: "career",
        startDatetime: new Date("2026-04-16T21:00:00.000Z"),
        endDatetime: new Date("2026-04-16T22:00:00.000Z"),
      }),
    );

    const result = await service.listPublishedEvents(
      { category: "career", timeframe: "all" },
      new Date("2026-04-15T12:00:00.000Z"),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.events.map((event) => event.id)).toEqual(["career-event"]);
      expect(result.value.filters.category).toBe("career");
    }
  });

  it("filters published events to the next 7 days for the week timeframe", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "in-week",
        status: "published",
        startDatetime: new Date("2026-04-16T18:00:00.000Z"),
        endDatetime: new Date("2026-04-16T20:00:00.000Z"),
      }),
    );
    await repository.save(
      buildEvent({
        id: "after-week",
        status: "published",
        startDatetime: new Date("2026-04-24T18:00:00.000Z"),
        endDatetime: new Date("2026-04-24T20:00:00.000Z"),
      }),
    );

    const result = await service.listPublishedEvents(
      { category: "", timeframe: "week" },
      new Date("2026-04-15T12:00:00.000Z"),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.events.map((event) => event.id)).toEqual(["in-week"]);
    }
  });

  it("filters published events to the upcoming weekend window", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "friday-event",
        status: "published",
        startDatetime: new Date("2026-04-17T20:00:00.000Z"),
        endDatetime: new Date("2026-04-17T22:00:00.000Z"),
      }),
    );
    await repository.save(
      buildEvent({
        id: "saturday-event",
        status: "published",
        startDatetime: new Date("2026-04-18T16:00:00.000Z"),
        endDatetime: new Date("2026-04-18T18:00:00.000Z"),
      }),
    );
    await repository.save(
      buildEvent({
        id: "sunday-event",
        status: "published",
        startDatetime: new Date("2026-04-19T16:00:00.000Z"),
        endDatetime: new Date("2026-04-19T18:00:00.000Z"),
      }),
    );
    await repository.save(
      buildEvent({
        id: "monday-event",
        status: "published",
        startDatetime: new Date("2026-04-20T16:00:00.000Z"),
        endDatetime: new Date("2026-04-20T18:00:00.000Z"),
      }),
    );

    const result = await service.listPublishedEvents(
      { category: "", timeframe: "weekend" },
      new Date("2026-04-15T12:00:00.000Z"),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.events.map((event) => event.id)).toEqual([
        "saturday-event",
        "sunday-event",
      ]);
    }
  });

  it("returns an InvalidFilterError for an unrecognised timeframe", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.listPublishedEvents(
      { category: "", timeframe: "unknown" },
      new Date("2026-04-15T12:00:00.000Z"),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidFilterError");
      expect(result.value.message).toContain("unknown");
    }
  });

  it("rejects blank required fields before saving", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.createEvent(
      {
        title: "   ",
        description: "  ",
        location: "",
        category: "",
        startDatetime: "2026-05-01T18:00",
        endDatetime: "2026-05-01T20:00",
      },
      "user-admin",
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("ValidationError");
      expect(result.value.message).toBe("Title is required.");
    }

    expect(await repository.findAll()).toEqual([]);
  });

  it("rejects an event whose end is not after its start", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.createEvent(
      {
        title: "Launch Party",
        description: "Celebrate the release.",
        location: "Campus Center",
        category: "social",
        startDatetime: "2026-05-01T20:00",
        endDatetime: "2026-05-01T18:00",
      },
      "user-admin",
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("ValidationError");
      expect(result.value.message).toBe("End time must be after start time.");
    }

    expect(await repository.findAll()).toEqual([]);
  });

  it("creates a draft event owned by the authenticated organizer", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.createEvent(
      {
        title: "Launch Party",
        description: "Celebrate the release.",
        location: "Campus Center",
        category: "social",
        startDatetime: "2026-05-01T18:00",
        endDatetime: "2026-05-01T20:00",
      },
      "user-admin",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toEqual(expect.any(String));
      expect(result.value.status).toBe("draft");
      expect(result.value.organizerId).toBe("user-admin");
      expect(result.value.startDatetime).toEqual(new Date("2026-05-01T18:00"));
      expect(result.value.endDatetime).toEqual(new Date("2026-05-01T20:00"));
      expect(result.value.createdAt).toBeInstanceOf(Date);
      expect(result.value.updatedAt).toBeInstanceOf(Date);
    }

    const events = await repository.findByOrganizerId("user-admin");
    expect(events).toHaveLength(1);
  });

  it("publishes a draft event for the owning organizer", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const draftEvent = buildEvent();
    await repository.save(draftEvent);

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-04-15T10:00:00.000Z"));

      const result = await service.publishEvent("event-1", {
        userId: "user-admin",
        role: "organizer",
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.status).toBe("published");
        expect(result.value.updatedAt).toEqual(new Date("2026-04-15T10:00:00.000Z"));
      }

      const storedEvent = await repository.findById("event-1");
      expect(storedEvent?.status).toBe("published");
    } finally {
      jest.useRealTimers();
    }
  });

  it("rejects publishing a draft event whose end time has already passed", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        startDatetime: new Date("2026-04-15T18:00:00.000Z"),
        endDatetime: new Date("2026-04-15T20:00:00.000Z"),
      }),
    );

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-04-15T21:00:00.000Z"));

      const result = await service.publishEvent("event-1", {
        userId: "user-admin",
        role: "organizer",
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.value.name).toBe("InvalidEventStateTransitionError");
        expect(result.value.message).toBe("Past events cannot be published.");
      }

      const storedEvent = await repository.findById("event-1");
      expect(storedEvent?.status).toBe("draft");
    } finally {
      jest.useRealTimers();
    }
  });

  it("cancels a published event for an admin", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        status: "published",
      }),
    );

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-04-15T10:30:00.000Z"));

      const result = await service.cancelEvent("event-1", {
        userId: "user-admin",
        role: "admin",
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.status).toBe("cancelled");
        expect(result.value.updatedAt).toEqual(new Date("2026-04-15T10:30:00.000Z"));
      }

      const storedEvent = await repository.findById("event-1");
      expect(storedEvent?.status).toBe("cancelled");
    } finally {
      jest.useRealTimers();
    }
  });

  it("rejects publishing a missing event", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.publishEvent("missing-event", {
      userId: "user-admin",
      role: "organizer",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFoundError");
      expect(result.value.message).toBe("Event ID does not exist.");
    }
  });

  it("rejects canceling a draft event for a non-owner organizer", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(buildEvent());

    const result = await service.cancelEvent("event-1", {
      userId: "user-staff",
      role: "organizer",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedEventLifecycleError");
      expect(result.value.message).toBe(
        "Acting user is not permitted to cancel this event.",
      );
    }
  });

  it("rejects publishing a cancelled event", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        status: "cancelled",
      }),
    );

    const result = await service.publishEvent("event-1", {
      userId: "user-admin",
      role: "admin",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidEventStateTransitionError");
      expect(result.value.message).toBe("Cancelled events cannot be published.");
    }
  });

  it("rejects canceling a past event", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        status: "past",
      }),
    );

    const result = await service.cancelEvent("event-1", {
      userId: "user-admin",
      role: "admin",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidEventStateTransitionError");
      expect(result.value.message).toBe("Past events cannot be cancelled.");
    }
  });

  it("loads an event by id for an authenticated viewer when not draft", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        status: "published",
        organizerId: "owner-id",
      }),
    );

    const result = await service.getEventById("event-1", {
      userId: "different-user",
      role: "organizer",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe("event-1");
      expect(result.value.status).toBe("published");
    }
  });

  it("rejects loading a draft event for a non-owner organizer", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        status: "draft",
        organizerId: "owner-id",
      }),
    );

    const result = await service.getEventById("event-1", {
      userId: "another-organizer",
      role: "organizer",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedEventLifecycleError");
      expect(result.value.message).toBe(
        "Acting user is not permitted to view this draft event.",
      );
    }
  });

  it("rejects loading a missing event by id", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.getEventById("missing-event", {
      userId: "user-admin",
      role: "admin",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFoundError");
      expect(result.value.message).toBe("Event ID does not exist.");
    }
  });

  it("returns event detail with organizer display name", async () => {
    const repository = CreateInMemoryEventRepository();
    const userRepo = buildMockUserRepo([{ id: "user-admin", displayName: "Alice Admin" }]);
    const service = CreateEventService(repository, userRepo);

    await repository.save(buildEvent({ status: "published", organizerId: "user-admin" }));

    const result = await service.getEventDetailById("event-1", {
      userId: "user-admin",
      role: "admin",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.event.id).toBe("event-1");
      expect(result.value.organizerName).toBe("Alice Admin");
    }
  });

  it("falls back to Unknown Organizer when user record not found", async () => {
    const repository = CreateInMemoryEventRepository();
    const userRepo = buildMockUserRepo([]);
    const service = CreateEventService(repository, userRepo);

    await repository.save(buildEvent({ status: "published", organizerId: "user-admin" }));

    const result = await service.getEventDetailById("event-1", {
      userId: "user-admin",
      role: "admin",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.organizerName).toBe("Unknown Organizer");
    }
  });

  it("rejects draft event detail for non-owner via getEventDetailById", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(buildEvent({ status: "draft", organizerId: "owner-id" }));

    const result = await service.getEventDetailById("event-1", {
      userId: "another-user",
      role: "organizer",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedEventLifecycleError");
    }
  });

  it("rejects missing event via getEventDetailById", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.getEventDetailById("missing-event", {
      userId: "user-admin",
      role: "admin",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFoundError");
    }
  });

  it("edits a draft event owned by the acting organizer and returns updated fields", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "event-1",
        title: "Old Title",
        description: "Old description.",
        location: "Old Location",
        category: "academic",
        status: "draft",
        organizerId: "owner-id",
        startDatetime: new Date("2026-05-01T18:00:00.000Z"),
        endDatetime: new Date("2026-05-01T20:00:00.000Z"),
      }),
    );

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-04-22T10:00:00.000Z"));

      const result = await service.editEvent(
        "event-1",
        {
          title: "New Title",
          description: "New description.",
          location: "New Location",
          category: "social",
          startDatetime: "2026-06-01T14:00",
          endDatetime: "2026-06-01T16:00",
        },
        { userId: "owner-id", role: "organizer" },
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.id).toBe("event-1");
        expect(result.value.title).toBe("New Title");
        expect(result.value.description).toBe("New description.");
        expect(result.value.location).toBe("New Location");
        expect(result.value.category).toBe("social");
        expect(result.value.startDatetime).toEqual(new Date("2026-06-01T14:00"));
        expect(result.value.endDatetime).toEqual(new Date("2026-06-01T16:00"));
        expect(result.value.status).toBe("draft");
        expect(result.value.organizerId).toBe("owner-id");
        expect(result.value.updatedAt).toEqual(new Date("2026-04-22T10:00:00.000Z"));
      }

      const stored = await repository.findById("event-1");
      expect(stored?.title).toBe("New Title");
    } finally {
      jest.useRealTimers();
    }
  });

  it("rejects editEvent for a nonexistent event id", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.editEvent(
      "missing-event",
      {
        title: "Doesn't matter",
        description: "Doesn't matter",
        location: "Doesn't matter",
        category: "social",
        startDatetime: "2026-06-01T14:00",
        endDatetime: "2026-06-01T16:00",
      },
      { userId: "owner-id", role: "organizer" },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFoundError");
      expect(result.value.message).toBe("Event ID does not exist.");
    }
  });

  it("rejects editEvent when organizer does not own the event", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "draft", organizerId: "owner-id" }),
    );

    const result = await service.editEvent(
      "event-1",
      {
        title: "Hijacked Title",
        description: "Bad actor.",
        location: "Somewhere",
        category: "social",
        startDatetime: "2026-06-01T14:00",
        endDatetime: "2026-06-01T16:00",
      },
      { userId: "other-organizer", role: "organizer" },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedEventLifecycleError");
      expect(result.value.message).toBe(
        "Acting user is not permitted to edit this event.",
      );
    }

    const stored = await repository.findById("event-1");
    expect(stored?.title).toBe("Launch Party");
  });

  it("rejects editEvent when actor has member role", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "published", organizerId: "owner-id" }),
    );

    const result = await service.editEvent(
      "event-1",
      {
        title: "Member Attempt",
        description: "Should be blocked.",
        location: "Somewhere",
        category: "social",
        startDatetime: "2026-06-01T14:00",
        endDatetime: "2026-06-01T16:00",
      },
      { userId: "member-user", role: "member" },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedEventLifecycleError");
    }
  });

  it("rejects editEvent on a cancelled event even for the owner", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "cancelled", organizerId: "owner-id" }),
    );

    const result = await service.editEvent(
      "event-1",
      {
        title: "Updated Title",
        description: "Updated description.",
        location: "Updated Location",
        category: "social",
        startDatetime: "2026-06-01T14:00",
        endDatetime: "2026-06-01T16:00",
      },
      { userId: "owner-id", role: "organizer" },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidEventStateTransitionError");
      expect(result.value.message).toBe("Cancelled events cannot be edited.");
    }
  });

  it("rejects editEvent on a past event even for an admin", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "event-1",
        status: "past",
        organizerId: "owner-id",
      }),
    );

    const result = await service.editEvent(
      "event-1",
      {
        title: "Updated Title",
        description: "Updated description.",
        location: "Updated Location",
        category: "social",
        startDatetime: "2026-06-01T14:00",
        endDatetime: "2026-06-01T16:00",
      },
      { userId: "admin-user", role: "admin" },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidEventStateTransitionError");
      expect(result.value.message).toBe("Past events cannot be edited.");
    }
  });

  it("rejects editEvent on a published event whose end time has already passed", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "event-1",
        status: "published",
        organizerId: "owner-id",
        startDatetime: new Date("2026-04-20T18:00:00.000Z"),
        endDatetime: new Date("2026-04-20T20:00:00.000Z"),
      }),
    );

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-04-21T21:00:00.000Z"));

      const result = await service.editEvent(
        "event-1",
        {
          title: "Updated Title",
          description: "Updated description.",
          location: "Updated Location",
          category: "social",
          startDatetime: "2026-06-01T14:00",
          endDatetime: "2026-06-01T16:00",
        },
        { userId: "owner-id", role: "organizer" },
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.value.name).toBe("InvalidEventStateTransitionError");
        expect(result.value.message).toBe("Past events cannot be edited.");
      }
    } finally {
      jest.useRealTimers();
    }
  });

  it("rejects editEvent when a required field is blank and leaves the event unchanged", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "draft", organizerId: "owner-id" }),
    );

    const result = await service.editEvent(
      "event-1",
      {
        title: "   ",
        description: "Some description.",
        location: "Somewhere",
        category: "social",
        startDatetime: "2026-06-01T14:00",
        endDatetime: "2026-06-01T16:00",
      },
      { userId: "owner-id", role: "organizer" },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("ValidationError");
      expect(result.value.message).toBe("Title is required.");
    }

    const stored = await repository.findById("event-1");
    expect(stored?.title).toBe("Launch Party");
  });

  it("rejects editEvent when end time is not after start time", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "draft", organizerId: "owner-id" }),
    );

    const result = await service.editEvent(
      "event-1",
      {
        title: "Valid Title",
        description: "Valid description.",
        location: "Somewhere",
        category: "social",
        startDatetime: "2026-06-01T16:00",
        endDatetime: "2026-06-01T14:00",
      },
      { userId: "owner-id", role: "organizer" },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("ValidationError");
      expect(result.value.message).toBe("End time must be after start time.");
    }

    const stored = await repository.findById("event-1");
    expect(stored?.title).toBe("Launch Party");
  });

  it("allows an admin to edit an event they do not own", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "draft", organizerId: "owner-id" }),
    );

    const result = await service.editEvent(
      "event-1",
      {
        title: "Admin Override",
        description: "Updated by admin.",
        location: "Admin Hall",
        category: "academic",
        startDatetime: "2026-06-01T14:00",
        endDatetime: "2026-06-01T16:00",
      },
      { userId: "admin-user", role: "admin" },
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.title).toBe("Admin Override");
      expect(result.value.organizerId).toBe("owner-id");
    }

    const stored = await repository.findById("event-1");
    expect(stored?.title).toBe("Admin Override");
  });

  it("allows an organizer to edit a published event that has not yet ended", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "event-1",
        status: "published",
        organizerId: "owner-id",
        startDatetime: new Date("2026-06-01T18:00:00.000Z"),
        endDatetime: new Date("2026-06-01T20:00:00.000Z"),
      }),
    );

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-05-01T10:00:00.000Z"));

      const result = await service.editEvent(
        "event-1",
        {
          title: "Updated Published Title",
          description: "Updated description.",
          location: "New Venue",
          category: "social",
          startDatetime: "2026-06-01T18:00",
          endDatetime: "2026-06-01T20:00",
        },
        { userId: "owner-id", role: "organizer" },
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.title).toBe("Updated Published Title");
        expect(result.value.status).toBe("published");
      }
    } finally {
      jest.useRealTimers();
    }
  });

  it("allows an admin to publish a draft event they do not own", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "event-1",
        status: "draft",
        organizerId: "owner-id",
      }),
    );

    const result = await service.publishEvent("event-1", {
      userId: "admin-user",
      role: "admin",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.status).toBe("published");
      expect(result.value.organizerId).toBe("owner-id");
    }

    const stored = await repository.findById("event-1");
    expect(stored?.status).toBe("published");
  });

  it("rejects publishEvent for a non-owner organizer", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({
        id: "event-1",
        status: "draft",
        organizerId: "owner-id",
      }),
    );

    const result = await service.publishEvent("event-1", {
      userId: "other-organizer",
      role: "organizer",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedEventLifecycleError");
      expect(result.value.message).toBe(
        "Acting user is not permitted to publish this event.",
      );
    }

    const stored = await repository.findById("event-1");
    expect(stored?.status).toBe("draft");
  });

  it("rejects publishEvent when the actor has member role", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "draft", organizerId: "owner-id" }),
    );

    const result = await service.publishEvent("event-1", {
      userId: "member-user",
      role: "member",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedEventLifecycleError");
    }

    const stored = await repository.findById("event-1");
    expect(stored?.status).toBe("draft");
  });

  it("rejects cancelEvent when the actor has member role", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "published", organizerId: "owner-id" }),
    );

    const result = await service.cancelEvent("event-1", {
      userId: "member-user",
      role: "member",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedEventLifecycleError");
    }

    const stored = await repository.findById("event-1");
    expect(stored?.status).toBe("published");
  });

  it("rejects publishing an already-published event", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "published", organizerId: "owner-id" }),
    );

    const result = await service.publishEvent("event-1", {
      userId: "owner-id",
      role: "organizer",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidEventStateTransitionError");
      expect(result.value.message).toBe("Event is not in draft state.");
    }
  });

  it("rejects publishing an event with status past", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "past", organizerId: "owner-id" }),
    );

    const result = await service.publishEvent("event-1", {
      userId: "admin-user",
      role: "admin",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidEventStateTransitionError");
      expect(result.value.message).toBe("Past events cannot be published.");
    }
  });

  it("rejects canceling a draft event", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "draft", organizerId: "owner-id" }),
    );

    const result = await service.cancelEvent("event-1", {
      userId: "owner-id",
      role: "organizer",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidEventStateTransitionError");
      expect(result.value.message).toBe("Event is not in published state.");
    }

    const stored = await repository.findById("event-1");
    expect(stored?.status).toBe("draft");
  });

  it("rejects canceling an already-cancelled event", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "cancelled", organizerId: "owner-id" }),
    );

    const result = await service.cancelEvent("event-1", {
      userId: "admin-user",
      role: "admin",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("InvalidEventStateTransitionError");
      expect(result.value.message).toBe(
        "Cancelled events cannot be cancelled again.",
      );
    }
  });
});
