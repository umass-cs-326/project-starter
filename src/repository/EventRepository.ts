import { Event, EventStatus } from '../types/event';

/**
 * In-memory store for Events.
 * Using a Map ensures O(1) lookup by ID, mimicking a Primary Key.
 */
const events = new Map<string, Event>();

export const EventRepository = {
  /**
   * For Feature 12: Used to verify the event exists and 
   * check ownership before showing the attendee list.
   */
  async findById(id: string): Promise<Event | undefined> {
    return events.get(id);
  },

  /**
   * For Feature 8: Retrieves all events for the dashboard.
   * The Service layer will handle the grouping logic.
   */
  async findByOrganizerId(organizerId: string): Promise<Event[]> {
    return Array.from(events.values()).filter(
      (event) => event.organizerId === organizerId
    );
  },

  /**
   * Helper for Sprint 1 manual testing: 
   * Allows you to seed data into the in-memory Map.
   */
  async save(event: Event): Promise<Event> {
    events.set(event.id, event);
    return event;
  },

  /**
   * For Feature 12: Often useful if you need to 
   * check the count of events or list all (for debugging).
   */
  async findAll(): Promise<Event[]> {
    return Array.from(events.values());
  }
};