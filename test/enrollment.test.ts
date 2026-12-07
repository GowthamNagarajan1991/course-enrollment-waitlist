import { EnrollmentError, EnrollmentService } from '../src';

function setup(capacity = 1) {
  const service = new EnrollmentService();
  service.addCourse({ id: 'intro', capacity: 5 });
  service.addCourse({ id: 'advanced', capacity, prerequisites: ['intro'] });
  for (const id of ['qualified', 'qualified2', 'newcomer', 'blocked']) service.addLearner({ id, completedCourses: id.startsWith('qualified') ? ['intro'] : [] });
  return service;
}

describe('EnrollmentService', () => {
  test('enrolls eligible learners and queues ineligible/full requests', () => {
    const s = setup();
    expect(s.enroll('advanced', 'qualified')).toEqual({ status: 'enrolled', courseId: 'advanced', learnerId: 'qualified' });
    expect(s.enroll('advanced', 'newcomer')).toEqual({ status: 'waitlisted', courseId: 'advanced', learnerId: 'newcomer', position: 1 });
    expect(s.getCourse('advanced')).toEqual({ courseId: 'advanced', capacity: 1, enrolled: ['qualified'], waitlist: ['newcomer'] });
  });

  test('prevents duplicate active and queued requests without mutation', () => {
    const s = setup(); s.enroll('advanced', 'qualified'); s.enroll('advanced', 'qualified2');
    expect(() => s.enroll('advanced', 'qualified')).toThrow(expect.objectContaining({ code: 'DUPLICATE' }));
    expect(() => s.enroll('advanced', 'qualified2')).toThrow(expect.objectContaining({ code: 'DUPLICATE' }));
    expect(s.getCourse('advanced').waitlist).toEqual(['qualified2']);
  });

  test('drop promotes the first eligible FIFO learner and skips but retains ineligible entries', () => {
    const s = setup();
    s.enroll('advanced', 'qualified');
    s.enroll('advanced', 'blocked');
    s.enroll('advanced', 'qualified2');
    expect(s.drop('advanced', 'qualified')).toBe('qualified2');
    expect(s.getCourse('advanced')).toEqual({ courseId: 'advanced', capacity: 1, enrolled: ['qualified2'], waitlist: ['blocked'] });
  });

  test('a skipped learner keeps position and can become eligible before later promotion', () => {
    const s = setup(); s.enroll('advanced', 'qualified'); s.enroll('advanced', 'blocked'); s.enroll('advanced', 'qualified2');
    s.drop('advanced', 'qualified');
    s.completeCourse('blocked', 'intro');
    expect(s.drop('advanced', 'qualified2')).toBe('blocked');
    expect(s.getCourse('advanced').waitlist).toEqual([]);
  });

  test('returns null if nobody waiting is eligible', () => {
    const s = setup(); s.enroll('advanced', 'qualified'); s.enroll('advanced', 'blocked');
    expect(s.drop('advanced', 'qualified')).toBeNull();
    expect(s.getCourse('advanced').waitlist).toEqual(['blocked']);
  });

  test('validates capacity, prerequisites, identifiers, entities and drop state', () => {
    const s = setup();
    expect(() => s.addCourse({ id: 'bad', capacity: -1 })).toThrow(expect.objectContaining({ code: 'INVALID_REQUEST' }));
    expect(() => s.addCourse({ id: 'bad', capacity: 1, prerequisites: ['missing'] })).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(() => s.addLearner({ id: 'x', completedCourses: ['missing'] })).toThrow(EnrollmentError);
    expect(() => s.enroll('', 'qualified')).toThrow(expect.objectContaining({ code: 'INVALID_REQUEST' }));
    expect(() => s.enroll('missing', 'qualified')).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(() => s.enroll('advanced', 'missing')).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(() => s.drop('advanced', 'qualified')).toThrow(expect.objectContaining({ code: 'NOT_ENROLLED' }));
    expect(() => s.addCourse({ id: 'intro', capacity: 1 })).toThrow(expect.objectContaining({ code: 'DUPLICATE' }));
  });

  test('supports zero capacity and independent course queues', () => {
    const s = setup(0);
    expect(s.enroll('advanced', 'qualified').status).toBe('waitlisted');
    expect(s.getCourse('advanced').enrolled).toEqual([]);
    expect(s.getCourse('intro').waitlist).toEqual([]);
  });

  test('does not leak mutable internal state through snapshots', () => {
    const s = setup(); s.enroll('advanced', 'qualified');
    const snapshot = s.getCourse('advanced'); snapshot.enrolled.push('intruder');
    expect(s.getCourse('advanced').enrolled).toEqual(['qualified']);
  });

  test('normalizes prerequisite and completion identifiers', () => {
    const s = new EnrollmentService();
    s.addCourse({ id: 'intro', capacity: 1 });
    s.addCourse({ id: 'advanced', capacity: 1, prerequisites: [' intro '] });
    s.addLearner({ id: 'learner', completedCourses: [' intro '] });
    expect(s.enroll('advanced', 'learner').status).toBe('enrolled');
  });

  test('rejects null registration input', () => {
    const s = new EnrollmentService();
    expect(() => s.addCourse(null as never)).toThrow(expect.objectContaining({ code: 'INVALID_REQUEST' }));
    expect(() => s.addLearner(null as never)).toThrow(expect.objectContaining({ code: 'INVALID_REQUEST' }));
  });
});
