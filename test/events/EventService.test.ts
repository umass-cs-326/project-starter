import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { CreateEventService } from "../../src/events/EventService";

describe("EventService", () => {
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
});
