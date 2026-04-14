import type { Event } from "../types/event";

export interface IEventRepository {
  findById(id: string): Promise<Event | undefined>;
  findByOrganizerId(organizerId: string): Promise<Event[]>;
  save(event: Event): Promise<Event>;
  findAll(): Promise<Event[]>;
}

class InMemoryEventRepository implements IEventRepository {
  private readonly events = new Map<string, Event>();

  async findById(id: string): Promise<Event | undefined> {
    return this.events.get(id);
  }

  async findByOrganizerId(organizerId: string): Promise<Event[]> {
    return Array.from(this.events.values()).filter(
      (event) => event.organizerId === organizerId,
    );
  }

  async save(event: Event): Promise<Event> {
    this.events.set(event.id, event);
    return event;
  }

  async findAll(): Promise<Event[]> {
    return Array.from(this.events.values());
  }
}

export function CreateInMemoryEventRepository(): IEventRepository {
  return new InMemoryEventRepository();
}
