import type { IRsvp } from "./Rsvp";

export interface IRsvpRepository {
  findByEventId(eventId: string): Promise<IRsvp[]>;
}
