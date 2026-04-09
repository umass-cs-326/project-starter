export type RsvpStatus = "attending" | "waitlisted" | "cancelled";

export interface IRsvp {
  id: string;
  eventId: string;
  userId: string;
  status: RsvpStatus;
  createdAt: Date;
}

// An RSVP entry enriched with the attendee's display name — used for the list view.
export interface IAttendeeEntry {
  userId: string;
  displayName: string;
  status: RsvpStatus;
  createdAt: Date;
}

// Attendees grouped by status, each group sorted by createdAt ascending.
export interface IGroupedAttendees {
  attending: IAttendeeEntry[];
  waitlisted: IAttendeeEntry[];
  cancelled: IAttendeeEntry[];
}
