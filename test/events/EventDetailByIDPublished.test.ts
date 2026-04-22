import { CreateEventService } from "../../src/events/EventService";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { CreateInMemoryUserRepository } from "../../src/auth/InMemoryUserRepository";
import type { Event } from "../../src/types/event";
import type { ActingUser } from "../../src/events/EventService";