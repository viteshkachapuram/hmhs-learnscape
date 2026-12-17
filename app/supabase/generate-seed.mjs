import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_JSON = path.resolve(__dirname, '../data/exhibition.json');
const OUTPUT_SQL = path.join(__dirname, 'seed.sql');

function sqlStr(val) {
  if (val === null || val === undefined) return "''";
  return "'" + String(val).replace(/'/g, "''") + "'";
}

function sqlJsonb(val) {
  const json = JSON.stringify(val ?? []);
  return "'" + json.replace(/'/g, "''") + "'::jsonb";
}

const data = JSON.parse(fs.readFileSync(SOURCE_JSON, 'utf8'));
const lines = [];

lines.push('-- LEARNSCAPE — Idempotent Supabase Data Seed');
lines.push('-- Generated from app/data/exhibition.json (source file untouched)');
lines.push('-- Safe to run in Supabase SQL Editor; uses ON CONFLICT (id) DO NOTHING to preserve newer records.');
lines.push('');
lines.push('BEGIN;');
lines.push('');

// 1. site_meta
const m = data.meta;
lines.push('-- 1. site_meta (1 row)');
lines.push(
  'INSERT INTO public.site_meta (id, title, tagline, school_name, event_date, event_time, vision, belief, school_logo, footer_credit, last_updated)'
);
lines.push('VALUES (');
lines.push(
  '  ' +
    [
      sqlStr('main'),
      sqlStr(m.title),
      sqlStr(m.tagline),
      sqlStr(m.schoolName),
      sqlStr(m.eventDate),
      sqlStr(m.eventTime),
      sqlStr(m.vision),
      sqlStr(m.belief),
      sqlStr(m.schoolLogo || ''),
      sqlStr('Designed & Developed by Vitesh'),
      sqlStr(m.lastUpdated || new Date().toISOString())
    ].join(', ')
);
lines.push(')');
lines.push('ON CONFLICT (id) DO NOTHING;');
lines.push('');

// 2. experiences
lines.push(`-- 2. experiences (${data.experiences.length} rows)`);
lines.push(
  'INSERT INTO public.experiences (id, slug, name, subtitle, grade_range, description, visitor_learning, status, coming_soon_message, sort_order)'
);
lines.push('VALUES');
lines.push(
  data.experiences
    .map(
      (e) =>
        '  (' +
        [
          sqlStr(e.id),
          sqlStr(e.slug),
          sqlStr(e.name),
          sqlStr(e.subtitle),
          sqlStr(e.gradeRange),
          sqlStr(e.description),
          sqlStr(e.visitorLearning),
          sqlStr(e.status || 'active'),
          sqlStr(e.comingSoonMessage || ''),
          Number(e.order || 0)
        ].join(', ') +
        ')'
    )
    .join(',\n')
);
lines.push('ON CONFLICT (id) DO NOTHING;');
lines.push('');

// 3. rooms
lines.push(`-- 3. rooms (${data.rooms.length} rows)`);
lines.push('INSERT INTO public.rooms (id, number, name, experience_id, subject, notes)');
lines.push('VALUES');
lines.push(
  data.rooms
    .map(
      (r) =>
        '  (' +
        [
          sqlStr(r.id),
          sqlStr(r.number),
          sqlStr(r.name),
          sqlStr(r.experienceId),
          sqlStr(r.subject || ''),
          sqlStr(r.notes || '')
        ].join(', ') +
        ')'
    )
    .join(',\n')
);
lines.push('ON CONFLICT (id) DO NOTHING;');
lines.push('');

// 4. projects
lines.push(`-- 4. projects (${data.projects.length} rows)`);
lines.push(
  'INSERT INTO public.projects (id, experience_id, subject, sub_category, theme, title, grade, section, room, preparation_time, students, students_status, description, resources, takeaway, status, image, image_type, image_credit, notes)'
);
lines.push('VALUES');
lines.push(
  data.projects
    .map(
      (p) =>
        '  (' +
        [
          sqlStr(p.id),
          sqlStr(p.experienceId),
          sqlStr(p.subject),
          sqlStr(p.subCategory || ''),
          sqlStr(p.theme || ''),
          sqlStr(p.title),
          sqlStr(p.grade || ''),
          sqlStr(p.section || ''),
          sqlStr(p.room || 'Pending confirmation'),
          sqlStr(p.preparationTime || ''),
          sqlJsonb(p.students || []),
          sqlStr(p.studentsStatus || 'Not provided'),
          sqlStr(p.description || ''),
          sqlStr(p.resources || 'Not provided'),
          sqlStr(p.takeaway || ''),
          sqlStr('Completed'),
          sqlStr(p.image || ''),
          sqlStr(p.imageType || ''),
          sqlStr(p.imageCredit || ''),
          sqlStr(p.notes || '')
        ].join(', ') +
        ')'
    )
    .join(',\n')
);
lines.push('ON CONFLICT (id) DO NOTHING;');
lines.push('');

// 5. pending_students
lines.push(`-- 5. pending_students (${data.pendingStudents.length} rows)`);
lines.push(
  'INSERT INTO public.pending_students (id, name, grade, section, subject, room, resources, takeaway, status)'
);
lines.push('VALUES');
lines.push(
  data.pendingStudents
    .map(
      (s) =>
        '  (' +
        [
          sqlStr(s.id),
          sqlStr(s.name),
          sqlStr(s.grade || ''),
          sqlStr(s.section || ''),
          sqlStr(s.subject || ''),
          sqlStr(s.room || ''),
          sqlStr(s.resources || 'Not provided'),
          sqlStr(s.takeaway || 'Not provided'),
          sqlStr('Completed')
        ].join(', ') +
        ')'
    )
    .join(',\n')
);
lines.push('ON CONFLICT (id) DO NOTHING;');
lines.push('');
lines.push('COMMIT;');

fs.writeFileSync(OUTPUT_SQL, lines.join('\n'), 'utf8');
console.log(`Generated ${OUTPUT_SQL} (${lines.length} lines).`);
