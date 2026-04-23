# Interface Contracts

All service methods follow the Result<T, E> pattern from `src/lib/result.ts`.
Changes to any contract below require team discussion before implementation.
Undiscussed changes that force any teammate to rewrite working code =
Integration Compromise (-10 pts).

---

## EventService.createEvent(input)

**Owner:** Taha Kiani (Feature 1)

**Parameters:**
```ts
{
  title: string;
  description: string;
  location: string;
  category: string;
  startDatetime: string;  // ISO datetime string e.g. "2030-06-01T10:00"
  endDatetime: string;    // must be after startDatetime
  capacity?: number;      // omit or leave blank for unlimited
  organizerId: string;
  organizerName: string;
}
```

**Success:** `Ok(Event)` where Event is:
```ts
{
  id: string;             // UUID generated at creation
  title: string;
  description: string;
  location: string;
  category: string;
  status: "draft";        // always draft on creation
  capacity?: number;
  startDatetime: string;
  endDatetime: string;
  organizerId: string;
  organizerName: string;
  attendeeCount: number;  // always 0 on creation
}
```

**Errors:**

| Error name | When it occurs | HTTP status |
|---|---|---|
| `{ name: "InvalidInput", message: "Title is required." }` | title is blank | 400 |
| `{ name: "InvalidInput", message: "Location is required." }` | location is blank | 400 |
| `{ name: "InvalidInput", message: "Category is required." }` | category is blank | 400 |
| `{ name: "InvalidInput", message: "Start and end times are required." }` | either datetime missing | 400 |
| `{ name: "InvalidInput", message: "End time must be after start time." }` | endDatetime ≤ startDatetime | 400 |
| `{ name: "InvalidInput", message: "Capacity must be at least 1." }` | capacity < 1 | 400 |

**Access control** (enforced in controller, not service):
- `role: "user"` → 403 before service is called
- `role: "staff"` or `"admin"` → allowed

---

## EventRepository.findById(id)

**Owner:** Taha Kiani (Feature 1)

**Parameters:** `id: string`

**Returns:** `Promise<Result<Event | null, string>>`
- Returns `Ok(event)` if found
- Returns `Ok(null)` if not found — never returns `Err` for missing events

---

## EventRepository.findAll()

**Owner:** Taha Kiani (Feature 1)

**Returns:** `Promise<Result<Event[], string>>`
- Returns `Ok([])` for empty store — never throws

---

## AttendeeService.getAttendeeList(...)

**Owner:** Taha Kiani (Feature 12)

**Parameters:**
```ts
eventId: string,
requestingUserId: string,
requestingUserRole: string,            // "admin" | "staff" | "user"
getUserDisplayName: (userId: string) => string  // injected by controller
```

**Success:** `Ok(AttendeeListResult)` where:
```ts
{
  eventId: string;
  eventTitle: string;
  going: EnrichedRSVP[];       // sorted by createdAt ascending
  waitlisted: EnrichedRSVP[];  // sorted by createdAt ascending
  cancelled: EnrichedRSVP[];   // sorted by createdAt ascending
}
// EnrichedRSVP = IRSVPRecord & { displayName: string }
```

**Errors:**

| Error name | When it occurs | HTTP status |
|---|---|---|
| `{ name: "EventNotFound", message: "Event not found." }` | no event with that id | 404 |
| `{ name: "Forbidden", message: "Only the event organizer or an admin can view the attendee list." }` | user is not organizer and not admin | 403 |

**Access control logic:**
- `role: "admin"` → always allowed
- `role: "staff"` or `"user"` where `userId === event.organizerId` → allowed
- all others → `Forbidden` error

---

## IRSVPRepository.findByEventId(eventId)

**Owner:** Derek Salguero (Feature 4)
**Needed by:** Feature 12

**Parameters:** `eventId: string`

**Returns:** `Promise<Result<IRSVPRecord[], RSVPError>>`
- Returns `Ok([])` for events with no RSVPs — never returns Err for empty

where `IRSVPRecord` is:
```ts
{
  id: string;       // UUID — required by Feature 12
  eventId: string;
  userId: string;
  status: "going" | "waitlisted" | "cancelled";
  createdAt: Date;  // required by Feature 12 for sort order
}
```

> ⚠️ `id` and `createdAt` are load-bearing for Feature 12.
> Do not remove or rename them without notifying Feature 12 owner.
```
