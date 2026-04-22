import type { Event } from "../../src/types/event";
import type { IUserRepository } from "../../src/auth/UserRepository";
import { Ok } from "../../src/lib/result";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { CreateEventService } from "../../src/events/EventService";
import type { ActingUser } from "../../src/events/EventService";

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
    title: "Annual Conference",
    description: "A yearly gathering.",
    location: "Main Hall",
    category: "career",
    status: "published",
    organizerId: "org-1",
    startDatetime: new Date("2027-03-01T10:00:00.000Z"),
    endDatetime: new Date("2027-03-01T18:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}


const MEMBER: ActingUser = { userId: "member-1", role: "member" };

describe("EventService.getEventDetailById — published events", () => {
     it("returns an ok result with the correct event for a published event", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(buildEvent({ id: "event-1", status: "published" }));

    const result = await service.getEventDetailById("event-1", MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.event.id).toBe("event-1");
      expect(result.value.event.status).toBe("published");
      expect(result.value.event.title).toBe("Annual Conference");
    }
  });
    it("populates organizerName from the user repository when available", async () => {
    const repository = CreateInMemoryEventRepository();
    const userRepo = buildMockUserRepo([{ id: "org-1", displayName: "Alice Organizer" }]);
    const service = CreateEventService(repository, userRepo);

    await repository.save(
      buildEvent({ id: "event-1", status: "published", organizerId: "org-1" }),
    );

    const result = await service.getEventDetailById("event-1", MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.organizerName).toBe("Alice Organizer");
    }
  });
    it("defaults organizerName to 'Unknown Organizer' when no user repository is provided", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(buildEvent({ id: "event-1", status: "published" }));

    const result = await service.getEventDetailById("event-1", MEMBER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.organizerName).toBe("Unknown Organizer");
    }
  });
});