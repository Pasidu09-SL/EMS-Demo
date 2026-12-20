import { seed, key, roles, now } from './demo-data.js';
import { model } from './demo-model.js';
import { read } from './demo-read.js';
import { write } from './demo-write.js';

const session = key + '.user';
const passwordKey = (id) => key + '.password.' + id;
async function digest(password) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
  return Array.from(new Uint8Array(bytes)).join('-');
}
async function check(user, password) {
  const saved = localStorage.getItem(passwordKey(user?.user_id));
  if (!user?.is_active || !(saved ? saved === (await digest(password)) : password === 'Demo123!'))
    throw Error('Choose an active demo account and check the password.');
}
export function resetDemo() {
  for (const storage of [sessionStorage, localStorage])
    for (const k of Object.keys(storage)) if (k.startsWith(key)) storage.removeItem(k);
  location.assign(`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/login/`);
}
function attachment(value) {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg', 'application/pdf'].includes(value.type))
      return reject(Error('Use a PDF, PNG or JPEG file.'));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(value);
  });
}
function fileBlob(data) {
  if (!data) throw Error('Attachment unavailable.');
  const [prefix, encoded] = data.split(',');
  return new Blob([Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))], {
    type: prefix.slice(5, -7),
  });
}
async function spreadsheet(rows) {
  const x = await import('xlsx');
  const book = x.utils.book_new();
  x.utils.book_append_sheet(book, x.utils.json_to_sheet(rows), 'EMS Demo');
  return new Blob([x.write(book, { type: 'array', bookType: 'xlsx' })], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
function pdf(lines) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const kids = [];
  for (let i = 0; i < lines.length; i += 46) {
    const content =
      'BT /F1 11 Tf 40 790 Td 16 TL ' +
      lines
        .slice(i, i + 46)
        .map((line) => '(' + String(line).replace(/[^ -~]|[()\\]/g, ' ') + ') Tj T*')
        .join(' ') +
      ' ET';
    kids.push(objects.length + 1 + ' 0 R');
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ' +
        (objects.length + 2) +
        ' 0 R >>',
      '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream',
    );
  }
  objects[1] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
  let out = '%PDF-1.4\n',
    xref = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
  objects.forEach((obj, i) => {
    xref += String(out.length).padStart(10, '0') + ' 00000 n \n';
    out += i + 1 + ' 0 obj\n' + obj + '\nendobj\n';
  });
  return new Blob(
    [
      out,
      xref,
      'trailer\n<< /Size ' +
        (objects.length + 1) +
        ' /Root 1 0 R >>\nstartxref\n' +
        out.length +
        '\n%%EOF',
    ],
    { type: 'application/pdf' },
  );
}
async function imports(db, m, path, file, uid) {
  const validator = await import('./spreadsheet-validator');
  const courses = path.includes('/courses');
  if (path.includes('/exams/')) {
    const x = await import('xlsx'),
      book = x.read(await file.arrayBuffer());
    const exam_id = +path.split('/')[3];
    let count = 0;
    for (const row of x.utils.sheet_to_json(book.Sheets[book.SheetNames[0]])) {
      const student = m.students.find((s) =>
        Object.values(row).some((v) => [s.registration_number, s.index_number].includes(String(v))),
      );
      const score = Number(Object.entries(row).find(([k]) => /mark|score/i.test(k))?.[1]);
      if (!student || !Number.isFinite(score)) continue;
      const student_id = student.student_id;
      db.marks = db.marks.filter((r) => r.exam_id !== exam_id || r.student_id !== student_id);
      db.marks.push({ exam_id, student_id, marks_obtained: score });
      count++;
    }
    if (!count) throw Error('No matching student marks found.');
    return { count };
  }
  const result = await (
    courses
      ? validator.validateCoursesSpreadsheetLocally
      : validator.validateStudentsSpreadsheetLocally
  )(file);
  if (path.endsWith('/validate')) return result;
  if (result.hasBlockingErrors) throw Error('Check the spreadsheet validation errors.');
  for (const row of result.rows) {
    const degreeId =
      m.degrees.find((d) => d.degree_code === (row.degree || row.enrolledDegree))?.degree_id || 1;
    const departmentId =
      m.departments.find((d) => d.department_code === row.department)?.department_id || 1;
    write(
      db,
      m,
      courses ? '/courses' : '/users',
      'post',
      courses
        ? {
            ...row,
            departmentId,
            isGpa: row.gpaStatus === 'GPA',
            degrees: [{ degreeId, status: row.status }],
          }
        : {
            ...row,
            roleId: 4,
            studentProfile: { ...row, degreeId, departmentId, batch: row.enrollmentYear },
          },
      uid,
    );
  }
  return { count: result.validRowsCount };
}
async function dispatch(config) {
  const url = new URL(config.url, location.origin),
    path = url.pathname;
  const q = { ...Object.fromEntries(url.searchParams), ...config.params };
  const method = config.method;
  let b = config.data || {};
  const saved = localStorage.getItem(key);
  const db = saved ? JSON.parse(saved) : seed();
  if (!saved) localStorage.setItem(key, JSON.stringify(db));
  let uid = Number(sessionStorage.getItem(session));
  const account = () => db.users.find((u) => u.user_id === uid);
  const byEmail = () =>
    db.users.find((u) => u.email?.toLowerCase() === b.email?.trim().toLowerCase());
  if (path === '/auth/logout') {
    sessionStorage.removeItem(session);
    return {};
  }
  if (path === '/auth/forgot-password') {
    if (!byEmail()) throw Error('Enter a demo account email.');
    sessionStorage.setItem(key + '.reset', byEmail().user_id);
    return {};
  }
  if (path === '/auth/reset-password' || path === '/profile/change-password') {
    if (path.startsWith('/profile')) await check(account(), b.currentPassword);
    else uid = Number(sessionStorage.getItem(key + '.reset'));
    if (!account()) throw Error('Request a new local reset link.');
    localStorage.setItem(passwordKey(uid), await digest(b.newPassword || b.password));
    sessionStorage.removeItem(key + '.reset');
    return {};
  }
  if (path.startsWith('/auth/')) {
    if (path === '/auth/login') {
      await check(byEmail(), b.password);
      uid = byEmail().user_id;
    }
    if (path === '/auth/demo-portal')
      uid = db.users.find((u) => u.role_id === roles.indexOf(b.role) && u.is_active)?.user_id;
    const u = account();
    if (!u?.is_active) return { user: null };
    sessionStorage.setItem(session, String(uid));
    return {
      user: {
        id: uid,
        email: u.email,
        fullName: u.full_name,
        role: roles[u.role_id],
        phoneNumber: u.phone_number,
        address: u.address,
        isHead: !!u.lecturer?.is_head,
        canSwitchDemoPortal: true,
      },
    };
  }
  const m = model(db);
  const [, area, sub, id] = path.split('/');
  if (path.startsWith('/requests/files/')) return fileBlob(db.files[decodeURIComponent(id)]);
  if (path.endsWith('/pdf')) {
    if (area === 'requests') {
      const r = db[sub + 's'].find((r) => r[sub + '_id'] == id);
      return pdf([
        'EMS Demo / ' + sub,
        m.student(r.student_id)?.full_name,
        r.status,
        r.exam_name || '',
        ...(r.subjects || r.incomplete_subjects || []).map(
          (s) => s.course_code + ' ' + s.course_name,
        ),
      ]);
    }
    const g = m.grid(+id);
    return pdf([
      'EMS Demo / ' + g.course.course_name,
      'Index      Student      CA      Final      Total      Grade',
      ...g.grades.map((r) =>
        [
          m.student(r.student_id).index_number,
          m.student(r.student_id).full_name,
          r.continuous_assessment_marks,
          r.final_exam_marks,
          r.total_marks,
          r.grade,
        ].join('      '),
      ),
    ]);
  }
  if (path.endsWith('/excel'))
    return spreadsheet(
      area === 'marks'
        ? m.grid(+id).students.map((s) => ({
            Index: s.index_number,
            Registration: s.registration_number,
            Student: s.full_name,
            Email: s.email,
          }))
        : m
            .record(uid)
            .courseGrades.filter(
              (g) =>
                g.is_published &&
                !g.is_held &&
                (!q.semester || q.semester === g.course.semester) &&
                (!q.type || q.type === g.type),
            )
            .map((g) => ({
              Code: g.course.course_code,
              Course: g.course.course_name,
              Semester: g.course.semester,
              Grade: g.grade,
              Credits: g.course.credit_value,
            })),
    );
  if (method === 'get') return { data: read(db, m, path, q, uid) };
  let data;
  if (area === 'imports') {
    data = await imports(db, m, path, b.get('file'), uid);
    if (path.endsWith('/validate')) return { data };
  } else {
    if (b instanceof FormData) {
      const fields = {};
      for (const [k, v] of b.entries()) {
        if (v instanceof File) {
          const name = db.next++ + '-' + v.name;
          db.files[name] = await attachment(v);
          fields[k + '_url'] = name;
        } else fields[k] = ['subjects', 'timetable_ids'].includes(k) ? JSON.parse(v) : v;
      }
      b = fields;
    }
    data = write(db, m, path, method, b, uid);
    if (area === 'users' && b.password && data?.user_id)
      localStorage.setItem(passwordKey(data.user_id), await digest(b.password));
  }
  if (!path.endsWith('/verify')) {
    db.logs.unshift({
      log_id: db.next++,
      user_id: uid,
      action: method === 'delete' ? 'DELETE' : method === 'post' ? 'CREATE' : 'UPDATE',
      entity_name: area,
      entity_id: Number(sub) || Number(id) || 0,
      created_at: now(),
      ip_address: '127.0.0.1',
      user_agent: navigator.userAgent,
      new_values: { path },
    });
    localStorage.setItem(key, JSON.stringify(db));
  }
  return {
    data,
    count: data?.count,
    message: data?.count ? 'Imported ' + data.count + ' records.' : 'Saved in this browser.',
  };
}
export async function demoAdapter(config) {
  const response = { config, headers: {}, status: 200, statusText: 'OK' };
  try {
    const result = await dispatch(config);
    return {
      ...response,
      data:
        result instanceof Blob
          ? result
          : result.data instanceof Blob
            ? result.data
            : { success: true, ...result },
    };
  } catch (error) {
    throw Object.assign(error, {
      response: { ...response, status: 400, data: { success: false, message: error.message } },
    });
  }
}
