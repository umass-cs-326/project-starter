import { randomUUID } from "node:crypto";
import type { Rsvp, RsvpStatus, RsvpWithEvent } from "../types/rsvp";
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

