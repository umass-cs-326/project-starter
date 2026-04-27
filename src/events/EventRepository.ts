import { PrismaClient, Prisma } from "@prisma/client";
import type { Event, EventStatus, OrganizerDashboardData } from "../types/event";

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
  getAllEvents(): Promise<Event[]>;
  getDashboardData(): Promise<OrganizerDashboardData>;
  getEventsByOrganizer(organizerId: string): Promise<OrganizerDashboardData>;
  getArchivedEvents(category?: string): Promise<Event[]>;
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

  public async getAllEvents(): Promise<Event[]> {
    // Converts the Map values into a simple array
    return [...this.events.values()];
  }

  public async getDashboardData(): Promise<OrganizerDashboardData> {
    const now = new Date();

    const allEvents = await this.getAllEvents();

    return allEvents.reduce((acc, event) => {
      const eventDate = new Date(event.endDatetime);

      if (event.status === 'draft') {
        acc.drafts.push(event);
      } 
      else if (event.status === 'cancelled') {
        acc.cancelled.push(event);
      } 
      // If it's published, we split by date
      else if (event.status === 'published') {
        if (eventDate < now) {
          acc.past.push(event);
        } else {
          acc.published.push(event);
        }
      }

      return acc;
    }, { 
      drafts: [], 
      published: [], 
      cancelled: [], 
      past: [] 
    } as OrganizerDashboardData);
  }

  public async getEventsByOrganizer(organizerId: string): Promise<OrganizerDashboardData> {
    const allEvents = await this.getDashboardData();

    return {
      drafts: allEvents.drafts.filter(e => e.organizerId === organizerId),
      published: allEvents.published.filter(e => e.organizerId === organizerId),
      cancelled: allEvents.cancelled.filter(e => e.organizerId === organizerId),
      past: allEvents.past.filter(e => e.organizerId === organizerId),
    };
  }

  public async getArchivedEvents(category?: string): Promise<Event[]> {
    const now = new Date();
    const events = (await this.getAllEvents()).filter(e => {
      const isPast = e.status === "published" && new Date(e.endDatetime) < now;
      const matchesCategory = !category || e.category === category;
      return isPast && matchesCategory;
    });

    return events.sort(
      (a, b) => new Date(b.endDatetime).getTime() - new Date(a.endDatetime).getTime(),
    );
  }
}

export function CreateInMemoryEventRepository(): IEventRepository {
  return new InMemoryEventRepository();
}

// ---------------------------------------------------------------------------
// Prisma-backed implementation
// ---------------------------------------------------------------------------

class PrismaEventRepository {
  constructor(private readonly prisma: PrismaClient) {}
}
