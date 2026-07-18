# Domain Model

```mermaid
erDiagram
  User ||--o{ Membership : holds
  Organization ||--o{ Membership : contains
  Organization ||--o{ Resource : owns
  Organization ||--o{ Customer : owns
  Organization ||--o{ Booking : scopes
  Organization ||--o{ WaitlistEntry : scopes
  Organization ||--o{ AuditLog : records
  Resource ||--o{ AvailabilityRule : uses
  Resource ||--o{ AvailabilityException : blocks
  Resource ||--o{ Booking : schedules
  Resource ||--o{ WaitlistEntry : queues
  Customer ||--o{ Booking : attends
  Customer ||--o{ WaitlistEntry : requests
  Membership ||--o{ Booking : creates
  Membership ||--o{ WaitlistEntry : creates
  Booking ||--o| WaitlistEntry : promotedFrom
```

## Entities

### User
- Schema/model: `prisma/schema.prisma` — `model User`
- Primary service owner: `src/services/sessionService.ts` — `SessionService.resolveSession()`
- Notes: platform-wide identity, then narrowed into an organization session through a membership lookup.

### Organization
- Schema/model: `prisma/schema.prisma` — `model Organization`
- Primary service owner: `src/services/sessionService.ts` — `SessionService.resolveSession()`
- Notes: the tenant boundary. Every tenant-owned repository query uses `organizationId`.

### Membership
- Schema/model: `prisma/schema.prisma` — `model Membership`
- Primary service owner: `src/services/sessionService.ts` — `SessionService.resolveSession()`
- Notes: ties a `User` to an `Organization` with an org-level role like `SCHEDULER` or `VIEWER`.

### Resource
- Schema/model: `prisma/schema.prisma` — `model Resource`
- Primary service owner: `src/services/resourceService.ts` — `ResourceService.createResource()`
- Notes: bookable asset with a timezone, slot interval, lead time, and weekly rules.

### AvailabilityRule
- Schema/model: `prisma/schema.prisma` — `model AvailabilityRule`
- Primary service owner: `src/services/availabilityService.ts` — `AvailabilityService.listAvailability()`
- Notes: recurring weekly windows that define when a resource can be booked.

### AvailabilityException
- Schema/model: `prisma/schema.prisma` — `model AvailabilityException`
- Primary service owner: `src/services/bookingService.ts` — `BookingService.loadSchedulingContext()`
- Notes: hard blocks that override recurring rules for a specific UTC interval.

### Customer
- Schema/model: `prisma/schema.prisma` — `model Customer`
- Primary service owner: `src/services/customerService.ts` — `CustomerService.listCustomers()`
- Notes: tenant-scoped participant record used by bookings and waitlist entries.

### Booking
- Schema/model: `prisma/schema.prisma` — `model Booking`
- Primary service owner: `src/services/bookingService.ts` — `createBooking()`, `rescheduleBooking()`, `cancelBooking()`
- Notes: stores both UTC timestamps and the submitted local timestamps so operators can reason about the original booking context.

### WaitlistEntry
- Schema/model: `prisma/schema.prisma` — `model WaitlistEntry`
- Primary service owner: `src/services/waitlistService.ts` — `WaitlistService.createEntry()`
- Notes: records acceptable windows for a resource/date pair and can be promoted after a cancellation.

### AuditLog
- Schema/model: `prisma/schema.prisma` — `model AuditLog`
- Primary service owner: `src/repositories/auditLogRepository.ts` — `AuditLogRepository.create()`
- Notes: append-only record of state-changing actions like `booking.created`, `booking.canceled`, and `waitlist.promoted`.
