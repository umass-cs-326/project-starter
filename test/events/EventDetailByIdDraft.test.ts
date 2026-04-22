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