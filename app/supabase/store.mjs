const LOCKED_FOOTER_CREDIT = 'Designed & Developed by Vitesh';

export function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function supaConfig() {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '');
  return { url, key };
}

async function supaFetch(path, options = {}) {
  const { url, key } = supaConfig();
  const res = await fetch(`${url}${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(json?.message || json?.error || `Supabase error (${res.status})`);
  }
  return json;
}

export function mapMetaFromDb(row) {
  return {
    title: row.title,
    tagline: row.tagline,
    schoolName: row.school_name,
    eventDate: row.event_date,
    eventTime: row.event_time,
    vision: row.vision,
    belief: row.belief,
    schoolLogo: row.school_logo || '',
    footerCredit: LOCKED_FOOTER_CREDIT,
    lastUpdated: row.last_updated
  };
}

export function mapExperienceFromDb(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    subtitle: row.subtitle,
    gradeRange: row.grade_range,
    description: row.description,
    visitorLearning: row.visitor_learning,
    status: row.status,
    comingSoonMessage: row.coming_soon_message || '',
    order: row.sort_order
  };
}

export function mapRoomFromDb(row) {
  return {
    id: row.id,
    number: row.number,
    name: row.name,
    experienceId: row.experience_id,
    subject: row.subject || '',
    notes: row.notes || ''
  };
}

export function mapProjectFromDb(row) {
  return {
    id: row.id,
    experienceId: row.experience_id,
    subject: row.subject,
    subCategory: row.sub_category || '',
    theme: row.theme || '',
    title: row.title,
    grade: row.grade || '',
    section: row.section || '',
    room: row.room || 'Pending confirmation',
    preparationTime: row.preparation_time || '',
    students: Array.isArray(row.students) ? row.students : [],
    studentsStatus: row.students_status || 'Not provided',
    description: row.description || '',
    resources: row.resources || 'Not provided',
    takeaway: row.takeaway || '',
    status: 'Completed',
    image: row.image || '',
    imageType: row.image_type || '',
    imageCredit: row.image_credit || '',
    notes: row.notes || ''
  };
}

export function mapPendingStudentFromDb(row) {
  return {
    id: row.id,
    name: row.name,
    grade: row.grade || '',
    section: row.section || '',
    subject: row.subject || '',
    room: row.room || '',
    resources: row.resources || 'Not provided',
    takeaway: row.takeaway || 'Not provided',
    status: 'Completed'
  };
}

export async function supaReadAll(includeAdmin = false) {
  const [metaRows, expRows, roomRows, projRows] = await Promise.all([
    supaFetch('/rest/v1/site_meta?id=eq.main&select=*'),
    supaFetch('/rest/v1/experiences?select=*&order=sort_order.asc'),
    supaFetch('/rest/v1/rooms?select=*'),
    supaFetch('/rest/v1/projects?select=*')
  ]);

  const result = {
    meta: metaRows[0] ? mapMetaFromDb(metaRows[0]) : null,
    experiences: expRows.map(mapExperienceFromDb),
    rooms: roomRows.map(mapRoomFromDb),
    projects: projRows.map(mapProjectFromDb)
  };

  if (includeAdmin) {
    const [pendingRows, logRows] = await Promise.all([
      supaFetch('/rest/v1/pending_students?select=*'),
      supaFetch('/rest/v1/changelog?select=*&order=timestamp.desc&limit=200')
    ]);
    result.pendingStudents = pendingRows.map(mapPendingStudentFromDb);
    result.changelog = logRows;
  }

  return result;
}

export async function supaUpdateMeta(patch) {
  const body = {
    last_updated: new Date().toISOString(),
    footer_credit: LOCKED_FOOTER_CREDIT
  };
  if (patch.title !== undefined) body.title = String(patch.title);
  if (patch.tagline !== undefined) body.tagline = String(patch.tagline);
  if (patch.schoolName !== undefined) body.school_name = String(patch.schoolName);
  if (patch.eventDate !== undefined) body.event_date = String(patch.eventDate);
  if (patch.eventTime !== undefined) body.event_time = String(patch.eventTime);
  if (patch.vision !== undefined) body.vision = String(patch.vision);
  if (patch.belief !== undefined) body.belief = String(patch.belief);
  if (patch.schoolLogo !== undefined) body.school_logo = String(patch.schoolLogo);

  const rows = await supaFetch('/rest/v1/site_meta?id=eq.main', {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(body)
  });
  return mapMetaFromDb(rows[0]);
}

export async function supaUpdateExperience(id, patch) {
  const body = {};
  if (patch.name !== undefined) body.name = String(patch.name);
  if (patch.subtitle !== undefined) body.subtitle = String(patch.subtitle);
  if (patch.gradeRange !== undefined) body.grade_range = String(patch.gradeRange);
  if (patch.description !== undefined) body.description = String(patch.description);
  if (patch.visitorLearning !== undefined) body.visitor_learning = String(patch.visitorLearning);
  if (patch.status !== undefined) body.status = String(patch.status);
  if (patch.comingSoonMessage !== undefined) body.coming_soon_message = String(patch.comingSoonMessage);

  const rows = await supaFetch(`/rest/v1/experiences?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(body)
  });
  if (!rows.length) return null;
  return mapExperienceFromDb(rows[0]);
}

export async function supaCreateRoom(room) {
  const rows = await supaFetch('/rest/v1/rooms', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      id: room.id,
      number: room.number,
      name: room.name,
      experience_id: room.experienceId,
      subject: room.subject,
      notes: room.notes
    })
  });
  return mapRoomFromDb(rows[0]);
}

export async function supaUpdateRoom(id, patch) {
  const body = {};
  if (patch.number !== undefined) body.number = String(patch.number);
  if (patch.name !== undefined) body.name = String(patch.name);
  if (patch.experienceId !== undefined) body.experience_id = String(patch.experienceId);
  if (patch.subject !== undefined) body.subject = String(patch.subject);
  if (patch.notes !== undefined) body.notes = String(patch.notes);

  const rows = await supaFetch(`/rest/v1/rooms?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(body)
  });
  if (!rows.length) return null;
  return mapRoomFromDb(rows[0]);
}

export async function supaDeleteRoom(id) {
  const rows = await supaFetch(`/rest/v1/rooms?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' }
  });
  return rows[0] ? mapRoomFromDb(rows[0]) : null;
}

export async function supaCreateProject(p) {
  const rows = await supaFetch('/rest/v1/projects', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      id: p.id,
      experience_id: p.experienceId,
      subject: p.subject,
      sub_category: p.subCategory || '',
      theme: p.theme || '',
      title: p.title,
      grade: p.grade || '',
      section: p.section || '',
      room: p.room || 'Pending confirmation',
      preparation_time: p.preparationTime || '',
      students: p.students || [],
      students_status: p.studentsStatus || 'Not provided',
      description: p.description || '',
      resources: p.resources || 'Not provided',
      takeaway: p.takeaway || '',
      status: 'Completed',
      image: p.image || '',
      image_type: p.imageType || '',
      image_credit: p.imageCredit || '',
      notes: p.notes || '',
      updated_at: new Date().toISOString()
    })
  });
  return mapProjectFromDb(rows[0]);
}

export async function supaUpdateProject(id, patch) {
  const body = { updated_at: new Date().toISOString(), status: 'Completed' };
  const map = {
    experienceId: 'experience_id',
    subject: 'subject',
    subCategory: 'sub_category',
    theme: 'theme',
    title: 'title',
    grade: 'grade',
    section: 'section',
    room: 'room',
    preparationTime: 'preparation_time',
    studentsStatus: 'students_status',
    description: 'description',
    resources: 'resources',
    takeaway: 'takeaway',
    image: 'image',
    imageType: 'image_type',
    imageCredit: 'image_credit',
    notes: 'notes'
  };
  for (const [k, col] of Object.entries(map)) {
    if (patch[k] !== undefined) body[col] = String(patch[k]);
  }
  if (Array.isArray(patch.students)) {
    body.students = patch.students;
  }

  const rows = await supaFetch(`/rest/v1/projects?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(body)
  });
  if (!rows.length) return null;
  return mapProjectFromDb(rows[0]);
}

export async function supaDeleteProject(id) {
  const rows = await supaFetch(`/rest/v1/projects?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' }
  });
  return rows[0] ? mapProjectFromDb(rows[0]) : null;
}

export async function supaAssignPendingStudent(studentId, projectId) {
  const sRows = await supaFetch(`/rest/v1/pending_students?id=eq.${encodeURIComponent(studentId)}&select=*`);
  if (!sRows.length) return { error: 'Pending student not found', status: 404 };
  const pRows = await supaFetch(`/rest/v1/projects?id=eq.${encodeURIComponent(projectId)}&select=*`);
  if (!pRows.length) return { error: 'Target project not found', status: 404 };

  const student = mapPendingStudentFromDb(sRows[0]);
  const project = mapProjectFromDb(pRows[0]);
  const updatedStudents = [
    ...project.students,
    { name: student.name, grade: student.grade, section: student.section }
  ];

  const updatedProject = await supaUpdateProject(projectId, {
    students: updatedStudents,
    studentsStatus: 'Confirmed'
  });

  await supaFetch(`/rest/v1/pending_students?id=eq.${encodeURIComponent(studentId)}`, {
    method: 'DELETE'
  });

  return { project: updatedProject, studentName: student.name };
}

export async function supaDeletePendingStudent(id) {
  const rows = await supaFetch(`/rest/v1/pending_students?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' }
  });
  return rows[0] ? mapPendingStudentFromDb(rows[0]) : null;
}

export async function supaAppendChangelog(action, summary) {
  await supaFetch('/rest/v1/changelog', {
    method: 'POST',
    body: JSON.stringify({ action, summary })
  });
}

export async function supaUploadMedia(target, safeFilename, mimeType, buffer) {
  const { url, key } = supaConfig();
  const objectPath = `${target === 'assets' ? 'assets' : 'images'}/${safeFilename}`;
  const res = await fetch(`${url}/storage/v1/object/learnscape-media/${objectPath}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': mimeType,
      'x-upsert': 'true'
    },
    body: buffer
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Storage upload failed (${res.status}): ${errText}`);
  }
  return `${url}/storage/v1/object/public/learnscape-media/${objectPath}`;
}
