import type { Event, EventStatus } from "../types/event";

export type EventUpdateInput = Pick<
  Event,
  "title" | "description" | "location" | "category" | "startDatetime" | "endDatetime"
>;

export interface IEventRepository {
  findById(id: string): Promise<Event | undefined>;
  findByOrganizerId(organizerId: string): Promise<Event[]>;
  save(event: Event): Promise<Event>;
  updateById(id: string, updates: EventUpdateInput): Promise<Event | undefined>;
  updateStatusById(id: string, status: EventStatus): Promise<Event | undefined>;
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

  async updateById(id: string, updates: EventUpdateInput): Promise<Event | undefined> {
    const existingEvent = this.events.get(id);

    if (!existingEvent) {
      return undefined;
    }

    const updatedEvent: Event = {
      ...existingEvent,
      title: updates.title,
      description: updates.description,
      location: updates.location,
      category: updates.category,
      startDatetime: updates.startDatetime,
      endDatetime: updates.endDatetime,
      updatedAt: new Date(),
    };

    this.events.set(id, updatedEvent);
    return updatedEvent;
  }

  async updateStatusById(id: string, status: EventStatus): Promise<Event | undefined> {
    const existingEvent = this.events.get(id);

    if (!existingEvent) {
      return undefined;
    }

    const updatedEvent: Event = {
      ...existingEvent,
      status,
      updatedAt: new Date(),
    };

    this.events.set(id, updatedEvent);
    return updatedEvent;
  }

  async findAll(): Promise<Event[]> {
    return Array.from(this.events.values());
  }
}

export function CreateInMemoryEventRepository(): IEventRepository {
  return new InMemoryEventRepository();
}
