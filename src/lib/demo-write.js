import { now } from './demo-data.js';
const snake = (obj) =>
  Object.fromEntries(
    Object.entries(obj || {})
      .filter(([k]) => !k.toLowerCase().includes('password'))
      .map(([k, v]) => [k.replace(/[A-Z]/g, (x) => '_' + x.toLowerCase()), v]),
  );
function edit(db, table, key, id, body, remove) {
  const list = db[table];
  if (!id) {
    const row = { created_at: now(), ...body, [key]: db.next++ };
    list.unshift(row);
    return row;
  }
  const index = list.findIndex((r) => r[key] === Number(id));
  if (index < 0) throw Error('Record no longer exists.');
  if (remove) return list.splice(index, 1)[0];
  return Object.assign(list[index], body);
}
export function write(db, m, path, method, b, uid) {
  const [, area, sub, id, action, extra] = path.split('/');
  const remove = method === 'delete';
  const fields = snake(b);
  const update = (table, key, n, body = fields) => edit(db, table, key, n, body, remove);
  const person = (sid) => db.users.find((u) => u.user_id === +sid);
  const module = (cid) => db.courses.find((c) => c.course_id === +cid);
  if (area === 'profile') return update('users', 'user_id', uid);
  if (area === 'audit-logs') {
    db.logs = db.logs.filter((l) => !b.ids.includes(l.log_id));
    return;
  }
  if (area === 'users') {
    if (sub === 'students') {
      if (remove) return write(db, m, '/users/' + id, method, b, uid);
      return Object.assign(person(id).student, fields);
    }
    if (remove && +sub === uid) throw Error('Cannot delete your own demo account.');
    if (b.email && db.users.some((u) => u.email === b.email && u.user_id != sub))
      throw Error('Email already in use.');
    const { student_profile, lecturer_profile, ...props } = fields;
    const user = update('users', 'user_id', sub, { ...(!sub && { is_active: true }), ...props });
    if (remove) {
      db.registrations = db.registrations.filter((r) => r.student_id !== user.user_id);
      db.courses.forEach((c) => (c.lecturerIds = c.lecturerIds.filter((i) => i !== user.user_id)));
      return user;
    }
    if (student_profile)
      user.student = {
        status: 'ACTIVE',
        ...user.student,
        ...snake(student_profile),
        student_id: user.user_id,
        user_id: user.user_id,
      };
    if (lecturer_profile)
      user.lecturer = {
        ...user.lecturer,
        ...snake(lecturer_profile),
        lecturer_id: user.user_id,
        user_id: user.user_id,
      };
    if (user.role_id !== 4) delete user.student;
    if (user.role_id !== 3) delete user.lecturer;
    return user;
  }
  if (sub === 'bulk-assign') {
    for (const sid of b.studentIds) person(sid).student.specialization_id = +b.specializationId;
    return;
  }
  if (id === 'limits') return update('limits', 'limit_id', action, { ...fields, degree_id: +sub });
  if (['degrees', 'specializations', 'departments'].includes(area))
    return update(area, area.slice(0, -1) + '_id', sub);
  if (area === 'courses') {
    if (sub === 'periods') return update('periods', 'period_id', id);
    const c = module(sub);
    if (id === 'lecturers') {
      if (action === 'external') {
        if (remove) c.external_lecturers = c.external_lecturers.filter((l) => l.id != extra);
        else c.external_lecturers.push({ ...b, id: db.next++ });
      } else
        c.lecturerIds = remove
          ? c.lecturerIds.filter((l) => l != action)
          : [...new Set([...c.lecturerIds, +b.lecturerId])];
      return c;
    }
    if (id === 'markers') {
      c.lecturerIds = [
        ...new Set(
          [
            ...c.lecturerIds,
            b.inChargeLecturerId,
            b.firstMarkerLecturerId,
            b.secondMarkerLecturerId,
          ].filter(Boolean),
        ),
      ];
      return Object.assign(c, fields);
    }
    if (
      b.courseCode &&
      db.courses.some((c) => c.course_code === b.courseCode && c.course_id != sub)
    )
      throw Error('Course code already exists.');
    if (remove)
      for (const table of ['registrations', 'exams', 'timetables'])
        db[table] = db[table].filter((r) => r.course_id != sub);
    return update('courses', 'course_id', sub, {
      ...(!sub && {
        lecturerIds: [],
        external_lecturers: [],
        additional_first_markers: [],
        marks_config: {},
        publishing_progress: {},
        result_submission_status: 'DRAFT',
        batch: '24/25',
      }),
      ...fields,
      degrees: (b.degrees || []).map(snake),
      course_specializations: (b.specializations || []).map(snake),
      is_compulsory: b.degrees?.some((d) => d.status === 'COMPULSORY'),
    });
  }
  if (area === 'registrations') {
    if (sub === 'progression') {
      for (const d of b.decisions)
        Object.assign(person(d.studentId).student, {
          progression_status: d.action,
          ...(d.action === 'PROMOTE' && {
            semester: b.targetSemester,
            current_semester: b.targetSemester,
          }),
        });
      return;
    }
    if (remove) return update('registrations', 'registration_id', sub);
    if (!sub && !m.activePeriod) throw Error('Registration is closed.');
    return (b.courseIds || [b.courseId]).map((cid) => {
      if (!sub && db.registrations.some((r) => r.student_id === uid && r.course_id == cid))
        throw Error('Already registered.');
      return update('registrations', 'registration_id', null, {
        course_id: +cid,
        student_id: uid,
        registered_at: now(),
        attempt_type: sub ? 'REPEAT' : 'NORMAL',
      });
    });
  }
  if (area === 'exams') {
    if (sub === 'progress') {
      const c = module(id);
      Object.assign(c.publishing_progress, fields);
      if ('results_published' in fields)
        c.publishing_progress.results_published_date = fields.results_published ? now() : null;
      return c.publishing_progress;
    }
    if (remove) return update('timetables', 'timetable_id', action);
    if (extra === 'publish') {
      db.timetables
        .filter((t) => t.batch === decodeURIComponent(action))
        .forEach((t) =>
          Object.assign(t, { is_published: true, is_dirty: false, published_date: now() }),
        );
      return;
    }
    for (const item of b.items) {
      const row = {
        batch: b.batch,
        exam_name: b.examName,
        ...snake(item),
        is_dirty: true,
        is_published: false,
      };
      const existing = db.timetables.find(
        (t) =>
          t.course_id == row.course_id && t.batch === row.batch && t.component === row.component,
      );
      update('timetables', 'timetable_id', existing?.timetable_id, row);
    }
    return;
  }
  if (area === 'results') {
    if (sub === 'grades') db.flags[id] = { ...db.flags[id], is_held: b.isWithheld };
    else
      for (const g of m.grades.filter(
        (g) => g.student_id == b.studentId && g.course.semester === b.semester,
      ))
        db.flags[g.grade_id] = { is_violated: true, reason: b.reason };
    return;
  }
  if (area === 'requests') {
    const type = sub === 'grace-chance' ? 'grace' : sub;
    if (b.timetable_ids) {
      fields.subjects = m.timetables
        .filter((t) => b.timetable_ids.includes(t.timetable_id))
        .map(({ course_code, course_name, timetable_id, course_id, semester, exam_date }) => ({
          course_id,
          semester,
          title: course_name,
          date: new Date(exam_date).toLocaleDateString('en-GB'),
          course_code,
          course_name,
          timetable_id,
        }));
      fields.semesters = [...new Set(fields.subjects.map((t) => t.semester))];
      fields.exam_name = m.timetables.find((t) =>
        b.timetable_ids.includes(t.timetable_id),
      )?.exam_name;
    }
    return update(type + 's', type + '_id', id, {
      ...(!id && { student_id: uid, status: 'PENDING' }),
      ...fields,
    });
  }
  if (area === 'marks') {
    if (sub === 'second-marking' && id === 'verify')
      return { ...m.grid(1), tokenEmail: 'user5@example.test' };
    const c = module(sub === 'second-marking' ? action : id);
    const progress = c.publishing_progress;
    if (sub === 'second-marking' || action === 'submit-first-marking') {
      const second = sub === 'second-marking',
        submitted = id !== 'save-draft';
      c.marks_config[second ? 'secondMarkerSheet' : 'firstMarkerSheet'] = {
        ...b,
        submitted,
        submittedAt: submitted ? now() : null,
      };
      progress[second ? 'second_marking_submitted' : 'first_marking_submitted'] = submitted;
      return c;
    }
    if (action === 'exams') return update('exams', 'exam_id', extra, { course_id: +id, ...fields });
    if (action === 'config') {
      Object.assign(c.marks_config, b.config || b);
      return c;
    }
    if (action === 'publish-ca') {
      c.ca_published = true;
      return c;
    }
    if (action === 'submit-grid') {
      for (const { studentId, examMarks } of b.marks)
        for (const [examId, value] of Object.entries(examMarks)) {
          const mark = db.marks.find((r) => r.exam_id == examId && r.student_id == studentId);
          if (mark) mark.marks_obtained = value;
          else db.marks.push({ exam_id: +examId, student_id: +studentId, marks_obtained: value });
        }
      if (b.submissionType === 'FINAL') {
        c.result_submission_status = 'SUBMITTED_FINAL';
        progress.final_submitted = true;
      }
      return c;
    }
    const status = {
      'head-approve': 'SUBMITTED_TO_STAFF',
      'staff-receive': 'RECEIVED_BY_STAFF',
      'staff-approve': 'APPROVED',
      'head-reject': 'REJECTED',
      'staff-reject': 'REJECTED',
      revoke: 'DRAFT',
    }[action];
    if (status) {
      c.result_submission_status = status;
      c.rejection_reason = b.reason || null;
      progress.head_approved = ['SUBMITTED_TO_STAFF', 'RECEIVED_BY_STAFF', 'APPROVED'].includes(
        status,
      );
      progress.final_submitted = progress.head_approved;
      if (status === 'APPROVED') {
        progress.results_published = true;
        progress.results_published_date = now();
      }
      if (!progress.head_approved) progress.results_published = false;
      return c;
    }
  }
  throw Error('Unknown demo action ' + path);
}
