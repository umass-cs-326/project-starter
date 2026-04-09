// Seed events for development. The full event CRUD feature is handled by other
// team members. These entries let Features 12 and 13 work end-to-end in Sprint 1.

import type { IEvent, IEventRepository } from "./Event";

const SEED_EVENTS: IEvent[] = [
  {
    id: "event-1",
    title: "Campus Coding Hackathon",
    organizerId: "user-staff", // Sam Staff
    status: "published",
    createdAt: new Date("2026-04-01T10:00:00Z"),
  },
  {
    id: "event-2",
    title: "Spring Volunteer Fair",
    organizerId: "user-admin", // Avery Admin
    status: "published",
    createdAt: new Date("2026-04-03T09:00:00Z"),
  },
];

class InMemoryEventRepository implements IEventRepository {
  constructor(private readonly events: IEvent[]) {}

  async findById(id: string): Promise<IEvent | null> {
    return this.events.find((e) => e.id === id) ?? null;
  }
}

export function CreateInMemoryEventRepository(): IEventRepository {
  return new InMemoryEventRepository([...SEED_EVENTS]);
}
