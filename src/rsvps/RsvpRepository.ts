import { randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import type { Rsvp, RsvpStatus, RsvpWithEvent } from "../types/rsvp";
import type { Event, EventStatus } from "../types/event";
import type { IEventRepository } from "../events/EventRepository";

export interface CreateRsvpInput {
  userId: string;
  eventId: string;
  status: RsvpStatus;
}

export interface IRsvpRepository {
  findById(id: string): Promise<Rsvp | undefined>;
  findByUserId(userId: string): Promise<Rsvp[]>;
  findByUserIdWithEvents(userId: string): Promise<RsvpWithEvent[]>;
  findByUserIdAndEventId(userId: string, eventId: string): Promise<Rsvp | undefined>;
  save(rsvp: Rsvp): Promise<Rsvp>;
  updateStatus(rsvpId: string, status: RsvpStatus): Promise<Rsvp | undefined>;
}

class InMemoryRsvpRepository implements IRsvpRepository {
  private readonly rsvps = new Map<string, Rsvp>();

  constructor(private readonly eventRepo?: IEventRepository) {}

  async findById(id: string): Promise<Rsvp | undefined> {
    return this.rsvps.get(id);
  }

  async findByUserId(userId: string): Promise<Rsvp[]> {
    return Array.from(this.rsvps.values()).filter((r) => r.userId === userId);
  }

  async findByUserIdWithEvents(userId: string): Promise<RsvpWithEvent[]> {
    if (!this.eventRepo) return [];
    const rsvps = Array.from(this.rsvps.values()).filter((r) => r.userId === userId);
    const result: RsvpWithEvent[] = [];
    for (const rsvp of rsvps) {
      const event = await this.eventRepo.findById(rsvp.eventId);
      if (event) result.push({ rsvp, event });
    }
    return result;
  }

  async findByUserIdAndEventId(
    userId: string,
    eventId: string,
  ): Promise<Rsvp | undefined> {
    return Array.from(this.rsvps.values()).find(
      (r) => r.userId === userId && r.eventId === eventId,
    );
  }

  async save(rsvp: Rsvp): Promise<Rsvp> {
    this.rsvps.set(rsvp.id, rsvp);
    return rsvp;
  }

  async updateStatus(rsvpId: string, status: RsvpStatus): Promise<Rsvp | undefined> {
    const existing = this.rsvps.get(rsvpId);
    if (!existing) {
      return undefined;
    }
    const updated: Rsvp = { ...existing, status, updatedAt: new Date() };
    this.rsvps.set(rsvpId, updated);
    return updated;
  }
}

export function CreateInMemoryRsvpRepository(events?: IEventRepository): IRsvpRepository {
  return new InMemoryRsvpRepository(events);
}



/**
 * Seeds the repository with an initial set of RSVPs for development/testing.
 * Call this in composition when running in development mode.
 */
export async function seedRsvpRepository(
  repo: IRsvpRepository,
  seeds: Array<{ userId: string; eventId: string; status: RsvpStatus }>,
): Promise<void> {
  const now = new Date();
  for (const seed of seeds) {
    const rsvp: Rsvp = {
      id: randomUUID(),
      userId: seed.userId,
      eventId: seed.eventId,
      status: seed.status,
      createdAt: now,
      updatedAt: now,
    };
    await repo.save(rsvp);
  }
}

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

// Prisma-backed implementation

function toDomainRsvp(raw: {
  id: string;
  userId: string;
  eventId: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}): Rsvp {
  return {
    id: raw.id,
    userId: raw.userId,
    eventId: raw.eventId,
    status: raw.status as RsvpStatus,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

class PrismaRsvpRepository implements IRsvpRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<Rsvp | undefined> {
    const raw = await this.prisma.rsvp.findUnique({ where: { id } });
    return raw ? toDomainRsvp(raw) : undefined;
  }

  async findByUserId(userId: string): Promise<Rsvp[]> {
    const rows = await this.prisma.rsvp.findMany({ where: { userId } });
    return rows.map(toDomainRsvp);
  }

  async findByUserIdWithEvents(userId: string): Promise<RsvpWithEvent[]> {
    const rows = await this.prisma.rsvp.findMany({
      where: { userId },
      include: { event: true },
    });
    return rows.map((row) => ({
      rsvp: toDomainRsvp(row),
      event: toDomainEvent(row.event),
    }));
  }

  // findByUserIdAndEventId, save, and updateStatus added in next commit
   async findByUserIdAndEventId(
    userId: string,
    eventId: string,
  ): Promise<Rsvp | undefined> {
    const raw = await this.prisma.rsvp.findUnique({
      where: { userId_eventId: { userId, eventId } },
    });
    return raw ? toDomainRsvp(raw) : undefined;
  }

  async save(rsvp: Rsvp): Promise<Rsvp> {
    const raw = await this.prisma.rsvp.upsert({
      where: { userId_eventId: { userId: rsvp.userId, eventId: rsvp.eventId } },
      create: {
        id: rsvp.id,
        userId: rsvp.userId,
        eventId: rsvp.eventId,
        status: rsvp.status,
        createdAt: rsvp.createdAt,
      },
      update: {
        status: rsvp.status,
      },
    });
    return toDomainRsvp(raw);
  }

  async updateStatus(
    rsvpId: string,
    status: RsvpStatus,
  ): Promise<Rsvp | undefined> {
    try {
      const raw = await this.prisma.rsvp.update({
        where: { id: rsvpId },
        data: { status },
      });
      return toDomainRsvp(raw);
    } catch (e) {
      const { Prisma } = await import("@prisma/client");
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2025"
      ) {
        return undefined;
      }
      throw e;
      }
    }
  }

  export function CreatePrismaRsvpRepository(prisma: PrismaClient): IRsvpRepository {
    return new PrismaRsvpRepository(prisma);
  }