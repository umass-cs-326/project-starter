import type { Event } from "./event";

/**
 * RsvpStatus defines the states an RSVP record can be in.
 */
export type RsvpStatus = "attending" | "waitlisted" | "cancelled";

/**
 * The core Rsvp entity linking a member to an event.
 */
export interface Rsvp {
  id: string;
  userId: string;
  eventId: string;
  status: RsvpStatus;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * A joined view of an RSVP with its associated event, used by the dashboard.
 */
export interface RsvpWithEvent {
  rsvp: Rsvp;
  event: Event;
}

/**
 * Feature 7 specific: View model returned by the service so the controller
 * can render the member RSVP dashboard with two grouped sections.
 */
export interface MemberDashboardData {
  /** Upcoming events the member plans to attend or is waitlisted for, sorted by startDatetime ASC. */
  upcoming: RsvpWithEvent[];
  /** Past or cancelled RSVPs, sorted by startDatetime DESC. */
  past: RsvpWithEvent[];
}
