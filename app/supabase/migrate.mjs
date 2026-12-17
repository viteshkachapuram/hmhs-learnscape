import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_JSON = path.resolve(__dirname, '../data/exhibition.json');
const isDryRun = process.argv.includes('--dry-run');

async function supaUpsert(table, rows, onConflict = 'id') {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '');
  const res = await fetch(`${url}/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify(rows)
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Upsert ${table} failed (${res.status}): ${err}`);
  }
}

async function supaCount(table) {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '');
  const res = await fetch(`${url}/rest/v1/${table}?select=id`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Prefer: 'count=exact'
    }
  });
  if (!res.ok) throw new Error(`Count ${table} failed (${res.status})`);
  const rows = await res.json();
  return rows.length;
}

async function main() {
  if (!fs.existsSync(SOURCE_JSON)) {
    throw new Error(`Source file not found: ${SOURCE_JSON}`);
  }

  const data = JSON.parse(fs.readFileSync(SOURCE_JSON, 'utf8'));
  const expected = {
    site_meta: 1,
    experiences: data.experiences.length,
    rooms: data.rooms.length,
    projects: data.projects.length,
    pending_students: data.pendingStudents.length
  };

  console.log('Pre-migration validation (source exhibition.json untouched):', expected);

  if (isDryRun) {
    console.log('Dry run complete. No changes sent to Supabase.');
    return;
  }

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
    process.exit(1);
  }

  await supaUpsert('site_meta', [
    {
      id: 'main',
      title: data.meta.title,
      tagline: data.meta.tagline,
      school_name: data.meta.schoolName,
      event_date: data.meta.eventDate,
      event_time: data.meta.eventTime,
      vision: data.meta.vision,
      belief: data.meta.belief,
      school_logo: data.meta.schoolLogo || '',
      footer_credit: 'Designed & Developed by Vitesh',
      last_updated: data.meta.lastUpdated || new Date().toISOString()
    }
  ]);

  await supaUpsert(
    'experiences',
    data.experiences.map((e) => ({
      id: e.id,
      slug: e.slug,
      name: e.name,
      subtitle: e.subtitle,
      grade_range: e.gradeRange,
      description: e.description,
      visitor_learning: e.visitorLearning,
      status: e.status || 'active',
      coming_soon_message: e.comingSoonMessage || '',
      sort_order: e.order
    }))
  );

  await supaUpsert(
    'rooms',
    data.rooms.map((r) => ({
      id: r.id,
      number: r.number,
      name: r.name,
      experience_id: r.experienceId,
      subject: r.subject || '',
      notes: r.notes || ''
    }))
  );

  await supaUpsert(
    'projects',
    data.projects.map((p) => ({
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
      notes: p.notes || ''
    }))
  );

  await supaUpsert(
    'pending_students',
    data.pendingStudents.map((s) => ({
      id: s.id,
      name: s.name,
      grade: s.grade || '',
      section: s.section || '',
      subject: s.subject || '',
      room: s.room || '',
      resources: s.resources || 'Not provided',
      takeaway: s.takeaway || 'Not provided',
      status: 'Completed'
    }))
  );

  const actual = {
    site_meta: await supaCount('site_meta'),
    experiences: await supaCount('experiences'),
    rooms: await supaCount('rooms'),
    projects: await supaCount('projects'),
    pending_students: await supaCount('pending_students')
  };

  console.log('Post-migration counts in Supabase:', actual);

  for (const [table, count] of Object.entries(expected)) {
    if (actual[table] !== count) {
      throw new Error(`Count mismatch in ${table}: expected ${count}, got ${actual[table]}`);
    }
  }

  console.log('Migration validated successfully! Source exhibition.json remains untouched.');
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
