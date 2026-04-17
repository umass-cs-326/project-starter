/**
 * EventStatus defines the finite states an event can be in.
 * Using a Union Type prevents typos like 'past-event' vs 'past'.
 */
export type EventStatus = 'draft' | 'published' | 'cancelled' | 'past';

/**
 * The core Event entity.
 * This matches the "Core Shapes" required for Sprints 1-3.
 */
export interface Event {
  id: string;              // Unique identifier (UUID or string)
  title: string;
  description: string;
  location: string;
  category: string;
  status: EventStatus;

  organizerId: string;     // User ID from the session
  
  startDatetime: Date;
  endDatetime: Date;
  
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Feature 8 specific: A helper type for the Service to return
 * so the Controller can easily render the grouped dashboard.
 */
export interface EventDashboardData {
  drafts: Event[];
  published: Event[];
  cancelled: Event[];
  past: Event[];
}

export type EventListTimeframe = "all" | "week" | "weekend";

export interface EventListFilters {
  category: string;
  timeframe: EventListTimeframe;
}

export interface EventListViewData {
  events: Event[];
  filters: EventListFilters;
  availableCategories: string[];
}

/**
 * Feature 2: View model returned by getEventDetailById.
 * Enriches the core Event with the organizer's display name
 * so the detail template does not need a separate user lookup.
 */
export interface EventDetailViewData {
  event: Event;
  organizerName: string;
}
