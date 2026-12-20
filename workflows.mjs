import assert from 'node:assert/strict';
import { seed } from './src/lib/demo-data.js';
import { model } from './src/lib/demo-model.js';
import { write } from './src/lib/demo-write.js';
import { read } from './src/lib/demo-read.js';

const db = seed();
const get = (path, uid = 4, q = {}) => read(db, model(db), path, q, uid);
const save = (path, data = {}, uid = 1, method = 'post') =>
  write(db, model(db), path, method, data, uid);
const registered = () => get('/registrations/my-registrations').some((r) => r.course_id === 5);
assert.equal(registered(), false);
const [reg] = save('/registrations', { courseIds: [5] }, 4);
assert.equal(registered(), true);
assert.ok(get('/exams/timetable/my-schedules').mySchedules.some((t) => t.course_id === 5));
save('/registrations/' + reg.registration_id, {}, 4, 'delete');
assert.equal(registered(), false);
assert.ok(get('/registrations/repeat-eligible').eligibleCourses.some((c) => c.course_id === 8));
save('/registrations/repeat-register', { courseId: 8 }, 4);
assert.equal(get('/registrations/repeat-eligible').eligibleCourses.length, 0);
save('/requests/medical/1/status', { status: 'APPROVED' }, 2, 'patch');
assert.equal(get('/requests/student').medicals[0].status, 'APPROVED');
assert.equal(get('/registrations/repeat-eligible').eligibleCourses[0].registration_kind, 'MEDICAL');
save(
  '/marks/courses/1/submit-grid',
  { marks: [{ studentId: 4, examMarks: { 10: 35, 11: 55 } }], submissionType: 'FINAL' },
  3,
);
assert.ok(get('/marks/head/pending-approvals', 3).some((c) => c.course_id === 1));
save('/marks/courses/1/head-approve', {}, 3);
save('/marks/courses/1/staff-receive', {}, 2);
assert.ok(get('/marks/staff/received-queue', 2).some((c) => c.course_id === 1));
save('/marks/courses/1/staff-approve', {}, 2);
const grade = get('/results/my-report').grades.find((g) => g.course_id === 1);
assert.equal(grade.total_marks, 90);
assert.equal(grade.is_published, true);
assert.equal(grade.grade, 'A');
const dept = save('/departments', { departmentName: 'Demo', departmentCode: 'D' });
save('/departments/' + dept.department_id, { departmentName: 'Edited' }, 1, 'put');
assert.equal(get('/departments')[0].department_name, 'Edited');
save('/departments/' + dept.department_id, {}, 1, 'delete');
assert.equal(get('/departments').length, 3);
console.log('Demo workflow checks passed.');
