# Course enrollment and waitlist

Small synchronous TypeScript service for course enrollment, prerequisite validation, per-course waitlists, FIFO promotion, and drops. It uses in-memory maps and sets only.

## Requirements

- Node.js 18 or newer
- npm

## Install and run

```sh
npm install
npm run build
npm test
```

GitHub Actions also runs the build and tests on pushes and pull requests, and supports manual runs. Each Actions run adds **Positive scenarios** and **Negative scenarios** tables to the run summary, showing each scenario's test data, expected result, and whether its Jest assertions passed. Open the run and expand the **Summary** section to review the tables.

## Example

```ts
import { EnrollmentService } from './src';

const service = new EnrollmentService();
service.addCourse({ id: 'intro', capacity: 10 });
service.addCourse({ id: 'systems', capacity: 1, prerequisites: ['intro'] });
service.addLearner({ id: 'learner-1', completedCourses: ['intro'] });
service.addLearner({ id: 'learner-2' });

service.enroll('systems', 'learner-1'); // enrolled
service.enroll('systems', 'learner-2'); // waitlisted
service.drop('systems', 'learner-1');   // promotes next eligible learner; null if none is eligible
console.log(service.getCourse('systems'));
```

An ineligible learner can be waitlisted. Promotion scans the queue in FIFO order, skips ineligible learners without removing or reordering them, and promotes the first eligible learner. Use `completeCourse(learnerId, courseId)` to record newly completed prerequisites.

Public methods validate inputs and throw `EnrollmentError` with a stable `code`. See [DESIGN_SPECIFICATION.md](DESIGN_SPECIFICATION.md) for semantics, invariants, and limitations. See [AI_USAGE_LOG.md](AI_USAGE_LOG.md) for a factual record of assistance used on this assessment.
