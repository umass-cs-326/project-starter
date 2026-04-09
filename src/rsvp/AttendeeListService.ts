import { Ok, Err, type Result } from "../lib/result";
import type { IEventRepository } from "../events/Event";
import type { IRsvpRepository } from "./RsvpRepository";
import type { IGroupedAttendees, IAttendeeEntry } from "./Rsvp";
import { EventNotFound, UnauthorizedAttendeeList, type AttendeeListError } from "./errors";
import type { IUserRepository } from "../auth/UserRepository";

export interface IAttendeeListService {
  getGroupedAttendees(
    eventId: string,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<Result<IGroupedAttendees, AttendeeListError>>;
}

class AttendeeListService implements IAttendeeListService {
  constructor(
    private readonly eventRepo: IEventRepository,
    private readonly rsvpRepo: IRsvpRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async getGroupedAttendees(
    eventId: string,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<Result<IGroupedAttendees, AttendeeListError>> {
    // 1. Verify the event exists.
    const event = await this.eventRepo.findById(eventId);
    if (!event) {
      return Err(EventNotFound(eventId));
    }

    // 2. Enforce access: only the organizer or an admin may view the list.
    const isOrganizer = event.organizerId === requestingUserId;
    const isAdmin = requestingUserRole === "admin";
    if (!isOrganizer && !isAdmin) {
      return Err(UnauthorizedAttendeeList());
    }

    // 3. Fetch RSVPs for this event.
    const rsvps = await this.rsvpRepo.findByEventId(eventId);

    // 4. Enrich each RSVP with the attendee's display name.
    const entries: IAttendeeEntry[] = [];
    for (const rsvp of rsvps) {
      const userResult = await this.userRepo.findById(rsvp.userId);
      const displayName =
        userResult.ok && userResult.value
          ? userResult.value.displayName
          : "Unknown User";
      entries.push({
        userId: rsvp.userId,
        displayName,
        status: rsvp.status,
        createdAt: rsvp.createdAt,
      });
    }

    // 5. Group by status, sorted by createdAt ascending within each group.
    const byStatus = (status: IAttendeeEntry["status"]) =>
      entries
        .filter((e) => e.status === status)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    return Ok({
      attending: byStatus("attending"),
      waitlisted: byStatus("waitlisted"),
      cancelled: byStatus("cancelled"),
    });
  }
}

export function CreateAttendeeListService(
  eventRepo: IEventRepository,
  rsvpRepo: IRsvpRepository,
  userRepo: IUserRepository,
): IAttendeeListService {
  return new AttendeeListService(eventRepo, rsvpRepo, userRepo);
}
