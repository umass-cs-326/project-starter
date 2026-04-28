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
  findPublishedUpcoming(now: Date): Promise<Event[]>;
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
    return [...this.events.values()];
  }

  async findPublishedUpcoming(now: Date): Promise<Event[]> {
    return Array.from(this.events.values()).filter(
      (event) => event.status === "published" && event.endDatetime.getTime() > now.getTime(),
    );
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

function toDomainEvent(raw: {
  id: string;
  title: string;
  description: string;
  location: string;
  category: string;
  status: string;
  organizerId: string;
  startDatetime: Date;
  endDatetime: Date;
  createdAt: Date;
  updatedAt: Date;
}): Event {
  return {
    id: raw.id,
    title: raw.title,
    description: raw.description,
    location: raw.location,
    category: raw.category,
    status: raw.status as EventStatus,
    organizerId: raw.organizerId,
    startDatetime: raw.startDatetime,
    endDatetime: raw.endDatetime,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

class PrismaEventRepository implements IEventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<Event | undefined> {
    const raw = await this.prisma.event.findUnique({ where: { id } });
    return raw ? toDomainEvent(raw) : undefined;
  }

  async findByOrganizerId(organizerId: string): Promise<Event[]> {
    const rows = await this.prisma.event.findMany({ where: { organizerId } });
    return rows.map(toDomainEvent);
  }

  async findAll(): Promise<Event[]> {
    const rows = await this.prisma.event.findMany();
    return rows.map(toDomainEvent);
  }

  async getAllEvents(): Promise<Event[]> {
    return this.findAll();
  }

  async findPublishedUpcoming(now: Date): Promise<Event[]> {
    const rows = await this.prisma.event.findMany({
      where: {
        status: "published",
        endDatetime: { gt: now },
      },
      orderBy: { startDatetime: "asc" },
    });
    return rows.map(toDomainEvent);
  }

  async save(event: Event): Promise<Event> {
    const raw = await this.prisma.event.upsert({
      where: { id: event.id },
      create: {
        id: event.id,
        title: event.title,
        description: event.description,
        location: event.location,
        category: event.category,
        status: event.status,
        organizerId: event.organizerId,
        startDatetime: event.startDatetime,
        endDatetime: event.endDatetime,
        createdAt: event.createdAt,
      },
      update: {
        title: event.title,
        description: event.description,
        location: event.location,
        category: event.category,
        status: event.status,
        organizerId: event.organizerId,
        startDatetime: event.startDatetime,
        endDatetime: event.endDatetime,
      },
    });
    return toDomainEvent(raw);
  }

  async updateById(id: string, updates: EventUpdateInput): Promise<Event | undefined> {
    try {
      const raw = await this.prisma.event.update({
        where: { id },
        data: {
          title: updates.title,
          description: updates.description,
          location: updates.location,
          category: updates.category,
          startDatetime: updates.startDatetime,
          endDatetime: updates.endDatetime,
        },
      });
      return toDomainEvent(raw);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
        return undefined;
      }
      throw e;
    }
  }

  async updateStatusById(id: string, status: EventStatus): Promise<Event | undefined> {
    try {
      const raw = await this.prisma.event.update({
        where: { id },
        data: { status },
      });
      return toDomainEvent(raw);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
        return undefined;
      }
      throw e;
    }
  }

  async getDashboardData(): Promise<OrganizerDashboardData> {
    const now = new Date();
    const allEvents = await this.findAll();

    return allEvents.reduce((acc, event) => {
      const eventDate = new Date(event.endDatetime);

      if (event.status === "draft") {
        acc.drafts.push(event);
      } else if (event.status === "cancelled") {
        acc.cancelled.push(event);
      } else if (event.status === "published") {
        if (eventDate < now) {
          acc.past.push(event);
        } else {
          acc.published.push(event);
        }
      }

      return acc;
    }, { drafts: [], published: [], cancelled: [], past: [] } as OrganizerDashboardData);
  }

  async getEventsByOrganizer(organizerId: string): Promise<OrganizerDashboardData> {
    const now = new Date();
    const rows = await this.prisma.event.findMany({ where: { organizerId } });
    const events = rows.map(toDomainEvent);

    return events.reduce((acc, event) => {
      const eventDate = new Date(event.endDatetime);

      if (event.status === "draft") {
        acc.drafts.push(event);
      } else if (event.status === "cancelled") {
        acc.cancelled.push(event);
      } else if (event.status === "published") {
        if (eventDate < now) {
          acc.past.push(event);
        } else {
          acc.published.push(event);
        }
      }

      return acc;
    }, { drafts: [], published: [], cancelled: [], past: [] } as OrganizerDashboardData);
  }

  async getArchivedEvents(category?: string): Promise<Event[]> {
    const now = new Date();
    const rows = await this.prisma.event.findMany({
      where: {
        status: "published",
        endDatetime: { lt: now },
        ...(category ? { category } : {}),
      },
      orderBy: { endDatetime: "desc" },
    });
    return rows.map(toDomainEvent);
  }
}

export function CreatePrismaEventRepository(prisma: PrismaClient): IEventRepository {
  return new PrismaEventRepository(prisma);
}
