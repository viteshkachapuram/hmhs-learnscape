let adminData = null;
let activeTab = 'projects';
let projectFilter = { q: '', experienceId: 'all', subject: 'all' };

const loginView = document.getElementById('login-view');
const dashboardView = document.getElementById('dashboard-view');
const logoutBtn = document.getElementById('logout-btn');
const tabContent = document.getElementById('tab-content');
const modalRoot = document.getElementById('modal-root');

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  document.getElementById('toast-root').appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function loadAdminData() {
  adminData = await api('/api/admin/exhibition');
  renderActiveTab();
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderProjectsTab() {
  const subjects = Array.from(new Set(adminData.projects.map((p) => p.subject).filter(Boolean)));
  const filtered = adminData.projects.filter((p) => {
    if (projectFilter.experienceId !== 'all' && p.experienceId !== projectFilter.experienceId) return false;
    if (projectFilter.subject !== 'all' && p.subject !== projectFilter.subject) return false;
    if (projectFilter.q) {
      const q = projectFilter.q.toLowerCase();
      const sMatch = (p.students || []).some((s) => s.name.toLowerCase().includes(q));
      return (
        sMatch ||
        p.title.toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q) ||
        String(p.room).toLowerCase().includes(q)
      );
    }
    return true;
  });

  tabContent.innerHTML = `
    <div class="card">
      <div class="toolbar">
        <input id="f-q" type="search" placeholder="Search project, student, room…" value="${esc(projectFilter.q)}" style="flex:1;min-width:200px;" />
        <select id="f-exp">
          <option value="all">All Experiences</option>
          ${adminData.experiences.map((e) => `<option value="${esc(e.id)}" ${projectFilter.experienceId === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}
        </select>
        <select id="f-sub">
          <option value="all">All Subjects</option>
          ${subjects.map((s) => `<option value="${esc(s)}" ${projectFilter.subject === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
        </select>
        <button id="add-proj-btn" class="btn btn-primary">+ Add Project</button>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Project</th>
              <th>Subject / Class</th>
              <th>Room</th>
              <th>Students</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map(
                (p) => `
              <tr>
                <td><strong>${esc(p.title)}</strong><br><small style="color:var(--muted);">${esc(p.theme)}</small></td>
                <td>${esc(p.subject)}<br><small>${esc(p.grade)}${p.section ? ' ' + esc(p.section) : ''}</small></td>
                <td>${esc(p.room)}</td>
                <td>${p.students?.length ? esc(p.students.map((s) => s.name).join(', ')) : `<em style="color:var(--muted);">${esc(p.studentsStatus || 'Not provided')}</em>`}</td>
                <td>${esc(p.status)}</td>
                <td style="white-space:nowrap;">
                  <button class="btn" data-edit="${esc(p.id)}">Edit</button>
                  <button class="btn btn-danger" data-del="${esc(p.id)}">Delete</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('f-q').addEventListener('input', (e) => {
    projectFilter.q = e.target.value;
    renderProjectsTab();
  });
  document.getElementById('f-exp').addEventListener('change', (e) => {
    projectFilter.experienceId = e.target.value;
    renderProjectsTab();
  });
  document.getElementById('f-sub').addEventListener('change', (e) => {
    projectFilter.subject = e.target.value;
    renderProjectsTab();
  });
  document.getElementById('add-proj-btn').addEventListener('click', () => openProjectModal(null));
  tabContent.querySelectorAll('[data-edit]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const proj = adminData.projects.find((p) => p.id === btn.dataset.edit);
      if (proj) openProjectModal(proj);
    })
  );
  tabContent.querySelectorAll('[data-del]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const proj = adminData.projects.find((p) => p.id === btn.dataset.del);
      if (!proj) return;
      if (!confirm(`Delete project "${proj.title}"? This action is recorded in the audit log.`)) return;
      try {
        await api(`/api/admin/projects/${encodeURIComponent(proj.id)}`, { method: 'DELETE' });
        showToast('Project deleted');
        await loadAdminData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    })
  );
}

function openProjectModal(proj) {
  const isNew = !proj;
  const p = proj
    ? JSON.parse(JSON.stringify(proj))
    : {
        experienceId: 'steam',
        subject: '',
        subCategory: '',
        theme: '',
        title: '',
        grade: '',
        section: '',
        room: 'Pending confirmation',
        students: [],
        studentsStatus: 'Not provided',
        description: 'Not provided',
        resources: 'Not provided',
        takeaway: 'Not provided',
        status: 'Pending confirmation',
        image: '',
        imageType: '',
        imageCredit: '',
        notes: ''
      };

  modalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal">
        <h2 style="margin-top:0;">${isNew ? 'Add New Project' : `Edit: ${esc(p.title)}`}</h2>
        <form id="proj-form">
          <div class="grid-2">
            <div class="field">
              <label>Experience</label>
              <select name="experienceId">
                ${adminData.experiences.map((e) => `<option value="${esc(e.id)}" ${p.experienceId === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>Subject</label>
              <input name="subject" value="${esc(p.subject)}" required />
            </div>
            <div class="field">
              <label>Project Title</label>
              <input name="title" value="${esc(p.title)}" required />
            </div>
            <div class="field">
              <label>Theme / Subcategory</label>
              <input name="theme" value="${esc(p.theme)}" />
            </div>
            <div class="field">
              <label>Grade / Class</label>
              <input name="grade" value="${esc(p.grade)}" />
            </div>
            <div class="field">
              <label>Section</label>
              <input name="section" value="${esc(p.section)}" />
            </div>
            <div class="field">
              <label>Room</label>
              <input name="room" value="${esc(p.room)}" />
            </div>
            <div class="field">
              <label>Exhibition Status</label>
              <input value="Completed" readonly disabled />
            </div>
          </div>

          <div class="field">
            <label>Presenting Students (one per line: Name | Grade | Section)</label>
            <textarea name="studentsText">${esc((p.students || []).map((s) => [s.name, s.grade, s.section].filter(Boolean).join(' | ')).join('\n'))}</textarea>
          </div>

          <div class="field">
            <label>Description</label>
            <textarea name="description">${esc(p.description)}</textarea>
          </div>

          <div class="grid-2">
            <div class="field">
              <label>Resources / Materials</label>
              <textarea name="resources">${esc(p.resources)}</textarea>
            </div>
            <div class="field">
              <label>Key Takeaway</label>
              <textarea name="takeaway">${esc(p.takeaway)}</textarea>
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label>Image URL (or upload below)</label>
              <input name="image" id="proj-image-url" value="${esc(p.image)}" />
            </div>
            <div class="field">
              <label>Image Type</label>
              <select name="imageType">
                <option value="" ${!p.imageType ? 'selected' : ''}>None</option>
                <option value="Actual School Photo" ${p.imageType === 'Actual School Photo' ? 'selected' : ''}>Actual School Photo</option>
                <option value="Illustrative Reference" ${p.imageType === 'Illustrative Reference' ? 'selected' : ''}>Illustrative Reference</option>
              </select>
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label>Upload Photo to /images/</label>
              <input type="file" id="proj-image-file" accept="image/*" />
            </div>
            <div class="field">
              <label>Image Credit / Attribution</label>
              <input name="imageCredit" value="${esc(p.imageCredit)}" />
            </div>
          </div>

          <div class="field">
            <label>Notes</label>
            <input name="notes" value="${esc(p.notes)}" />
          </div>

          <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;">
            <button type="button" id="cancel-modal" class="btn">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Changes</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.getElementById('cancel-modal').addEventListener('click', () => (modalRoot.innerHTML = ''));

  document.getElementById('proj-image-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await api('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({ target: 'images', filename: file.name, dataUrl })
      });
      document.getElementById('proj-image-url').value = res.url;
      showToast('Image uploaded to /images/');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('proj-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const students = String(fd.get('studentsText') || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, grade = '', section = ''] = line.split('|').map((x) => x.trim());
        return { name, grade, section };
      });

    const payload = {
      experienceId: fd.get('experienceId'),
      subject: fd.get('subject'),
      title: fd.get('title'),
      theme: fd.get('theme'),
      grade: fd.get('grade'),
      section: fd.get('section'),
      room: fd.get('room'),
      status: 'Completed',
      students,
      studentsStatus: students.length ? 'Confirmed' : 'Not provided',
      description: fd.get('description'),
      resources: fd.get('resources'),
      takeaway: fd.get('takeaway'),
      image: fd.get('image'),
      imageType: fd.get('imageType'),
      imageCredit: fd.get('imageCredit'),
      notes: fd.get('notes')
    };

    try {
      if (isNew) {
        await api('/api/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Project created');
      } else {
        await api(`/api/admin/projects/${encodeURIComponent(p.id)}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Project updated');
      }
      modalRoot.innerHTML = '';
      await loadAdminData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function renderPendingTab() {
  const englishProjects = adminData.projects.filter((p) => p.subject === 'English');
  tabContent.innerHTML = `
    <div class="card">
      <h2 style="margin-top:0;">Unassigned Students (${adminData.pendingStudents.length})</h2>
      <p style="color:var(--muted);">These students were supplied without a project title. Assign them to a confirmed project once verified.</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Class</th>
              <th>Subject / Room</th>
              <th>Resources / Takeaway</th>
              <th>Assign to Project</th>
            </tr>
          </thead>
          <tbody>
            ${adminData.pendingStudents
              .map(
                (s) => `
              <tr>
                <td><strong>${esc(s.name)}</strong></td>
                <td>${esc(s.grade)}${s.section ? ' ' + esc(s.section) : ''}</td>
                <td>${esc(s.subject)} (Room ${esc(s.room)})</td>
                <td><small>Resources: ${esc(s.resources)}<br>Takeaway: ${esc(s.takeaway)}</small></td>
                <td>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <select id="assign-${esc(s.id)}">
                      <option value="">Select project…</option>
                      ${englishProjects.map((ep) => `<option value="${esc(ep.id)}">${esc(ep.title)}</option>`).join('')}
                    </select>
                    <button class="btn btn-primary" data-assign="${esc(s.id)}">Assign</button>
                  </div>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  tabContent.querySelectorAll('[data-assign]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const sid = btn.dataset.assign;
      const pid = document.getElementById(`assign-${sid}`).value;
      if (!pid) return showToast('Please select a target project first', 'error');
      try {
        await api(`/api/admin/pending-students/${encodeURIComponent(sid)}/assign`, {
          method: 'POST',
          body: JSON.stringify({ projectId: pid })
        });
        showToast('Student assigned to project');
        await loadAdminData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    })
  );
}

function renderRoomsTab() {
  tabContent.innerHTML = `
    <div class="card">
      <h2 style="margin-top:0;">Experiences</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Status</th><th>Description</th><th>Action</th></tr></thead>
          <tbody>
            ${adminData.experiences
              .map(
                (e) => `
              <tr>
                <td><strong>${esc(e.name)}</strong><br><small>${esc(e.subtitle)}</small></td>
                <td>
                  <select id="exp-status-${esc(e.id)}">
                    <option value="active" ${e.status === 'active' ? 'selected' : ''}>active</option>
                    <option value="coming_soon" ${e.status === 'coming_soon' ? 'selected' : ''}>coming_soon</option>
                  </select>
                </td>
                <td><input id="exp-desc-${esc(e.id)}" value="${esc(e.description)}" style="width:100%;" /></td>
                <td><button class="btn btn-primary" data-save-exp="${esc(e.id)}">Save</button></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <h2 style="margin-top:0;">Room Allocations</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Room #</th><th>Name</th><th>Notes</th><th>Action</th></tr></thead>
          <tbody>
            ${adminData.rooms
              .map(
                (r) => `
              <tr>
                <td><input id="room-num-${esc(r.id)}" value="${esc(r.number)}" style="width:110px;" /></td>
                <td><input id="room-name-${esc(r.id)}" value="${esc(r.name)}" style="width:100%;" /></td>
                <td><input id="room-notes-${esc(r.id)}" value="${esc(r.notes)}" style="width:100%;" /></td>
                <td><button class="btn btn-primary" data-save-room="${esc(r.id)}">Save</button></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  tabContent.querySelectorAll('[data-save-exp]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const id = btn.dataset.saveExp;
      try {
        await api(`/api/admin/experiences/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify({
            status: document.getElementById(`exp-status-${id}`).value,
            description: document.getElementById(`exp-desc-${id}`).value
          })
        });
        showToast('Experience updated');
        await loadAdminData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    })
  );

  tabContent.querySelectorAll('[data-save-room]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const id = btn.dataset.saveRoom;
      try {
        await api(`/api/admin/rooms/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify({
            number: document.getElementById(`room-num-${id}`).value,
            name: document.getElementById(`room-name-${id}`).value,
            notes: document.getElementById(`room-notes-${id}`).value
          })
        });
        showToast('Room updated');
        await loadAdminData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    })
  );
}

function renderSettingsTab() {
  const m = adminData.meta;
  tabContent.innerHTML = `
    <div class="card">
      <h2 style="margin-top:0;">Site Settings &amp; School Branding</h2>
      <form id="meta-form">
        <div class="grid-2">
          <div class="field"><label>Exhibition Title</label><input name="title" value="${esc(m.title)}" /></div>
          <div class="field"><label>Tagline</label><input name="tagline" value="${esc(m.tagline)}" /></div>
          <div class="field"><label>School Name</label><input name="schoolName" value="${esc(m.schoolName)}" /></div>
          <div class="field"><label>Event Date</label><input name="eventDate" value="${esc(m.eventDate)}" /></div>
          <div class="field"><label>Event Time</label><input name="eventTime" value="${esc(m.eventTime)}" /></div>
          <div class="field"><label>School Logo URL</label><input name="schoolLogo" id="meta-logo-url" value="${esc(m.schoolLogo)}" /></div>
        </div>
        <div class="field">
          <label>Upload School Logo to /assets/</label>
          <input type="file" id="meta-logo-file" accept="image/*" />
        </div>
        <div class="field"><label>Our Belief</label><textarea name="belief">${esc(m.belief)}</textarea></div>
        <div class="field"><label>Our Vision</label><textarea name="vision" style="min-height:130px;">${esc(m.vision)}</textarea></div>
        <button type="submit" class="btn btn-primary">Save Settings</button>
      </form>
    </div>
  `;

  document.getElementById('meta-logo-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await api('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({ target: 'assets', filename: file.name, dataUrl })
      });
      document.getElementById('meta-logo-url').value = res.url;
      showToast('Logo uploaded to /assets/');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('meta-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/admin/meta', {
        method: 'PUT',
        body: JSON.stringify(Object.fromEntries(fd.entries()))
      });
      showToast('Site settings saved');
      await loadAdminData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function renderChangelogTab() {
  tabContent.innerHTML = `
    <div class="card">
      <h2 style="margin-top:0;">Admin Audit Log</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Timestamp</th><th>Action</th><th>Summary</th></tr></thead>
          <tbody>
            ${
              adminData.changelog.length
                ? adminData.changelog
                    .map((c) => `<tr><td><small>${esc(c.timestamp)}</small></td><td><strong>${esc(c.action)}</strong></td><td>${esc(c.summary)}</td></tr>`)
                    .join('')
                : '<tr><td colspan="3" style="color:var(--muted);">No edits recorded yet.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderActiveTab() {
  document.querySelectorAll('#admin-tabs .tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === activeTab));
  if (activeTab === 'projects') renderProjectsTab();
  else if (activeTab === 'pending') renderPendingTab();
  else if (activeTab === 'rooms') renderRoomsTab();
  else if (activeTab === 'settings') renderSettingsTab();
  else if (activeTab === 'changelog') renderChangelogTab();
}

document.getElementById('admin-tabs').addEventListener('click', (e) => {
  if (e.target.dataset.tab) {
    activeTab = e.target.dataset.tab;
    renderActiveTab();
  }
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password: document.getElementById('login-password').value })
    });
    loginView.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
    await loadAdminData();
    showToast('Signed in');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

logoutBtn.addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  location.reload();
});

async function init() {
  const { authenticated } = await api('/api/auth/session');
  if (authenticated) {
    dashboardView.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
    await loadAdminData();
  } else {
    loginView.classList.remove('hidden');
  }
}

init();
