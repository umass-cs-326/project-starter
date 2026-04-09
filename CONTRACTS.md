getEventsByOrganizer(userId: string)
Description: Retrieves all events owned by a specific user, grouped by status.

Parameters: * userId: Unique ID of the organizer (from session).

Return Type: Result<OrganizerDashboardData, Error>

Success Value: ```typescript
{
drafts: Event[],
published: Event[],
cancelled: Event[],
past: Event[]
}

Possible Errors: * UnauthorizedError: User session is invalid.
InvalidUserError: User ID is not found.


getAttendeesByEvent(eventId: string, requesterId: string)
Description: Returns a list of all users who have RSVP'd to a specific event.

Parameters: * eventId: The ID of the event.

requesterId: The ID of the user making the request (to verify ownership).

Return Type: Result<AttendeeListItem[], Error>

Success Value:

TypeScript
Array<{
  userId: string,
  displayName: string,
  status: 'going' | 'waitlisted',
  rsvpDate: Date
}>
Possible Errors:

NotFoundError: Event ID does not exist.

ForbiddenError: Requester is not the owner of this event.
