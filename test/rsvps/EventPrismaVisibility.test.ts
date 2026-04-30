import { randomUUID } from "node:crypto";
import { CreateInMemoryEventRepository } from "../../src/events/EventRepository";
import { CreateEventService } from "../../src/events/EventService";
import { CreateInMemoryUserRepository } from "../../src/auth/InMemoryUserRepository";
import type { Event } from "../../src/types/event";

function makeEvent(overrides: Partial<Event> = {}): Event {
  const now = new Date();
  return {
    id: randomUUID(),
    title: "Test Event",
    description: "desc",
    location: "loc",
    category: "tech",
    status: "published",
    organizerId: "organizer-1",
    startDatetime: new Date(now.getTime() + 86400000),
    endDatetime: new Date(now.getTime() + 172800000),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("Visibility rule — published events", () => {
  it("returns a published event to a non-owner member", async () => {
    const eventRepo = CreateInMemoryEventRepository();
    const userRepo = CreateInMemoryUserRepository();
    const service = CreateEventService(eventRepo, userRepo);

    const event = makeEvent({ status: "published", organizerId: "organizer-1" });
    await eventRepo.save(event);

    const actor = { userId: "member-99", role: "member" as const };
    const result = await service.getEventDetailById(event.id, actor);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.event.id).toBe(event.id);
    }
  });
});

describe("Visibility rule — draft events hidden from non-owners", () => {
  it("returns an error when a non-owner requests a draft event", async () => {
    const eventRepo = CreateInMemoryEventRepository();
    const userRepo = CreateInMemoryUserRepository();
    const service = CreateEventService(eventRepo, userRepo);

    const event = makeEvent({ status: "draft", organizerId: "organizer-1" });
    await eventRepo.save(event);

    const actor = { userId: "member-99", role: "member" as const };
    const result = await service.getEventDetailById(event.id, actor);

    expect(result.ok).toBe(false);
  });
});