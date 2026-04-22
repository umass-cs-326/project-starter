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

const ADMIN: ActingUser = { userId: "user-admin", role: "admin" };
const MEMBER: ActingUser = { userId: "member-1", role: "member" };

describe("EventService.getEventDetailById — missing events", () => {
    it("returns EventNotFoundError when the event id does not exist", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.getEventDetailById("does-not-exist", ADMIN);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFoundError");
    }
  });

    it("returns EventNotFoundError with the correct message for a missing id", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.getEventDetailById("missing-event-id", ADMIN);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFoundError");
      expect(result.value.message).toBe("Event ID does not exist.");
    }
  });

    it("returns EventNotFoundError for a whitespace-padded id that resolves to nothing", async () => {
    const repository = CreateInMemoryEventRepository();
    const service = CreateEventService(repository);

    const result = await service.getEventDetailById("  ghost  ", MEMBER);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.value.name).toBe("EventNotFoundError");
    }
  });
});