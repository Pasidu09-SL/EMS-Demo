export function read(db, m, path, q, uid) {
  const {
    departments,
    degrees,
    specializations,
    users,
    students,
    lecturers,
    courses,
    course,
    student,
    record,
    grid,
    activePeriod,
    activeSemesters,
    batches,
    distribution,
    monitor,
    timetables,
  } = m;
  const [, area, sub, id] = path.split('/');
  const mine = record(uid);
  const profile = users.find((u) => u.user_id === uid);
  const enrolled = (c) => mine.registrations.some((r) => r.course_id === c.course_id);
  const pageOf = (rows) => {
    const page = +q.page || 1,
      limit = +q.limit || 50;
    const filtered = rows.filter(
      (r) =>
        (!q.search || JSON.stringify(r).toLowerCase().includes(q.search.toLowerCase())) &&
        ['roleId', 'degreeId', 'departmentId', 'semester', 'batch', 'isActive', 'status'].every(
          (k) => {
            if (!q[k] || q[k] === 'ALL') return true;
            if (k === 'degreeId' && r.degrees) return r.degrees.some((d) => d.degree_id == q[k]);
            if (k === 'status' && r.degrees) return r.degrees.some((d) => d.status === q[k]);
            return String(r[k.replace(/[A-Z]/g, (x) => '_' + x.toLowerCase())]) === String(q[k]);
          },
        ),
    );
    return {
      items: filtered.slice((page - 1) * limit, page * limit),
      page,
      limit,
      total: filtered.length,
      totalPages: Math.ceil(filtered.length / limit),
    };
  };
  const offered = courses.filter((c) => activePeriod && c.semester === activePeriod.semester);
  const queue = (status) => courses.filter((c) => c.result_submission_status === status);
  const visible = timetables.filter((t) => t.is_published);
  switch (path) {
    case '/profile':
      return {
        ...profile,
        student: profile?.student && { ...profile.student, registrations: mine.registrations },
      };
    case '/system/stats':
    case '/reports/staff-overview':
      return {
        totalStudents: students.length,
        studentsCurrentlyLearning: monitor.filter((s) => s.isRegistered).length,
        totalCourses: courses.length,
        totalUsers: users.length,
        totalLecturers: lecturers.length,
        totalLogs: db.logs.length,
      };
    case '/system/backup':
      return new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    case '/audit-logs':
      return pageOf(
        db.logs.map((l) => ({ ...l, user: users.find((u) => u.user_id === l.user_id) })),
      );
    case '/users':
      return pageOf(users);
    case '/users/students/staff-directory':
      return pageOf(students);
    case '/departments':
      return departments;
    case '/degrees':
      return degrees;
    case '/specializations':
      return specializations;
    case '/specializations/eligible-students':
      return students.filter((s) => !q.degreeId || s.degree_id == q.degreeId);
    case '/lecturers':
      return lecturers;
    case '/courses/periods':
      return db.periods;
    case '/courses':
    case '/courses/hod/assignments':
      return pageOf(courses);
    case '/registrations/active-period':
      return activePeriod;
    case '/registrations/eligible-courses':
      return offered.filter((c) => !enrolled(c));
    case '/registrations/my-registrations':
      return mine.registrations
        .filter((r) => !activePeriod || r.course.semester === activePeriod.semester)
        .map((r) => ({ ...r, is_compulsory: r.course.is_compulsory }));
    case '/registrations/repeat-eligible':
      return {
        activePeriod:
          db.periods.find(
            (p) => p.status === 'OPEN' && p.window_type === 'MEDICAL_REPEAT_REGISTRATION',
          ) || null,
        eligibleCourses: mine.courseGrades.flatMap((g) => {
          const medical = mine.medicalSubmissions.some(
            (r) => r.status === 'APPROVED' && r.subjects.some((t) => t.course_id === g.course_id),
          );
          if (!medical && (!g.is_published || g.grade_point > 0)) return [];
          if (
            mine.registrations.some(
              (r) => r.course_id === g.course_id && r.attempt_type === 'REPEAT',
            )
          )
            return [];
          return [
            {
              ...g.course,
              previous_grade: g.grade,
              previous_grade_point: g.grade_point,
              attempt_count: 1,
              next_attempt_number: 2,
              registration_kind: medical ? 'MEDICAL' : 'REPEAT',
              attempt_label: medical ? 'Medical' : 'Repeat 1',
              max_allowed_grade: medical ? null : 'C',
            },
          ];
        }),
      };
    case '/registrations/enrollment-monitor': {
      const rows = monitor.filter((s) => !q.batch || q.batch === 'ALL' || s.batch === q.batch);
      const count = rows.filter((s) => s.isRegistered).length;
      return {
        students: rows,
        batches,
        activeSemester: activePeriod?.semester,
        offeredCoursesCount: offered.length,
        registeredCount: count,
        nonRegisteredCount: rows.length - count,
        totalStudentsCount: rows.length,
      };
    }
    case '/registrations/progression/evaluate': {
      const consideredSemesters = q.consideredSemesters.split(',');
      const rows = monitor
        .filter((s) => s.batch === q.batch)
        .map((s) => {
          const details = consideredSemesters.map((semester) => {
            const rec = record(s.studentId);
            const gpa = rec.semesterGpas.find((g) => g.semester === semester)?.semester_gpa;
            return {
              semester,
              gpa: gpa ?? null,
              credits: rec.courseGrades
                .filter((g) => g.course.semester === semester)
                .reduce((n, g) => n + Number(g.course.credit_value), 0),
              isReleased: gpa != null,
            };
          });
          const total = details.reduce((n, d) => n + d.credits, 0);
          const calculatedCgpa = details.reduce((n, d) => n + d.credits * d.gpa, 0) / (total || 1);
          const isEligible = calculatedCgpa >= q.minGpa;
          return {
            ...s,
            consideredDetails: details,
            progressionStatus: 'REGULAR',
            totalConsideredCredits: total,
            calculatedCgpa,
            isEligible,
            recommendedAction: isEligible ? 'PROMOTE' : 'HOLD_REMEDIATION',
          };
        });
      const eligibleCount = rows.filter((r) => r.isEligible).length;
      return {
        ...q,
        consideredSemesters,
        students: rows,
        totalCount: rows.length,
        eligibleCount,
        ineligibleCount: rows.length - eligibleCount,
      };
    }
    case '/exams/timetable/all':
      return {
        timetables,
        availableCourses: courses,
        examNames: [...new Set(timetables.map((t) => t.exam_name))],
        batches,
      };
    case '/exams/timetable/my-schedules':
      return { timetables: visible, mySchedules: visible.filter(enrolled), fullTimetable: visible };
    case '/exams/progress':
    case '/exams/progress/my-courses':
      return courses
        .filter((c) => path.endsWith('progress') || enrolled(c))
        .map((c) => ({
          ...c,
          ...c.publishing_progress,
          course: c,
          ...progressView(c.publishing_progress),
          published: c.publishing_progress.results_published,
          is_published: c.publishing_progress.results_published,
          in_charge_name: c.in_charge_lecturer?.full_name,
          department_name: c.department?.department_name,
        }));
    case '/marks/my-courses':
      return courses.filter((c) => c.lecturerIds.includes(uid));
    case '/marks/head/pending-approvals':
      return queue('SUBMITTED_FINAL');
    case '/marks/pending-approvals':
      return queue('SUBMITTED_TO_STAFF').map((course) => ({
        ...db.exams.find((e) => e.course_id === course.course_id && e.exam_type === 'FINAL'),
        course,
      }));
    case '/marks/staff/review-queue':
      return queue('SUBMITTED_TO_STAFF');
    case '/marks/staff/received-queue':
      return queue('RECEIVED_BY_STAFF');
    case '/marks/staff/approved-directory':
      return queue('APPROVED');
    case '/marks/my-students-overview':
      return { activeSemesters, courseDistribution: distribution };
    case '/results/my-report':
      return { grades: mine.courseGrades, gpas: mine.semesterGpas };
    case '/reports/courses':
      return courses;
    case '/reports/lecturer-analytics': {
      const rows = distribution.filter(
        (c) =>
          (!q.semester || c.semester === q.semester) &&
          (!q.courseId || c.courseId == q.courseId) &&
          (!q.batch || c.batches.includes(q.batch)),
      );
      const avg = (k) => Math.round(rows.reduce((n, r) => n + r[k], 0) / (rows.length || 1));
      const active = rows.filter((c) => c.isActiveSemester).length;
      return {
        courses: rows,
        activeSemesters,
        availableSemesters: [...new Set(courses.map((c) => c.semester))],
        availableBatches: batches,
        availableCourses: distribution,
        activeAcademicYear: batches[0],
        activeCoursesCount: active,
        pastCoursesCount: rows.length - active,
        totalCoursesTaught: rows.length,
        totalStudentsEnrolledActiveYear: students.length,
        totalStudentsEnrolledOverYears: students.length,
        totalStudentsEnrolledPerYear: batches.map((year) => ({
          year,
          academicYear: year,
          count: students.filter((s) => s.batch === year).length,
        })),
        overallCaAvg: avg('avgCaMarks'),
        overallFinalAvg: avg('avgFinalExamMarks'),
        overallCombinedAvg: avg('avgCombinedMarks'),
        overallPassRate: avg('passRate'),
      };
    }
    case '/requests/medical/options':
      return visible.filter(enrolled).map((t) => {
        const submitted = mine.medicalSubmissions.some(
          (r) =>
            r.status !== 'REJECTED' && r.subjects.some((s) => s.timetable_id === t.timetable_id),
        );
        const days = Math.ceil((Date.parse(t.exam_date) - Date.now()) / 86400000);
        return {
          ...t,
          title: t.course_name,
          date: new Date(t.exam_date).toLocaleDateString('en-GB'),
          status: submitted
            ? 'SUBMITTED'
            : days > 0
              ? 'UPCOMING'
              : days < -14
                ? 'EXPIRED'
                : 'AVAILABLE',
          deadline: {
            date: new Date(Date.parse(t.exam_date) + 14 * 86400000).toLocaleDateString('en-GB'),
            days_remaining: 14 + days,
          },
        };
      });
    case '/requests/all':
    case '/requests/student':
      return Object.fromEntries(
        ['medicals', 'graces', 'recorrections'].map((k) => [
          k,
          db[k]
            .filter((r) => sub === 'all' || r.student_id === uid)
            .map((r) => ({ ...r, student: student(r.student_id) })),
        ]),
      );
  }
  if (area === 'courses') return course(+sub);
  if (area === 'degrees') return db.limits.filter((l) => l.degree_id == sub);
  if (area === 'users') return record(+id);
  if (area === 'marks') return path.endsWith('/grid') ? grid(+id) : grid(+id).students;
  if (area === 'exams') {
    const rows = timetables.filter((t) => t.batch === decodeURIComponent(path.split('/').pop()));
    return {
      timetables: rows,
      entries: rows,
      isPublished: rows.every((t) => t.is_published),
      hasUnpublishedChanges: rows.some((t) => t.is_dirty),
    };
  }
  throw Error('Unknown demo view ' + path);
}

function progressView(p) {
  const marking = (stage) => ({
    collected: !!p[stage + '_collected'],
    submitted: !!p[stage + '_submitted'],
    returned: !!p[stage + '_returned'],
  });
  const label = (stage) =>
    stage.submitted ? 'COMPLETED' : stage.collected ? 'IN_PROGRESS' : 'PENDING';
  const first_marking = marking('first_marking'),
    second_marking = marking('second_marking');
  return {
    first_marking,
    second_marking,
    final_submission: { submitted: p.final_submitted, head_approved: p.head_approved },
    progress: {
      exam_held: p.exam_held,
      first_marking: label(first_marking),
      second_marking: label(second_marking),
      published: p.results_published ? 'PUBLISHED' : 'PENDING',
    },
  };
}
