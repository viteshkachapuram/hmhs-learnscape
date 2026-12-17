import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildSeedData } from './data/seed.mjs';
import {
  isSupabaseConfigured,
  supaReadAll,
  supaUpdateMeta,
  supaUpdateExperience,
  supaCreateRoom,
  supaUpdateRoom,
  supaDeleteRoom,
  supaCreateProject,
  supaUpdateProject,
  supaDeleteProject,
  supaAssignPendingStudent,
  supaDeletePendingStudent,
  supaAppendChangelog,
  supaUploadMedia
} from './supabase/store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'exhibition.json');
const CHANGELOG_FILE = path.join(DATA_DIR, 'changelog.json');
const IMAGES_DIR = path.join(ROOT_DIR, 'images');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');

const AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');

const PORT = Number(process.env.PORT || 3000);
const LOCKED_FOOTER_CREDIT = 'Designed & Developed by Vitesh';

function getSessionSecret() {
  if (process.env.LEARNSCAPE_SESSION_SECRET) return process.env.LEARNSCAPE_SESSION_SECRET;
  const rec = getAdminAuthRecord();
  return rec?.hash || crypto.randomBytes(32).toString('hex');
}

function getAdminAuthRecord() {
  if (process.env.LEARNSCAPE_ADMIN_HASH) {
    try {
      return JSON.parse(process.env.LEARNSCAPE_ADMIN_HASH);
    } catch {
      return null;
    }
  } else if (fs.existsSync(AUTH_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
    } catch {
      return null;
    }
  }
  return null;
}

function verifyAdminPasskey(passkey) {
  if (typeof passkey !== 'string' || !passkey) return false;
  const record = getAdminAuthRecord();
  if (!record || record.algorithm !== 'argon2id' || !record.salt || !record.hash) {
    return false;
  }
  const candidate = crypto.argon2Sync('argon2id', {
    message: passkey,
    nonce: Buffer.from(record.salt, 'hex'),
    parallelism: record.params?.parallelism || 1,
    passes: record.params?.passes || 3,
    memory: record.params?.memory || 65536,
    tagLength: record.params?.tagLength || 32
  });
  const expected = Buffer.from(record.hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function createSessionToken() {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed.role === 'admin' && Date.now() <= parsed.exp;
  } catch {
    return false;
  }
}

const IS_VERCEL = Boolean(process.env.VERCEL);
const RUNTIME_DATA_FILE = IS_VERCEL ? '/tmp/learnscape-exhibition.json' : DATA_FILE;
const RUNTIME_CHANGELOG_FILE = IS_VERCEL ? '/tmp/learnscape-changelog.json' : CHANGELOG_FILE;

// Ensure directories and data files exist locally
if (!IS_VERCEL) {
  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(buildSeedData(), null, 2), 'utf8');
  }
  if (!fs.existsSync(CHANGELOG_FILE)) {
    fs.writeFileSync(CHANGELOG_FILE, JSON.stringify([], null, 2), 'utf8');
  }
}

const sessions = new Map();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon'
};

function readData() {
  if (IS_VERCEL && fs.existsSync(RUNTIME_DATA_FILE)) {
    return JSON.parse(fs.readFileSync(RUNTIME_DATA_FILE, 'utf8'));
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeData(data) {
  data.meta.footerCredit = LOCKED_FOOTER_CREDIT;
  data.meta.lastUpdated = new Date().toISOString();
  fs.writeFileSync(RUNTIME_DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function appendChangelog(action, summary) {
  const sourceFile = fs.existsSync(RUNTIME_CHANGELOG_FILE) ? RUNTIME_CHANGELOG_FILE : CHANGELOG_FILE;
  const log = fs.existsSync(sourceFile) ? JSON.parse(fs.readFileSync(sourceFile, 'utf8')) : [];
  log.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    action,
    summary
  });
  fs.writeFileSync(RUNTIME_CHANGELOG_FILE, JSON.stringify(log.slice(0, 200), null, 2), 'utf8');
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k) cookies[k] = decodeURIComponent(v.join('='));
  }
  return cookies;
}

function isAuthenticated(req) {
  const cookies = parseCookies(req);
  return verifySessionToken(cookies.learnscape_session);
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function readBody(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(res, baseDir, relPath) {
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(baseDir, safePath);
  if (!fullPath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const headers = { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' };
  if (ext === '.html' || ext === '.css' || ext === '.js' || ext === '.mjs') {
    headers['Cache-Control'] = 'no-store';
  }
  res.writeHead(200, headers);
  fs.createReadStream(fullPath).pipe(res);
}

export async function handleRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  try {
    // Public read-only API
    if (req.method === 'GET' && pathname === '/api/exhibition') {
      if (isSupabaseConfigured()) {
        const data = await supaReadAll(false);
        return sendJson(res, 200, data);
      }
      const data = readData();
      return sendJson(res, 200, {
        meta: data.meta,
        experiences: data.experiences,
        rooms: data.rooms,
        projects: data.projects
      });
    }

    // Auth endpoints
    if (req.method === 'GET' && pathname === '/api/auth/session') {
      return sendJson(res, 200, { authenticated: isAuthenticated(req) });
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const { password } = await readBody(req);
      if (!verifyAdminPasskey(password)) {
        return sendJson(res, 401, { error: 'Invalid administrator password.' });
      }
      const token = createSessionToken();
      return sendJson(
        res,
        200,
        { ok: true },
        {
          'Set-Cookie': `learnscape_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200`
        }
      );
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      return sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': 'learnscape_session=; HttpOnly; Path=/; Max-Age=0' }
      );
    }

    // Admin API guard
    if (pathname.startsWith('/api/admin')) {
      if (!isAuthenticated(req)) {
        return sendJson(res, 401, { error: 'Administrator authentication required.' });
      }

      if (req.method === 'GET' && pathname === '/api/admin/exhibition') {
        if (isSupabaseConfigured()) {
          const data = await supaReadAll(true);
          return sendJson(res, 200, data);
        }
        const data = readData();
        const clFile = fs.existsSync(RUNTIME_CHANGELOG_FILE) ? RUNTIME_CHANGELOG_FILE : CHANGELOG_FILE;
        const changelog = fs.existsSync(clFile) ? JSON.parse(fs.readFileSync(clFile, 'utf8')) : [];
        return sendJson(res, 200, { ...data, changelog });
      }

      if (req.method === 'PUT' && pathname === '/api/admin/meta') {
        const body = await readBody(req);
        if (isSupabaseConfigured()) {
          const meta = await supaUpdateMeta(body);
          await supaAppendChangelog('UPDATE_META', 'Updated site settings, vision, belief, or event details.');
          return sendJson(res, 200, { meta });
        }
        const data = readData();
        const allowed = ['title', 'tagline', 'schoolName', 'eventDate', 'eventTime', 'vision', 'belief', 'schoolLogo'];
        for (const key of allowed) {
          if (body[key] !== undefined) data.meta[key] = String(body[key]);
        }
        writeData(data);
        appendChangelog('UPDATE_META', 'Updated site settings, vision, belief, or event details.');
        return sendJson(res, 200, { meta: data.meta });
      }

      if (req.method === 'PUT' && pathname.startsWith('/api/admin/experiences/')) {
        const id = pathname.split('/').pop();
        const body = await readBody(req);
        if (isSupabaseConfigured()) {
          const exp = await supaUpdateExperience(id, body);
          if (!exp) return sendJson(res, 404, { error: 'Experience not found.' });
          await supaAppendChangelog('UPDATE_EXPERIENCE', `Updated experience "${exp.name}".`);
          return sendJson(res, 200, { experience: exp });
        }
        const data = readData();
        const exp = data.experiences.find((e) => e.id === id);
        if (!exp) return sendJson(res, 404, { error: 'Experience not found.' });
        for (const key of ['name', 'subtitle', 'gradeRange', 'description', 'visitorLearning', 'status', 'comingSoonMessage']) {
          if (body[key] !== undefined) exp[key] = String(body[key]);
        }
        writeData(data);
        appendChangelog('UPDATE_EXPERIENCE', `Updated experience "${exp.name}".`);
        return sendJson(res, 200, { experience: exp });
      }

      if (req.method === 'POST' && pathname === '/api/admin/rooms') {
        const body = await readBody(req);
        const room = {
          id: `room-${crypto.randomBytes(4).toString('hex')}`,
          number: String(body.number || 'Pending confirmation'),
          name: String(body.name || 'Untitled Room'),
          experienceId: String(body.experienceId || 'steam'),
          subject: String(body.subject || ''),
          notes: String(body.notes || '')
        };
        if (isSupabaseConfigured()) {
          const created = await supaCreateRoom(room);
          await supaAppendChangelog('CREATE_ROOM', `Added room ${created.number} (${created.name}).`);
          return sendJson(res, 201, { room: created });
        }
        const data = readData();
        data.rooms.push(room);
        writeData(data);
        appendChangelog('CREATE_ROOM', `Added room ${room.number} (${room.name}).`);
        return sendJson(res, 201, { room });
      }

      if (req.method === 'PUT' && pathname.startsWith('/api/admin/rooms/')) {
        const id = pathname.split('/').pop();
        const body = await readBody(req);
        if (isSupabaseConfigured()) {
          const room = await supaUpdateRoom(id, body);
          if (!room) return sendJson(res, 404, { error: 'Room not found.' });
          await supaAppendChangelog('UPDATE_ROOM', `Updated room ${room.number} (${room.name}).`);
          return sendJson(res, 200, { room });
        }
        const data = readData();
        const room = data.rooms.find((r) => r.id === id);
        if (!room) return sendJson(res, 404, { error: 'Room not found.' });
        for (const key of ['number', 'name', 'experienceId', 'subject', 'notes']) {
          if (body[key] !== undefined) room[key] = String(body[key]);
        }
        writeData(data);
        appendChangelog('UPDATE_ROOM', `Updated room ${room.number} (${room.name}).`);
        return sendJson(res, 200, { room });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/admin/rooms/')) {
        const id = pathname.split('/').pop();
        if (isSupabaseConfigured()) {
          const removed = await supaDeleteRoom(id);
          if (!removed) return sendJson(res, 404, { error: 'Room not found.' });
          await supaAppendChangelog('DELETE_ROOM', `Deleted room ${removed.number} (${removed.name}).`);
          return sendJson(res, 200, { ok: true });
        }
        const data = readData();
        const idx = data.rooms.findIndex((r) => r.id === id);
        if (idx === -1) return sendJson(res, 404, { error: 'Room not found.' });
        const [removed] = data.rooms.splice(idx, 1);
        writeData(data);
        appendChangelog('DELETE_ROOM', `Deleted room ${removed.number} (${removed.name}).`);
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'POST' && pathname === '/api/admin/projects') {
        const body = await readBody(req);
        const project = {
          id: `proj-${crypto.randomBytes(5).toString('hex')}`,
          experienceId: String(body.experienceId || 'steam'),
          subject: String(body.subject || ''),
          subCategory: String(body.subCategory || ''),
          theme: String(body.theme || ''),
          title: String(body.title || 'Untitled Project'),
          grade: String(body.grade || 'Not provided'),
          section: String(body.section || ''),
          room: String(body.room || 'Pending confirmation'),
          preparationTime: String(body.preparationTime || ''),
          students: Array.isArray(body.students) ? body.students : [],
          studentsStatus: String(body.studentsStatus || (body.students?.length ? 'Confirmed' : 'Not provided')),
          description: String(body.description || 'Not provided'),
          resources: String(body.resources || 'Not provided'),
          takeaway: String(body.takeaway || 'Not provided'),
          status: 'Completed',
          image: String(body.image || ''),
          imageType: String(body.imageType || ''),
          imageCredit: String(body.imageCredit || ''),
          notes: String(body.notes || '')
        };
        if (isSupabaseConfigured()) {
          const created = await supaCreateProject(project);
          await supaAppendChangelog('CREATE_PROJECT', `Created project "${created.title}" (${created.subject}).`);
          return sendJson(res, 201, { project: created });
        }
        const data = readData();
        data.projects.push(project);
        writeData(data);
        appendChangelog('CREATE_PROJECT', `Created project "${project.title}" (${project.subject}).`);
        return sendJson(res, 201, { project });
      }

      if (req.method === 'PUT' && pathname.startsWith('/api/admin/projects/')) {
        const id = pathname.split('/').pop();
        const body = await readBody(req);
        if (isSupabaseConfigured()) {
          const project = await supaUpdateProject(id, body);
          if (!project) return sendJson(res, 404, { error: 'Project not found.' });
          await supaAppendChangelog('UPDATE_PROJECT', `Updated project "${project.title}".`);
          return sendJson(res, 200, { project });
        }
        const data = readData();
        const project = data.projects.find((p) => p.id === id);
        if (!project) return sendJson(res, 404, { error: 'Project not found.' });
        const stringFields = [
          'experienceId', 'subject', 'subCategory', 'theme', 'title', 'grade',
          'section', 'room', 'preparationTime', 'studentsStatus', 'description', 'resources',
          'takeaway', 'status', 'image', 'imageType', 'imageCredit', 'notes'
        ];
        for (const key of stringFields) {
          if (body[key] !== undefined) project[key] = String(body[key]);
        }
        if (Array.isArray(body.students)) {
          project.students = body.students.map((s) => ({
            name: String(s.name || '').trim(),
            grade: String(s.grade || ''),
            section: String(s.section || '')
          })).filter((s) => s.name);
        }
        writeData(data);
        appendChangelog('UPDATE_PROJECT', `Updated project "${project.title}".`);
        return sendJson(res, 200, { project });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/admin/projects/')) {
        const id = pathname.split('/').pop();
        if (isSupabaseConfigured()) {
          const removed = await supaDeleteProject(id);
          if (!removed) return sendJson(res, 404, { error: 'Project not found.' });
          await supaAppendChangelog('DELETE_PROJECT', `Deleted project "${removed.title}".`);
          return sendJson(res, 200, { ok: true });
        }
        const data = readData();
        const idx = data.projects.findIndex((p) => p.id === id);
        if (idx === -1) return sendJson(res, 404, { error: 'Project not found.' });
        const [removed] = data.projects.splice(idx, 1);
        writeData(data);
        appendChangelog('DELETE_PROJECT', `Deleted project "${removed.title}".`);
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'POST' && pathname.startsWith('/api/admin/pending-students/') && pathname.endsWith('/assign')) {
        const parts = pathname.split('/');
        const studentId = parts[parts.length - 2];
        const { projectId } = await readBody(req);
        if (isSupabaseConfigured()) {
          const result = await supaAssignPendingStudent(studentId, projectId);
          if (result.error) return sendJson(res, result.status || 400, { error: result.error });
          await supaAppendChangelog('ASSIGN_STUDENT', `Assigned ${result.studentName} to "${result.project.title}".`);
          return sendJson(res, 200, { project: result.project });
        }
        const data = readData();
        const sIdx = data.pendingStudents.findIndex((s) => s.id === studentId);
        if (sIdx === -1) return sendJson(res, 404, { error: 'Pending student not found.' });
        const project = data.projects.find((p) => p.id === projectId);
        if (!project) return sendJson(res, 404, { error: 'Target project not found.' });
        const [student] = data.pendingStudents.splice(sIdx, 1);
        project.students.push({ name: student.name, grade: student.grade, section: student.section });
        project.studentsStatus = 'Confirmed';
        writeData(data);
        appendChangelog('ASSIGN_STUDENT', `Assigned ${student.name} to "${project.title}".`);
        return sendJson(res, 200, { project });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/admin/pending-students/')) {
        const id = pathname.split('/').pop();
        if (isSupabaseConfigured()) {
          const removed = await supaDeletePendingStudent(id);
          if (!removed) return sendJson(res, 404, { error: 'Pending student not found.' });
          await supaAppendChangelog('DELETE_PENDING_STUDENT', `Removed pending student ${removed.name}.`);
          return sendJson(res, 200, { ok: true });
        }
        const data = readData();
        const idx = data.pendingStudents.findIndex((s) => s.id === id);
        if (idx === -1) return sendJson(res, 404, { error: 'Pending student not found.' });
        const [removed] = data.pendingStudents.splice(idx, 1);
        writeData(data);
        appendChangelog('DELETE_PENDING_STUDENT', `Removed pending student ${removed.name}.`);
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'POST' && pathname === '/api/admin/upload') {
        const { target, filename, dataUrl } = await readBody(req);
        const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(dataUrl || '');
        if (!match) return sendJson(res, 400, { error: 'Invalid image data URL.' });
        const safeName = `${Date.now()}-${path.basename(filename || 'upload.png').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const buffer = Buffer.from(match[2], 'base64');

        if (isSupabaseConfigured()) {
          const publicUrl = await supaUploadMedia(target, safeName, match[1], buffer);
          await supaAppendChangelog('UPLOAD_MEDIA', `Uploaded ${publicUrl} to Supabase Storage.`);
          return sendJson(res, 201, { url: publicUrl });
        }

        const folder = target === 'assets' ? ASSETS_DIR : IMAGES_DIR;
        const urlPrefix = target === 'assets' ? '/assets/' : '/images/';
        fs.writeFileSync(path.join(folder, safeName), buffer);
        appendChangelog('UPLOAD_MEDIA', `Uploaded ${urlPrefix}${safeName}.`);
        return sendJson(res, 201, { url: `${urlPrefix}${safeName}` });
      }

      return sendJson(res, 404, { error: 'Admin endpoint not found.' });
    }

    // Serve root /images and /assets
    if (pathname.startsWith('/images/')) {
      return serveStaticFile(res, IMAGES_DIR, pathname.slice('/images/'.length));
    }
    if (pathname.startsWith('/assets/')) {
      return serveStaticFile(res, ASSETS_DIR, pathname.slice('/assets/'.length));
    }

    // Serve Admin page cleanly on /admin
    if (pathname === '/admin' || pathname === '/admin/') {
      return serveStaticFile(res, PUBLIC_DIR, 'admin.html');
    }

    // Serve public static files
    const targetFile = pathname === '/' ? 'index.html' : pathname.slice(1);
    const fullPublic = path.join(PUBLIC_DIR, path.normalize(targetFile));
    if (fs.existsSync(fullPublic) && !fs.statSync(fullPublic).isDirectory()) {
      return serveStaticFile(res, PUBLIC_DIR, targetFile);
    }
    return serveStaticFile(res, PUBLIC_DIR, 'index.html');
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
}

if (!process.env.VERCEL && process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = http.createServer(handleRequest);
  server.listen(PORT, () => {
    console.log(`LEARNSCAPE server running at http://localhost:${PORT}`);
  });
}
