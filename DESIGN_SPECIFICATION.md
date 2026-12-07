# Design specification

## Scope

An in-process, synchronous TypeScript library for course enrollment. It supports course and learner registration, prerequisite checks, duplicate prevention, per-course waitlists, FIFO promotion with ineligible skips, and drops. It intentionally has no HTTP layer, frontend, persistence, authentication, or deployment configuration.

## Rules and behavior

- Course and learner identifiers are trimmed, non-empty strings and unique in their respective namespaces.
- Capacity is a non-negative safe integer. A course may only name already registered prerequisite courses and cannot require itself.
- Learners can be registered with completed course IDs; completion can later be recorded through `completeCourse`.
- Enrollment is immediate only when a seat exists and all prerequisites are completed. Otherwise the learner is appended to that course's waitlist. Ineligible learners may wait so they can become eligible later.
- A learner cannot have two active requests (enrolled or waitlisted) for the same course.
- Dropping requires an active enrollment. It frees one seat, then promotes the first eligible learner in queue order. Ineligible learners are skipped for this promotion but remain in their original relative queue order.
- Snapshots copy arrays and do not expose mutable repository state. Mutations and reads are synchronous; each method completes before another JavaScript task can interleave.
- `EnrollmentError` provides a stable `code`: `INVALID_REQUEST`, `NOT_FOUND`, `DUPLICATE`, or `NOT_ENROLLED`.

## Structure

`EnrollmentService` owns maps for courses, learners, active enrollment sets and ordered waitlist arrays. This is the in-memory repository and domain service in one small unit, appropriate to the requested scope. `promoteNext` scans without deleting skipped entries and removes only the promoted learner. No asynchronous work occurs inside operations.

## Invariants

1. Every active enrollment and waitlist entry references a registered learner and course.
2. For a course, a learner appears at most once across its active set and queue.
3. Active enrollment count never exceeds capacity.
4. Queue order is stable except when a learner is appended or promoted.
5. A promotion only occurs when the learner satisfies every prerequisite.

## Extension points and limitations

This process-local service is lost on restart and cannot coordinate multiple Node processes. Synchronous execution gives atomicity only within a single JavaScript isolate; it is not a distributed transaction or protection against external mutation. There is no cancellation of a waitlist request, capacity change API, prerequisite cycle detection, audit log, authorization, persistence, or HTTP interface. A production multi-instance service would need transactional storage and concurrency controls, along with operational policies for these omitted behaviors.
