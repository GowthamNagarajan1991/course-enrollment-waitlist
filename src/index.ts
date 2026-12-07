export type CourseId = string;
export type LearnerId = string;

export interface Course {
  id: CourseId;
  capacity: number;
  prerequisites: ReadonlySet<CourseId>;
}

export interface Learner {
  id: LearnerId;
  completedCourses: ReadonlySet<CourseId>;
}

export type EnrollmentResult =
  | { status: 'enrolled'; courseId: CourseId; learnerId: LearnerId }
  | { status: 'waitlisted'; courseId: CourseId; learnerId: LearnerId; position: number };

export interface CourseSnapshot {
  courseId: CourseId;
  capacity: number;
  enrolled: LearnerId[];
  waitlist: LearnerId[];
}

export type ErrorCode = 'INVALID_REQUEST' | 'NOT_FOUND' | 'DUPLICATE' | 'NOT_ENROLLED';

export class EnrollmentError extends Error {
  constructor(public readonly code: ErrorCode, message: string) {
    super(message);
    this.name = 'EnrollmentError';
  }
}

/** Synchronous in-memory course enrollment service. Each public operation completes atomically. */
export class EnrollmentService {
  private readonly courses = new Map<CourseId, Course>();
  private readonly learners = new Map<LearnerId, Learner>();
  private readonly enrolled = new Map<CourseId, Set<LearnerId>>();
  private readonly waitlists = new Map<CourseId, LearnerId[]>();

  addCourse(input: { id: string; capacity: number; prerequisites?: Iterable<string> }): void {
    if (input === null || typeof input !== 'object') throw new EnrollmentError('INVALID_REQUEST', 'course must be an object');
    const id = this.validId(input?.id, 'course id');
    if (!Number.isSafeInteger(input.capacity) || input.capacity < 0) {
      throw new EnrollmentError('INVALID_REQUEST', 'capacity must be a non-negative safe integer');
    }
    if (this.courses.has(id)) throw new EnrollmentError('DUPLICATE', `course '${id}' already exists`);
    const prerequisites = new Set(Array.from(input.prerequisites ?? [], prerequisite => this.validId(prerequisite, 'prerequisite course id')));
    for (const prerequisite of prerequisites) {
      if (prerequisite === id) throw new EnrollmentError('INVALID_REQUEST', 'a course cannot require itself');
      if (!this.courses.has(prerequisite)) throw new EnrollmentError('NOT_FOUND', `prerequisite course '${prerequisite}' not found`);
    }
    this.courses.set(id, { id, capacity: input.capacity, prerequisites });
    this.enrolled.set(id, new Set());
    this.waitlists.set(id, []);
  }

  addLearner(input: { id: string; completedCourses?: Iterable<string> }): void {
    if (input === null || typeof input !== 'object') throw new EnrollmentError('INVALID_REQUEST', 'learner must be an object');
    const id = this.validId(input?.id, 'learner id');
    if (this.learners.has(id)) throw new EnrollmentError('DUPLICATE', `learner '${id}' already exists`);
    const completedCourses = new Set(Array.from(input.completedCourses ?? [], courseId => this.validId(courseId, 'completed course id')));
    for (const courseId of completedCourses) {
      if (!this.courses.has(courseId)) throw new EnrollmentError('NOT_FOUND', `course '${courseId}' not found`);
    }
    this.learners.set(id, { id, completedCourses });
  }

  enroll(courseIdInput: string, learnerIdInput: string): EnrollmentResult {
    const courseId = this.validId(courseIdInput, 'course id');
    const learnerId = this.validId(learnerIdInput, 'learner id');
    const course = this.course(courseId);
    const learner = this.learner(learnerId);
    const active = this.enrolled.get(courseId)!;
    const queue = this.waitlists.get(courseId)!;
    if (active.has(learnerId) || queue.includes(learnerId)) {
      throw new EnrollmentError('DUPLICATE', `learner '${learnerId}' already enrolled or waitlisted for '${courseId}'`);
    }
    if (active.size < course.capacity && this.isEligible(course, learner)) {
      active.add(learnerId);
      return { status: 'enrolled', courseId, learnerId };
    }
    queue.push(learnerId);
    return { status: 'waitlisted', courseId, learnerId, position: queue.length };
  }

  drop(courseIdInput: string, learnerIdInput: string): LearnerId | null {
    const courseId = this.validId(courseIdInput, 'course id');
    const learnerId = this.validId(learnerIdInput, 'learner id');
    this.course(courseId);
    this.learner(learnerId);
    const active = this.enrolled.get(courseId)!;
    if (!active.has(learnerId)) throw new EnrollmentError('NOT_ENROLLED', `learner '${learnerId}' is not enrolled in '${courseId}'`);
    active.delete(learnerId);
    return this.promoteNext(courseId);
  }

  /** Add a completed course; useful for recording prerequisite progress before promotion. */
  completeCourse(learnerIdInput: string, courseIdInput: string): void {
    const learnerId = this.validId(learnerIdInput, 'learner id');
    const courseId = this.validId(courseIdInput, 'course id');
    this.course(courseId);
    const learner = this.learner(learnerId);
    const completed = new Set(learner.completedCourses);
    completed.add(courseId);
    this.learners.set(learnerId, { id: learnerId, completedCourses: completed });
  }

  getCourse(courseIdInput: string): CourseSnapshot {
    const courseId = this.validId(courseIdInput, 'course id');
    const course = this.course(courseId);
    return {
      courseId,
      capacity: course.capacity,
      enrolled: [...this.enrolled.get(courseId)!],
      waitlist: [...this.waitlists.get(courseId)!]
    };
  }

  private promoteNext(courseId: string): LearnerId | null {
    const course = this.course(courseId);
    const active = this.enrolled.get(courseId)!;
    const queue = this.waitlists.get(courseId)!;
    // Scan without removing skipped learners so their relative FIFO position remains intact.
    const index = queue.findIndex(id => this.isEligible(course, this.learner(id)));
    if (index < 0 || active.size >= course.capacity) return null;
    const [learnerId] = queue.splice(index, 1);
    active.add(learnerId);
    return learnerId;
  }

  private isEligible(course: Course, learner: Learner): boolean {
    for (const prerequisite of course.prerequisites) if (!learner.completedCourses.has(prerequisite)) return false;
    return true;
  }

  private validId(value: unknown, label: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) throw new EnrollmentError('INVALID_REQUEST', `${label} must be a non-empty string`);
    return value.trim();
  }
  private course(id: string): Course {
    const found = this.courses.get(id);
    if (!found) throw new EnrollmentError('NOT_FOUND', `course '${id}' not found`);
    return found;
  }
  private learner(id: string): Learner {
    const found = this.learners.get(id);
    if (!found) throw new EnrollmentError('NOT_FOUND', `learner '${id}' not found`);
    return found;
  }
}
