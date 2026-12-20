export const key = 'ems.demo.v1';
export const roles = ['', 'Administrator', 'Exam Division Staff', 'Lecturer', 'Student'];
export const now = () => new Date().toISOString();
export function seed() {
  const day = (n) => new Date(Date.now() + 86400000 * n).toISOString();
  const departments = ['Computing', 'Engineering Technology', 'Applied Sciences'].map(
    (department_name, i) => ({
      department_id: i + 1,
      department_name,
      department_code: ['ICT', 'ET', 'AS'][i],
      created_at: now(),
    }),
  );
  const degrees = departments.map((d) => ({
    degree_id: d.department_id,
    department_id: d.department_id,
    degree_code: 'B' + d.department_code,
    degree_name: 'Bachelor of ' + d.department_name,
    duration_years: 4,
    compulsory_credits: 100,
    min_optional_credits: 20,
    created_at: now(),
  }));
  const specializations = [
    {
      specialization_id: 1,
      degree_id: 1,
      specialization_name: 'Software Engineering',
      specialization_code: 'SE',
      created_at: now(),
    },
  ];
  const users = [
    'Ari Silva',
    'Maya Lee',
    'Dev Perera',
    'Nila Fernando',
    'Sam Costa',
    'Anu Roy',
    'Liam Sen',
    'Tara Dias',
    'Kavi Fernando',
    'Zara Kumar',
    'Ishan Jay',
    'Eva Lin',
    'Theo Cruz',
    'Mina Park',
  ].map((full_name, i) => {
    const id = i + 1,
      role_id = i < 3 ? id : i === 4 ? 3 : 4;
    return {
      user_id: id,
      role_id,
      full_name,
      name_with_initials: full_name,
      email: (['admin', 'staff', 'lecturer', 'student'][i] || 'user' + id) + '@example.test',
      nic_no: 'DEMO' + (10000 + id),
      is_active: true,
      created_at: now(),
      address: 'Demo Campus',
      phone_number: '0000000000',
      date_of_birth: '2003-01-01',
      ...(role_id === 4
        ? {
            student: {
              student_id: id,
              user_id: id,
              index_number: 'ICT' + (1000 + id),
              registration_number: 'ICT/2024/' + (100 + id),
              academic_year: 2,
              semester: '2.1',
              current_semester: '2.1',
              batch: '24/25',
              degree_id: 1,
              department_id: 1,
              specialization_id: i % 2 ? null : 1,
              status: 'ACTIVE',
              enrollment_date: '2024-09-01',
            },
          }
        : role_id === 3
          ? {
              lecturer: {
                lecturer_id: id,
                user_id: id,
                department_id: 1,
                is_head: id === 3,
                designation: 'Lecturer',
              },
            }
          : {}),
    };
  });
  const courses = [
    'Database Systems',
    'Web Engineering',
    'Computer Networks',
    'Systems Analysis',
    'Applied Statistics',
    'Software Testing',
    'Programming Fundamentals',
    'Discrete Mathematics',
    'Operating Systems',
    'Information Security',
  ].map((course_name, i) => {
    const id = i + 1,
      published = [7, 8].includes(id);
    return {
      course_id: id,
      course_code: 'ICT ' + (id === 7 || id === 8 ? '12' : '21') + String(id).padStart(2, '0'),
      course_name,
      department_id: 1,
      semester: published ? '1.2' : '2.1',
      academic_year: 2,
      batch: '24/25',
      credit_value: 3,
      is_compulsory: i % 2 === 0,
      is_gpa: true,
      degrees: [{ degree_id: 1, status: i % 2 ? 'OPTIONAL' : 'COMPULSORY' }],
      course_specializations: [],
      lecturerIds: [3, 5],
      external_lecturers: [],
      in_charge_lecturer_id: 3,
      first_marker_lecturer_id: 3,
      second_marker_lecturer_id: 5,
      first_marker_type: 'INTERNAL',
      second_marker_type: 'INTERNAL',
      is_first_marker_same_as_in_charge: true,
      additional_first_markers: [],
      result_submission_status: published
        ? 'APPROVED'
        : { 2: 'SUBMITTED_FINAL', 3: 'SUBMITTED_TO_STAFF', 4: 'RECEIVED_BY_STAFF' }[id] || 'DRAFT',
      ca_published: published || id === 1,
      marks_config: {},
      publishing_progress: {
        exam_held: id <= 4 || published ? 'HELD' : 'TBH',
        first_marking_collected: id <= 4 || published,
        first_marking_submitted: published || [2, 3, 4].includes(id),
        second_marking_submitted: published || [2, 3, 4].includes(id),
        first_marking_returned: published || [2, 3, 4].includes(id),
        second_marking_collected: published || [2, 3, 4].includes(id),
        second_marking_returned: published || [2, 3, 4].includes(id),
        exam_board: published || id === 4,
        results_published: published,
        head_approved: published || id === 3 || id === 4,
        final_submitted: published || [2, 3, 4].includes(id),
      },
      created_at: now(),
    };
  });
  const registrations = [],
    exams = [],
    marks = [];
  for (const c of courses) {
    const course_id = c.course_id;
    const assessments = ['CA', 'FINAL'].map((exam_type, i) => ({
      course_id,
      exam_id: course_id * 10 + i,
      exam_type,
      exam_title: i ? 'Final Examination' : 'Coursework',
      total_marks: i ? 60 : 40,
      exam_date: day(-10),
    }));
    exams.push(...assessments);
    for (const { user_id: student_id } of users.filter((u) => u.student)) {
      if (student_id === 14 || (student_id === 4 && [5, 6, 9, 10].includes(course_id))) continue;
      registrations.push({
        registration_id: registrations.length + 1,
        course_id,
        student_id,
        attempt_type: 'NORMAL',
        registered_at: now(),
      });
      for (const e of assessments)
        marks.push({
          exam_id: e.exam_id,
          student_id,
          marks_obtained:
            student_id === 4 && course_id === 8
              ? 16
              : e.total_marks - (((student_id + course_id * 3) % 17) + 4),
        });
    }
  }
  const timetables = courses.slice(0, 6).map(({ course_id }, i) => ({
    course_id,
    timetable_id: course_id,
    batch: '24/25',
    semester: '2.1',
    exam_name: 'Semester Examination',
    exam_date: day(i < 4 ? i - 6 : i + 1).slice(0, 10),
    start_time: '09:00',
    end_time: '12:00',
    venue: 'Hall ' + ((i % 2) + 1),
    component: 'Single',
    is_published: true,
    is_dirty: false,
  }));
  return {
    next: 1000,
    users,
    courses,
    departments,
    degrees,
    specializations,
    registrations,
    exams,
    marks,
    timetables,
    limits: [{ limit_id: 1, degree_id: 1, academic_year: 2, max_credits: 30 }],
    periods: [
      {
        period_id: 2,
        window_type: 'MEDICAL_REPEAT_REGISTRATION',
        status: 'OPEN',
        batch: '24/25',
        academic_year: 2,
        semester: '1.2',
        start_date: day(-3),
        end_date: day(14),
      },
      {
        period_id: 1,
        window_type: 'SEMESTER_REGISTRATION',
        status: 'OPEN',
        batch: '24/25',
        academic_year: 2,
        semester: '2.1',
        start_date: day(-5),
        end_date: day(25),
      },
    ],
    logs: [
      {
        log_id: 1,
        user_id: 1,
        created_at: now(),
        entity_name: 'Course',
        entity_id: 1,
        action: 'CREATE',
        ip_address: '127.0.0.1',
        new_values: courses[0],
      },
    ],
    medicals: [
      {
        medical_id: 1,
        student_id: 4,
        exam_name: 'Semester Examination',
        semesters: ['2.1'],
        subjects: [
          {
            ...timetables[0],
            course_code: courses[0].course_code,
            course_name: courses[0].course_name,
            title: courses[0].course_name,
            date: new Date(timetables[0].exam_date).toLocaleDateString('en-GB'),
          },
        ],
        status: 'PENDING',
        created_at: now(),
      },
    ],
    graces: [],
    recorrections: [],
    flags: {},
    files: {},
  };
}
