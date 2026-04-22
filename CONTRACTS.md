# CONTRACTS

This file defines shared service-layer interfaces that other features depend on.
All methods return `Result<T, E>` and must remain stable unless the team agrees to a contract change.

## Shared Contracts

### Feature 1: Event Creation

Method Signature:
```typescript
createEvent(input: CreateEventInput, organizerId: string): Result<Event, EventError>
```

Return Type: `Result<Event, EventError>`

Description:
Validates event creation form input and creates a draft event owned by the authenticated organizer.

Parameters:
* `input`: Event creation form data submitted from the UI.
  * `title`: Event title.
  * `description`: Event description.
  * `location`: Event location.
  * `category`: Event category.
  * `startDatetime`: ISO-like datetime string from the form.
  * `endDatetime`: ISO-like datetime string from the form.
* `organizerId`: Unique ID of the organizer from the authenticated session.

Success Result (`ok: true` value):
```typescript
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

Named Errors (`ok: false` error):
* `ValidationError`: Title is required.
* `ValidationError`: Description is required.
* `ValidationError`: Location is required.
* `ValidationError`: Category is required.
* `ValidationError`: Organizer is required.
* `ValidationError`: Start time is required.
* `ValidationError`: End time is required.
* `ValidationError`: End time must be after start time.

### Feature 2: Event Detail Page

Method Signature:
```typescript
getEventDetailById(eventId: string, actor: ActingUser): Result<EventDetailViewData, EventLifecycleError>
```

Return Type: `Result<EventDetailViewData, EventLifecycleError>`

Description:
Looks up a single event by ID and enriches it with the organizer's display name for the detail page.
Draft events are hidden from users who are not the organizer or an admin.

Parameters:
* `eventId`: The UUID of the event to look up.
* `actor`: The authenticated user making the request, with `userId` and `role`.

Success Result (`ok: true` value):
```typescript
{
  event: Event,         // full event record
  organizerName: string // display name of the organizer (falls back to "Unknown Organizer")
}
```

Named Errors (`ok: false` error):
* `EventNotFoundError`: Event ID does not exist.
* `UnauthorizedEventLifecycleError`: Acting user is not permitted to view this draft event.

### Feature 8: Organizer Event Dashboard

Method Signature:
```typescript
getEventsByOrganizer(userId: string): Result<OrganizerDashboardData, Error>
```

Return Type: `Result<OrganizerDashboardData, Error>`

Description:
Retrieves all events owned by a specific user, grouped by status.

Parameters:
* `userId`: Unique ID of the organizer (from session).

Success Result (`ok: true` value):
```typescript
{
  drafts: Event[],
  published: Event[],
  cancelled: Event[],
  past: Event[]
}
```

Named Errors (`ok: false` error):
* `UnauthorizedError`: User session is invalid.
* `InvalidUserError`: User ID is not found.

### Feature 12: Attendee List (Organizer)

Method Signature:
```typescript
getAttendeesByEvent(eventId: string, requesterId: string): Result<AttendeeListItem[], Error>
```

Return Type: `Result<AttendeeListItem[], Error>`

Description:
Returns a list of all users who have RSVP'd to a specific event.

Parameters:
* `eventId`: The ID of the event.
* `requesterId`: The ID of the user making the request (to verify ownership).

Success Result (`ok: true` value):
```typescript
Array<{
  userId: string,
  displayName: string,
  status: 'going' | 'waitlisted',
  rsvpDate: Date
}>
```

Named Errors (`ok: false` error):
* `NotFoundError`: Event ID does not exist.
* `ForbiddenError`: Requester is not the owner of this event.

## Sprint 1 Planned Feature Contracts

### Feature 3: Event Editing

Method Signature:
```typescript
editEvent(eventId: string, input: EditEventInput, actor: ActingUser): Result<Event, EventError | EventLifecycleError>
```

Return Type: `Result<Event, EventError | EventLifecycleError>`

Description:
Updates an existing event when the acting user is authorized and the event is editable.
Organizers may edit their own events. Admins may edit any event.
Editing is rejected for cancelled and past events.

Parameters:
* `eventId`: The ID of the event to update.
* `input`: Event edit form data submitted from the UI.
  * `title`: Event title.
  * `description`: Event description.
  * `location`: Event location.
  * `category`: Event category.
  * `startDatetime`: ISO-like datetime string from the form.
  * `endDatetime`: ISO-like datetime string from the form.
* `actor`: Authenticated user identity passed from controller.
  * `userId`: Unique ID of acting user.
  * `role`: `'member' | 'organizer' | 'admin'`.

Success Result (`ok: true` value):
```typescript
{
  id: string,
  title: string,
  description: string,
  location: string,
  category: string,
  status: 'draft' | 'published',
  organizerId: string,
  startDatetime: Date,
  endDatetime: Date,
  createdAt: Date,
  updatedAt: Date
}
```

Named Errors (`ok: false` error):
* `EventNotFoundError`: Event ID does not exist.
* `UnauthorizedEventLifecycleError`: Acting user is not permitted to edit this event.
* `InvalidEventStateTransitionError`: Cancelled events cannot be edited.
* `InvalidEventStateTransitionError`: Past events cannot be edited.
* `ValidationError`: Title is required.
* `ValidationError`: Description is required.
* `ValidationError`: Location is required.
* `ValidationError`: Category is required.
* `ValidationError`: Start time is required.
* `ValidationError`: End time is required.
* `ValidationError`: End time must be after start time.

### Feature 5: Event Publishing

Method Signature:
```typescript
publishEvent(eventId: string, actor: ActingUser): Result<Event, EventLifecycleError>
```

Return Type: `Result<Event, EventLifecycleError>`

Description:
Transitions an event from draft to published when the acting user is authorized and the transition is valid.

Parameters:
* `eventId`: The ID of the event to publish.
* `actor`: Authenticated user identity passed from controller.
  * `userId`: Unique ID of acting user.
  * `role`: `'member' | 'organizer' | 'admin'`.

Success Result (`ok: true` value):
```typescript
{
  id: string,
  status: 'published',
  updatedAt: Date
}
```

Named Errors (`ok: false` error):
* `EventNotFoundError`: Event ID does not exist.
* `UnauthorizedEventLifecycleError`: Acting user is not permitted to publish this event.
* `InvalidEventStateTransitionError`: Event is not in draft state.
* `InvalidEventStateTransitionError`: Past events cannot be published.
* `InvalidEventStateTransitionError`: Cancelled events cannot be published.

### Feature 5: Event Cancellation

Method Signature:
```typescript
cancelEvent(eventId: string, actor: ActingUser): Result<Event, EventLifecycleError>
```

Return Type: `Result<Event, EventLifecycleError>`

Description:
Transitions an event from published to cancelled when the acting user is authorized and the transition is valid.
Admins can cancel any event.

Parameters:
* `eventId`: The ID of the event to cancel.
* `actor`: Authenticated user identity passed from controller.
  * `userId`: Unique ID of acting user.
  * `role`: `'member' | 'organizer' | 'admin'`.

Success Result (`ok: true` value):
```typescript
{
  id: string,
  status: 'cancelled',
  updatedAt: Date
}
```

Named Errors (`ok: false` error):
* `EventNotFoundError`: Event ID does not exist.
* `UnauthorizedEventLifecycleError`: Acting user is not permitted to cancel this event.
* `InvalidEventStateTransitionError`: Event is not in published state.
* `InvalidEventStateTransitionError`: Past events cannot be cancelled.
* `InvalidEventStateTransitionError`: Cancelled events cannot be cancelled again.


