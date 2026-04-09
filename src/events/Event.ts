// Minimal Event type shared across features.
// The full Event feature (create/list/detail) is handled by other team members.
// This stub gives Feature 12 and Feature 13 enough to reference an event.

export interface IEvent {
  id: string;
  title: string;
  organizerId: string; // userId of the organizer (staff role)
  status: "draft" | "published" | "cancelled";
  createdAt: Date;
}

export interface IEventRepository {
  findById(id: string): Promise<IEvent | null>;
}
