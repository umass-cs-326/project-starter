import { Err, Ok, type Result } from "../lib/result";
import type { IRsvpRepository } from "../repository/RsvpRepository";
import type { IEventRepository } from "../repository/EventRepository";
import type { Rsvp, MemberDashboardData, RsvpWithEvent } from "../types/rsvp";
import type { ActingUser } from "../events/EventService";
import {
  RsvpNotFoundError,
  UnauthorizedRsvpError,
  InvalidRsvpStateError,
  type RsvpError,
} from "./errors";

export interface IRsvpService {
  /**
   * Returns the member's RSVP dashboard data: upcoming RSVPs (attending or
   * waitlisted for future published events, sorted ASC) and past/cancelled
   * RSVPs (sorted DESC by event start time).
   *
   * Returns UnauthorizedRsvpError if the actor is not a member.
   */
  getMemberDashboard(
    userId: string,
    actor: ActingUser,
  ): Promise<Result<MemberDashboardData, RsvpError>>;

  /**
   * Cancels a specific RSVP. The actor must own the RSVP unless they are
   * an admin. Returns InvalidRsvpStateError if already cancelled.
   */
  cancelRsvp(
    rsvpId: string,
    actor: ActingUser,
  ): Promise<Result<Rsvp, RsvpError>>;
}

class RsvpService implements IRsvpService {
  constructor(
    private readonly rsvps: IRsvpRepository,
    private readonly events: IEventRepository,
  ) {}

  /**
   * An RSVP is "upcoming" when the member has an active status (attending or
   * waitlisted), the event is published, and the event has not yet started.
   */
  private isUpcomingRsvp(entry: RsvpWithEvent, now: Date): boolean {
    const { rsvp, event } = entry;
    return (
      (rsvp.status === "attending" || rsvp.status === "waitlisted") &&
      event.status === "published" &&
      event.startDatetime.getTime() >= now.getTime()
    );
  }

  async getMemberDashboard(
    userId: string,
    actor: ActingUser,
  ): Promise<Result<MemberDashboardData, RsvpError>> {
    if (actor.role !== "member") {
      return Err(
        UnauthorizedRsvpError("Only members can view the RSVP dashboard."),
      );
    }

    const rsvps = await this.rsvps.findByUserId(userId);
    const now = new Date();

    // Join each RSVP with its event; skip orphaned RSVPs for deleted events.
    const joined: RsvpWithEvent[] = [];
    for (const rsvp of rsvps) {
      const event = await this.events.findById(rsvp.eventId);
      if (event) {
        joined.push({ rsvp, event });
      }
    }

    const upcoming = joined
      .filter((entry) => this.isUpcomingRsvp(entry, now))
      .sort(
        (a, b) =>
          a.event.startDatetime.getTime() - b.event.startDatetime.getTime(),
      );

    const past = joined
      .filter((entry) => !this.isUpcomingRsvp(entry, now))
      .sort(
        (a, b) =>
          b.event.startDatetime.getTime() - a.event.startDatetime.getTime(),
      );

    return Ok({ upcoming, past });
  }

  async cancelRsvp(
    rsvpId: string,
    actor: ActingUser,
  ): Promise<Result<Rsvp, RsvpError>> {
    const rsvp = await this.rsvps.findById(rsvpId);

    if (!rsvp) {
      return Err(RsvpNotFoundError("RSVP not found."));
    }

    if (actor.role !== "admin" && actor.userId !== rsvp.userId) {
      return Err(UnauthorizedRsvpError("You can only cancel your own RSVPs."));
    }

    if (rsvp.status === "cancelled") {
      return Err(InvalidRsvpStateError("This RSVP is already cancelled."));
    }

    const updated = await this.rsvps.updateStatus(rsvpId, "cancelled");
    if (!updated) {
      return Err(RsvpNotFoundError("RSVP not found."));
    }

    return Ok(updated);
  }
}

export function CreateRsvpService(
  rsvps: IRsvpRepository,
  events: IEventRepository,
): IRsvpService {
  return new RsvpService(rsvps, events);
}
