const points = {
  A: 4,
  'A-': 3.7,
  'B+': 3.3,
  B: 3,
  'B-': 2.7,
  'C+': 2.3,
  C: 2,
  'C-': 1.7,
  D: 1,
  F: 0,
};
const defaultRanges = Object.keys(points).map((grade, i) => ({
  grade,
  min: [85, 80, 75, 70, 65, 60, 55, 50, 40, 0][i],
}));
import { roles } from './demo-data.js';

export function model(db) {
  const by = (rows, key, id) => rows.find((row) => row[key] === Number(id));
  const departments = db.departments;
  const department = (row) => by(departments, 'department_id', row.department_id);
  const degrees = db.degrees.map((d) => ({
    ...d,
    department: department(d),
    courses: db.courses
      .filter((c) => c.degrees.some((x) => x.degree_id === d.degree_id))
      .map((course) => ({ course, course_id: course.course_id })),
  }));
  const degree = (row) => by(degrees, 'degree_id', row.degree_id);
  const specializations = db.specializations.map((s) => ({
    ...s,
    degree: degree(s),
    course_specializations: [],
  }));
  const users = db.users.map((u) => ({
    ...u,
    role: { role_name: roles[u.role_id] },
    student: u.student && {
      ...u.student,
      degree: degree(u.student),
      department: department(u.student),
      specialization: by(specializations, 'specialization_id', u.student.specialization_id),
    },
    lecturer: u.lecturer && { ...u.lecturer, department: department(u.lecturer) },
  }));
  const students = users
    .filter((u) => u.student)
    .map((user) => ({
      ...user.student,
      user,
      full_name: user.full_name,
      email: user.email,
      nic_no: user.nic_no,
    }));
  const lecturers = users
    .filter((u) => u.lecturer)
    .map((user) => ({ ...user.lecturer, user, full_name: user.full_name }));
  const lecturer = (id) => by(lecturers, 'lecturer_id', id);
  const courses = db.courses.map((c) => {
    const student_count = db.registrations.filter((r) => r.course_id === c.course_id).length;
    return {
      ...c,
      department: department(c),
      degrees: c.degrees.map((d) => ({ ...d, degree: degree(d) })),
      lecturers: c.lecturerIds
        .map(lecturer)
        .filter(Boolean)
        .map((l) => ({ ...l, lecturer: l })),
      in_charge_lecturer: lecturer(c.in_charge_lecturer_id),
      first_marker_lecturer: lecturer(c.first_marker_lecturer_id),
      second_marker_lecturer: lecturer(c.second_marker_lecturer_id),
      student_count,
      studentCount: student_count,
      _count: { registrations: student_count },
    };
  });
  const course = (id) => by(courses, 'course_id', id);
  const student = (id) => by(students, 'student_id', id);
  const registrations = db.registrations
    .map((r) => ({ ...r, course: course(r.course_id), student: student(r.student_id) }))
    .filter((r) => r.course && r.student);
  const grades = registrations.map(
    ({ course, course_id, student_id, registration_id: grade_id }) => {
      const config = course.marks_config;
      const assessments = db.exams.filter(
        (e) =>
          e.course_id === course_id &&
          config.contributes?.[e.exam_id] !== false &&
          !(config.is_ca_only && e.exam_type === 'FINAL'),
      );
      const component = (type) => {
        let score = 0,
          weight = 0;
        for (const e of assessments.filter((e) => e.exam_type === type)) {
          const value =
            db.marks.find((m) => m.student_id === student_id && m.exam_id === e.exam_id)
              ?.marks_obtained || 0;
          const w = Number(config.weights?.[e.exam_id] ?? e.total_marks);
          weight += w;
          score += (Number(value) * w) / (Number(e.total_marks) || 100);
        }
        return { weight, score: Number(score.toFixed(2)) };
      };
      const { weight: maxCa, score: ca } = component('CA'),
        { weight: maxFinal, score: final } = component('FINAL');
      const total_marks = Number((ca + final).toFixed(2));
      const failedCa = maxCa && (ca * 100) / maxCa < (config.cutoffs?.ca ?? 40);
      const failedFinal = maxFinal && (final * 100) / maxFinal < (config.cutoffs?.final ?? 35);
      const ranges = config.grade_ranges?.length ? config.grade_ranges : defaultRanges;
      const grade =
        failedCa && failedFinal
          ? 'E(CA)/E(SA)'
          : failedCa
            ? 'E(CA)'
            : failedFinal
              ? 'E(SA)'
              : [...ranges].sort((a, b) => b.min - a.min).find((r) => total_marks >= r.min)
                  ?.grade || 'F';
      const grade_point = points[grade] || 0;
      return {
        course,
        course_id,
        student_id,
        grade_id,
        grade,
        grade_point,
        total_marks,
        continuous_assessment_marks: ca,
        final_exam_marks: final,
        max_ca_weight: maxCa,
        attempt_history: [],
        type: course.degrees[0]?.status,
        is_published: !!course.publishing_progress.results_published,
        result_status: 'NORMAL',
        ...db.flags[grade_id],
      };
    },
  );
  const record = (id) => {
    const courseGrades = grades.filter((g) => g.student_id === id);
    const published = courseGrades.filter((g) => g.is_published && !g.is_held && !g.is_violated);
    const avg = (rows) => rows.reduce((sum, g) => sum + g.grade_point, 0) / (rows.length || 1);
    const semesterGpas = [...new Set(published.map((g) => g.course.semester))]
      .sort()
      .map((semester) => ({
        semester,
        is_published: true,
        semester_gpa: avg(published.filter((g) => g.course.semester === semester)),
        cumulative_gpa: avg(published.filter((g) => g.course.semester <= semester)),
      }));
    return {
      student: student(id),
      courseGrades,
      semesterGpas,
      registrations: registrations.filter((r) => r.student_id === id),
      medicalSubmissions: db.medicals.filter((r) => r.student_id === id),
      graceApplications: db.graces.filter((r) => r.student_id === id),
      recorrectionRequests: db.recorrections.filter((r) => r.student_id === id),
    };
  };
  const grid = (id) => {
    const exams = db.exams.filter((e) => e.course_id === id);
    const rows = grades.filter((g) => g.course_id === id);
    return {
      course: course(id),
      grades: rows,
      students: rows.map((g) => ({
        ...student(g.student_id),
        ca_marks: g.continuous_assessment_marks,
        final_grade: g.grade,
        is_final_prepared: g.is_published,
      })),
      exams,
      marks: db.marks.filter((m) => exams.some((e) => e.exam_id === m.exam_id)),
    };
  };
  const activePeriod =
    db.periods.find((p) => p.status === 'OPEN' && p.window_type === 'SEMESTER_REGISTRATION') ||
    null;
  const activeSemesters = [
    ...new Set(db.periods.filter((p) => p.status === 'OPEN').map((p) => p.semester)),
  ];
  const batches = [...new Set(students.map((s) => s.batch))];
  const distribution = courses.map((c) => {
    const rows = grades.filter((g) => g.course_id === c.course_id);
    const average = (k) => Math.round(rows.reduce((sum, g) => sum + g[k], 0) / (rows.length || 1));
    const passCount = rows.filter((g) => g.grade_point > 0).length;
    return {
      courseId: c.course_id,
      courseCode: c.course_code,
      courseName: c.course_name,
      creditValue: c.credit_value,
      semester: c.semester,
      batch: c.batch,
      batches,
      studentCount: rows.length,
      enrolledCount: rows.length,
      gradedCount: rows.length,
      passCount,
      failCount: rows.length - passCount,
      passRate: Math.round((100 * passCount) / (rows.length || 1)),
      avgCaMarks: average('continuous_assessment_marks'),
      avgFinalExamMarks: average('final_exam_marks'),
      avgCombinedMarks: average('total_marks'),
      eCaCount: rows.filter((g) => g.grade.includes('E(CA)')).length,
      eSaCount: rows.filter((g) => g.grade.includes('E(SA)')).length,
      isActiveSemester: activeSemesters.includes(c.semester),
      gradeDistribution: [...new Set(rows.map((r) => r.grade))].map((grade) => ({
        grade,
        name: grade,
        count: rows.filter((g) => g.grade === grade).length,
      })),
    };
  });
  const monitor = students.map((s) => {
    const count = registrations.filter(
      (r) => r.student_id === s.student_id && activeSemesters.includes(r.course.semester),
    ).length;
    return {
      studentId: s.student_id,
      registrationNumber: s.registration_number,
      indexNumber: s.index_number,
      fullName: s.full_name,
      batch: s.batch,
      email: s.email,
      nicNo: s.nic_no,
      degreeCode: s.degree?.degree_code,
      departmentCode: s.department?.department_code,
      isRegistered: count > 0,
      registeredCoursesCount: count,
      currentSemester: s.semester,
    };
  });
  const timetables = db.timetables.map((t) => ({
    ...course(t.course_id),
    ...t,
    course: course(t.course_id),
  }));
  return {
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
    grades,
    activePeriod,
    activeSemesters,
    batches,
    distribution,
    monitor,
    timetables,
  };
}
