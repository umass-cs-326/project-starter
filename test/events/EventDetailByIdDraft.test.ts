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
    title: "Draft Workshop",
    description: "An upcoming workshop still in draft.",
    location: "Room 202",
    category: "academic",
    status: "draft",
    organizerId: "organizer-1",
    startDatetime: new Date("2027-05-01T09:00:00.000Z"),
    endDatetime: new Date("2027-05-01T12:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

const OWNER: ActingUser = { userId: "organizer-1", role: "organizer" };
const OTHER_ORGANIZER: ActingUser = { userId: "organizer-2", role: "organizer" };
const ADMIN: ActingUser = { userId: "user-admin", role: "admin" };

describe("EventService.getEventDetailById — draft visibility", () => {
  it("allows the owning organizer to view their own draft event", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "draft", organizerId: OWNER.userId }),
    );

    const result = await service.getEventDetailById("event-1", OWNER);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.event.status).toBe("draft");
      expect(result.value.event.organizerId).toBe(OWNER.userId);
    }
  });

  it("blocks a non-owner organizer from viewing a draft event with UnauthorizedEventLifecycleError", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "draft", organizerId: OWNER.userId }),
    );

    const result = await service.getEventDetailById("event-1", OTHER_ORGANIZER);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("UnauthorizedEventLifecycleError");
    }
  });

   it("allows an admin to view any draft event regardless of ownership", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    await repository.save(
      buildEvent({ id: "event-1", status: "draft", organizerId: "some-organizer" }),
    );

    const result = await service.getEventDetailById("event-1", ADMIN);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.event.status).toBe("draft");
    }
  });
});