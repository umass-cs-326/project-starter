createEvent(input: CreateEventInput, organizerId: string)
Description: Validates event creation form input and creates a draft event owned by the authenticated organizer.

Parameters:
* input: Event creation form data submitted from the UI.
  * title: Event title.
  * description: Event description.
  * location: Event location.
  * category: Event category.
  * startDatetime: ISO-like datetime string from the form.
  * endDatetime: ISO-like datetime string from the form.
* organizerId: Unique ID of the organizer from the authenticated session.

Return Type: Result<Event, EventError>

Success Value: ```typescript
{
  id: string,
  title: string,
  description: string,
  location: string,
  category: string,
  status: 'draft',
  organizerId: string,
  startDatetime: Date,
  endDatetime: Date,
  createdAt: Date,
  updatedAt: Date
}
```

Possible Errors:
* ValidationError: Title is required.
* ValidationError: Description is required.
* ValidationError: Location is required.
* ValidationError: Category is required.
* ValidationError: Organizer is required.
* ValidationError: Start time is required.
* ValidationError: End time is required.
* ValidationError: End time must be after start time.


getEventsByOrganizer(userId: string)
Description: Retrieves all events owned by a specific user, grouped by status.

Parameters:
* userId: Unique ID of the organizer (from session).

Return Type: Result<OrganizerDashboardData, Error>

Success Value: ```typescript
{
  drafts: Event[],
  published: Event[],
  cancelled: Event[],
  past: Event[]
}
```

Possible Errors:
* UnauthorizedError: User session is invalid.
* InvalidUserError: User ID is not found.


getAttendeesByEvent(eventId: string, requesterId: string)
Description: Returns a list of all users who have RSVP'd to a specific event.

Parameters:
* eventId: The ID of the event.
* requesterId: The ID of the user making the request (to verify ownership).

Return Type: Result<AttendeeListItem[], Error>

Success Value: ```typescript
Array<{
  userId: string,
  displayName: string,
  status: 'going' | 'waitlisted',
  rsvpDate: Date
}>
```

Possible Errors:
* NotFoundError: Event ID does not exist.
* ForbiddenError: Requester is not the owner of this event.
