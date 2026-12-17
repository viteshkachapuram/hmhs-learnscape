const root = document.getElementById('app-root');

let state = {
  meta: null,
  experiences: [],
  rooms: [],
  projects: []
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isMissing(val) {
  if (!val) return true;
  const s = String(val).trim().toLowerCase();
  return s === 'not provided' || s === 'pending confirmation' || s === 'details pending';
}

function statusBadge() {
  return `<span class="badge badge-completed">Completed</span>`;
}

function formatGrade(p) {
  if (!p.grade || p.grade === 'Not provided') return 'Class pending';
  return p.section ? `Class ${p.grade} ${p.section}` : `Class ${p.grade}`;
}

function formatRoom(room) {
  if (!room || room === 'N/A') return 'Room N/A';
  if (room.toLowerCase().includes('room') || room.toLowerCase().includes('lab') || room.toLowerCase().includes('pending')) {
    return room;
  }
  return `Room ${room}`;
}

function renderStudentsInline(p) {
  if (p.experienceId === 'art-exhibition') {
    return '';
  }
  if (p.students && p.students.length > 0) {
    const names = p.students.map((s) => esc(s.name)).join(', ');
    return `
      <div class="student-list-inline">
        <span class="label">Presenting Students</span>
        ${names}
      </div>
    `;
  }
  return `
    <div class="student-list-inline">
      <span class="label">Presenting Students</span>
      <span style="color: var(--ink-muted);">${esc(p.studentsStatus || 'Details pending')}</span>
    </div>
  `;
}

function renderProjectCard(p, extraClass = '') {
  const descPreview = !isMissing(p.description)
    ? `<p class="project-desc-preview">${esc(p.description)}</p>`
    : '';
  return `
    <a href="#/project/${encodeURIComponent(p.id)}" class="project-card ${extraClass}">
      <div>
        <div class="project-card-top">
          <span class="project-subject">${esc(p.subject)}${p.theme && p.theme !== p.subject ? ` · ${esc(p.theme)}` : ''}</span>
          <span class="badge badge-room">${esc(formatRoom(p.room))}</span>
        </div>
        <h3 class="project-title">${esc(p.title)}</h3>
        ${renderStudentsInline(p)}
        ${descPreview}
      </div>
      <div class="project-card-meta">
        <span>${p.preparationTime ? `Prep: ${esc(p.preparationTime)}` : esc(formatGrade(p))}</span>
        ${statusBadge()}
      </div>
    </a>
  `;
}

function updateNavActive(routeKey) {
  document.querySelectorAll('.nav-link[data-nav]').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === routeKey);
  });
}

function renderHome() {
  updateNavActive('home');
  const { meta, experiences, projects } = state;

  const cardsHtml = experiences
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((exp, idx) => {
      const count = projects.filter((p) => p.experienceId === exp.id).length;
      const badge =
        exp.status === 'coming_soon'
          ? '<span class="badge badge-pending">Details Coming Soon</span>'
          : `<span class="badge badge-completed">${count} ${count === 1 ? 'Entry' : 'Entries'}</span>`;

      return `
        <a href="#/experience/${encodeURIComponent(exp.slug)}" class="exp-card">
          <div>
            <div class="exp-top">
              <span class="exp-num">0${idx + 1} · ${esc(exp.gradeRange)}</span>
              ${badge}
            </div>
            <h3 class="exp-name">${esc(exp.name)}</h3>
            <p class="exp-sub">${esc(exp.subtitle)}</p>
            <p class="exp-desc">${esc(exp.description)}</p>
          </div>
          <div class="exp-footer">
            <span>Explore experience</span>
            <span aria-hidden="true">→</span>
          </div>
        </a>
      `;
    })
    .join('');

  root.innerHTML = `
    <section class="hero">
      <div class="container">
        <div class="hero-school-lockup">
          ${meta.schoolLogo ? `<img src="${esc(meta.schoolLogo)}" alt="${esc(meta.schoolName)} Logo" class="hero-school-logo" />` : ''}
          <div class="hero-eyebrow" style="margin-bottom:0;">Digital Exhibition Guide · ${esc(meta.schoolName)}</div>
        </div>
        <h1 class="hero-title">${esc(meta.title)}</h1>
        <p class="hero-tagline">${esc(meta.tagline)}</p>
        <div class="hero-meta-bar">
          <div class="hero-meta-item"><strong>Date:</strong> ${esc(meta.eventDate)}</div>
          <div class="hero-meta-item"><strong>Time:</strong> ${esc(meta.eventTime)}</div>
          <div class="hero-meta-item"><strong>Experiences:</strong> ${experiences.length}</div>
        </div>
        <div class="hero-actions">
          <a href="#experiences" class="btn btn-primary" onclick="document.getElementById('experiences-section').scrollIntoView({behavior:'smooth'});return false;">Explore 6 Experiences</a>
          <a href="#/rooms" class="btn btn-secondary">Room Directory</a>
          <a href="#/search" class="btn btn-secondary">Search Student or Project</a>
          <button type="button" id="replay-welcome-btn" class="btn btn-secondary">Replay Welcome</button>
        </div>
      </div>
    </section>

    <section class="section" id="experiences-section">
      <div class="container">
        <div class="section-header">
          <div>
            <p class="section-kicker">Exhibition Directory</p>
            <h2 class="section-title">Six Experiences to Explore</h2>
          </div>
        </div>
        <div class="experiences-grid">
          ${cardsHtml}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-header">
          <div>
            <p class="section-kicker">Philosophy</p>
            <h2 class="section-title">Our Belief &amp; Vision</h2>
          </div>
        </div>
        <div class="philosophy-grid">
          <div class="card belief-card">
            <p class="section-kicker">Our Belief</p>
            <p class="belief-quote">“${esc(meta.belief)}”</p>
          </div>
          <div class="card">
            <p class="section-kicker">Our Vision</p>
            <p class="vision-text">${esc(meta.vision)}</p>
          </div>
        </div>
      </div>
    </section>
  `;

  const replayBtn = document.getElementById('replay-welcome-btn');
  if (replayBtn) {
    replayBtn.addEventListener('click', () => showWelcomeAnimation(true));
  }
}

function renderExperience(slug, activeSubject = 'All') {
  updateNavActive('home');
  const exp = state.experiences.find((e) => e.slug === slug);
  if (!exp) {
    root.innerHTML = `<div class="container page-header"><a href="#/" class="back-link">← Back to Home</a><h1>Experience not found</h1></div>`;
    return;
  }

  const expProjects = state.projects.filter((p) => p.experienceId === exp.id);

  let bodyHtml = '';
  if (exp.status === 'coming_soon' && expProjects.length === 0) {
    bodyHtml = `
      <div class="coming-soon-box">
        <h2>${esc(exp.comingSoonMessage || `${exp.name} — Details Coming Soon`)}</h2>
        <p>Student names, project titles, room allocation, and actual photographs will be published here as soon as they are confirmed by the school.</p>
      </div>
    `;
  } else {
    let filterBarHtml = '';
    let extraNoticeHtml = '';
    let visibleProjects = expProjects;

    if (exp.id === 'steam') {
      const subjects = ['All', 'Mathematics', 'Science', 'English', 'Telugu', 'Social Studies'];
      filterBarHtml = `
        <div class="filter-bar" role="tablist" aria-label="Filter STEAM by subject">
          ${subjects
            .map(
              (sub) => `
              <button class="pill ${activeSubject === sub ? 'active' : ''}" data-subject="${esc(sub)}">
                ${esc(sub)}
              </button>
            `
            )
            .join('')}
        </div>
      `;

      if (activeSubject !== 'All') {
        visibleProjects = expProjects.filter((p) => p.subject === activeSubject);
      }

      if (activeSubject === 'Science' || activeSubject === 'All') {
        extraNoticeHtml += `
          <div class="notice-banner">
            <strong>Science Room Note:</strong> Science is organised into <strong>Science — Models (Room 30)</strong> and <strong>Science — Testing (Room 29)</strong>. Individual project assignments between Room 30 and Room 29 are pending confirmation.
          </div>
        `;
      }
      if (activeSubject === 'English') {
        extraNoticeHtml += `
          <div class="notice-banner">
            <strong>English (Room 27) — The Language Fiesta-Were words come alive:</strong> Only projects with confirmed student associations are shown below. Students awaiting project assignment remain in the Admin Dashboard until confirmed.
          </div>
        `;
      }
      if (activeSubject === 'Social Studies') {
        extraNoticeHtml += `
          <div class="notice-banner">
            <strong>Social Studies (Room 32):</strong> Topics and student groups for Classes 6–9 are displayed as supplied; display titles and Class 8 topic-to-student groupings are pending final confirmation.
          </div>
        `;
      }
    }

    if (exp.id === 'robotics') {
      const physicalProjects = expProjects.filter((p) => p.subCategory !== 'Independent Digital Projects');
      const digitalProjects = expProjects.filter((p) => p.subCategory === 'Independent Digital Projects');
      bodyHtml = `
        <div class="section-header" style="margin-bottom:14px;">
          <div>
            <p class="section-kicker">Library · Robotics Exhibition</p>
            <h2 class="section-title">Physical Robotics Team Projects</h2>
          </div>
        </div>
        <div class="projects-grid">
          ${physicalProjects.map((p) => renderProjectCard(p)).join('')}
        </div>
        <div class="digital-subsection">
          <div class="section-header" style="margin-bottom:14px;">
            <div>
              <p class="section-kicker">Library · Robotics Exhibition</p>
              <h2 class="section-title">Independent Digital Projects</h2>
            </div>
          </div>
          <div class="notice-banner">
            Independent digital innovations presented by <strong>Vitesh</strong> within the Robotics Exhibition at the Library.
          </div>
          <div class="projects-grid">
            ${digitalProjects.map((p) => renderProjectCard(p, 'digital-card')).join('')}
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        ${filterBarHtml}
        ${extraNoticeHtml}
        <div class="projects-grid">
          ${visibleProjects.map((p) => renderProjectCard(p)).join('')}
        </div>
      `;
    }
  }

  root.innerHTML = `
    <div class="page-header">
      <div class="container">
        <a href="#/" class="back-link">← Back to All Experiences</a>
        <h1 class="page-title">${esc(exp.name)}</h1>
        <p class="page-lead">${esc(exp.subtitle)} — ${esc(exp.description)}</p>
        <div class="learning-callout">
          <strong>Explore. Experience. Learn:</strong> ${esc(exp.visitorLearning)}
        </div>
      </div>
    </div>
    <div class="container">
      ${bodyHtml}
    </div>
  `;

  root.querySelectorAll('.pill[data-subject]').forEach((btn) => {
    btn.addEventListener('click', () => {
      renderExperience(slug, btn.dataset.subject);
    });
  });
}

function renderProjectDetail(id) {
  updateNavActive('home');
  const p = state.projects.find((item) => item.id === id);
  if (!p) {
    root.innerHTML = `<div class="container page-header"><a href="#/" class="back-link">← Back to Home</a><h1>Project not found</h1></div>`;
    return;
  }

  const exp = state.experiences.find((e) => e.id === p.experienceId);
  const backHref = exp ? `#/experience/${encodeURIComponent(exp.slug)}` : '#/';
  const backLabel = exp ? `← Back to ${exp.name}` : '← Back to Home';

  const studentsBlock =
    p.experienceId === 'art-exhibition'
      ? ''
      : p.students && p.students.length > 0
      ? `<div class="students-chips">${p.students
          .map(
            (s) =>
              `<span class="student-chip">${esc(s.name)}${
                s.grade ? ` <small style="color:var(--ink-muted);font-weight:500;">(${esc(s.grade)}${s.section ? ' ' + esc(s.section) : ''})</small>` : ''
              }</span>`
          )
          .join('')}</div>`
      : `<p style="margin:0;color:var(--ink-secondary);">${esc(p.studentsStatus || 'Details pending')}</p>`;

  const mediaBlock = p.image
    ? `
      <div>
        <div class="media-frame">
          <img src="${esc(p.image)}" alt="${esc(p.title)}" />
          <div class="media-caption">
            <strong>${esc(p.imageType || 'Actual School Photo')}</strong>
            ${p.imageCredit ? ` · ${esc(p.imageCredit)}` : ''}
          </div>
        </div>
      </div>
    `
    : '';

  root.innerHTML = `
    <div class="page-header">
      <div class="container">
        <a href="${backHref}" class="back-link">${esc(backLabel)}</a>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px;">
          <span class="badge badge-room">${esc(formatRoom(p.room))}</span>
          <span class="badge badge-pending">${esc(formatGrade(p))}</span>
          ${p.preparationTime ? `<span class="badge badge-pending">Prep: ${esc(p.preparationTime)}</span>` : ''}
          ${statusBadge()}
        </div>
        <h1 class="page-title">${esc(p.title)}</h1>
        ${studentsBlock ? `<div style="margin:10px 0 6px;">${studentsBlock}</div>` : ''}
        <p class="page-lead">${esc(p.subject)}${p.theme && p.theme !== p.subject ? ` · ${esc(p.theme)}` : ''}</p>
      </div>
    </div>

    <div class="container">
      <div class="${p.image ? 'detail-layout' : ''}">
        <div>
          <div class="detail-section">
            <h2 class="detail-label">Project Description</h2>
            <p style="margin:0;color:${isMissing(p.description) ? 'var(--ink-muted)' : 'var(--ink)'};">
              ${isMissing(p.description) ? 'Details pending — teacher description not yet supplied.' : esc(p.description)}
            </p>
          </div>

          <div class="detail-section">
            <h2 class="detail-label">What Visitors Will Learn</h2>
            <p style="margin:0;color:${isMissing(p.takeaway) ? 'var(--ink-muted)' : 'var(--ink)'};">
              ${isMissing(p.takeaway) ? 'Details pending' : esc(p.takeaway)}
            </p>
          </div>

          <div class="detail-section">
            <h2 class="detail-label">Relevant Materials &amp; Concepts</h2>
            <p style="margin:0;color:${isMissing(p.resources) ? 'var(--ink-muted)' : 'var(--ink)'};">
              ${isMissing(p.resources) ? 'No material list supplied — concept explained above.' : esc(p.resources)}
            </p>
          </div>

          ${
            p.notes
              ? `<div class="notice-banner"><strong>Note:</strong> ${esc(p.notes)}</div>`
              : ''
          }
        </div>

        ${mediaBlock}
      </div>
    </div>
  `;
}

function renderRooms(selectedRoom = '') {
  updateNavActive('rooms');

  if (selectedRoom) {
    const matching = state.projects.filter((p) => p.room === selectedRoom);
    const roomInfo = state.rooms.find((r) => r.number === selectedRoom);
    root.innerHTML = `
      <div class="page-header">
        <div class="container">
          <a href="#/rooms" class="back-link">← All Rooms</a>
          <h1 class="page-title">${esc(formatRoom(selectedRoom))}</h1>
          <p class="page-lead">${esc(roomInfo ? roomInfo.name : '')}</p>
          ${roomInfo?.notes ? `<div class="notice-banner" style="margin-top:14px;">${esc(roomInfo.notes)}</div>` : ''}
        </div>
      </div>
      <div class="container">
        ${
          matching.length > 0
            ? `<div class="projects-grid">${matching.map(renderProjectCard).join('')}</div>`
            : `<div class="coming-soon-box"><h2>No individual projects assigned to this room yet</h2><p>Projects will appear here once confirmed by the school.</p></div>`
        }
      </div>
    `;
    return;
  }

  const roomsHtml = state.rooms
    .map((r) => {
      const count = state.projects.filter((p) => p.room === r.number).length;
      const exp = state.experiences.find((e) => e.id === r.experienceId);
      return `
        <a href="#/rooms?room=${encodeURIComponent(r.number)}" class="room-card">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <span class="room-number-lg">${esc(formatRoom(r.number))}</span>
              <span class="badge badge-pending">${esc(exp ? exp.name : r.experienceId)}</span>
            </div>
            <h3 style="margin:8px 0 4px;font-size:1rem;font-weight:600;">${esc(r.name)}</h3>
            ${r.notes ? `<p style="margin:0;font-size:0.82rem;color:var(--ink-secondary);">${esc(r.notes)}</p>` : ''}
          </div>
          <div style="font-size:0.82rem;font-weight:600;color:var(--accent);">
            ${count} ${count === 1 ? 'project' : 'projects'} →
          </div>
        </a>
      `;
    })
    .join('');

  root.innerHTML = `
    <div class="page-header">
      <div class="container">
        <a href="#/" class="back-link">← Back to Home</a>
        <h1 class="page-title">Room Directory</h1>
        <p class="page-lead">Tap any room to view the classes, subjects, and projects located there.</p>
      </div>
    </div>
    <div class="container">
      <div class="rooms-grid">${roomsHtml}</div>
    </div>
  `;
}

function renderSearch(initialQuery = '') {
  updateNavActive('search');
  root.innerHTML = `
    <div class="page-header">
      <div class="container">
        <a href="#/" class="back-link">← Back to Home</a>
        <h1 class="page-title">Search Exhibition</h1>
        <p class="page-lead">Find a student by name, a project title, subject, class, or room number.</p>
      </div>
    </div>
    <div class="container">
      <div class="search-box-wrap">
        <input
          id="search-input"
          class="search-input"
          type="search"
          placeholder="Search student name, project title, subject, class (e.g. 7A), or room (e.g. 28)…"
          value="${esc(initialQuery)}"
          autocomplete="off"
        />
      </div>
      <div id="search-results"></div>
    </div>
  `;

  const input = document.getElementById('search-input');
  const resultsEl = document.getElementById('search-results');

  function runSearch(q) {
    const term = q.trim().toLowerCase();
    if (!term) {
      resultsEl.innerHTML = `<p style="color:var(--ink-secondary);">Type a student name, project title, subject, class, or room number to search across ${state.projects.length} exhibition entries.</p>`;
      return;
    }
    const matches = state.projects.filter((p) => {
      const studentHit = (p.students || []).some((s) => s.name.toLowerCase().includes(term));
      return (
        studentHit ||
        p.title.toLowerCase().includes(term) ||
        p.subject.toLowerCase().includes(term) ||
        p.theme.toLowerCase().includes(term) ||
        formatGrade(p).toLowerCase().includes(term) ||
        String(p.room).toLowerCase().includes(term)
      );
    });

    if (matches.length === 0) {
      resultsEl.innerHTML = `<div class="coming-soon-box"><h2>No matching entries found</h2><p>Try searching a different student name, subject, class, or room number.</p></div>`;
      return;
    }

    resultsEl.innerHTML = `
      <p style="margin:0 0 14px;font-size:0.9rem;color:var(--ink-secondary);">Found <strong>${matches.length}</strong> matching ${matches.length === 1 ? 'entry' : 'entries'}</p>
      <div class="projects-grid">${matches.map(renderProjectCard).join('')}</div>
    `;
  }

  input.addEventListener('input', (e) => runSearch(e.target.value));
  runSearch(initialQuery);
  input.focus();
}

function router() {
  const hash = window.location.hash || '#/';
  const [pathPart, queryPart] = hash.slice(1).split('?');
  const params = new URLSearchParams(queryPart || '');

  if (pathPart === '/' || pathPart === '') {
    renderHome();
  } else if (pathPart.startsWith('/experience/')) {
    const slug = decodeURIComponent(pathPart.slice('/experience/'.length));
    renderExperience(slug);
  } else if (pathPart.startsWith('/project/')) {
    const id = decodeURIComponent(pathPart.slice('/project/'.length));
    renderProjectDetail(id);
  } else if (pathPart === '/rooms') {
    renderRooms(params.get('room') || '');
  } else if (pathPart === '/search') {
    renderSearch(params.get('q') || '');
  } else {
    renderHome();
  }
  window.scrollTo(0, 0);
}

const WELCOME_SESSION_KEY = 'learnscape_welcome_v2_seen';
let welcomeAutoTimer = null;
let welcomeLeaveTimer = null;

function dismissWelcomeOverlay() {
  const overlay = document.getElementById('welcome-overlay');
  if (!overlay || overlay.classList.contains('hidden')) return;

  clearTimeout(welcomeAutoTimer);
  clearTimeout(welcomeLeaveTimer);

  try {
    sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
  } catch {
    // Ignore storage errors in restricted mobile browsers
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  overlay.classList.add('is-leaving');
  welcomeLeaveTimer = setTimeout(() => {
    overlay.classList.add('hidden');
    overlay.classList.remove('is-leaving');
  }, reducedMotion ? 160 : 560);
}

function showWelcomeAnimation(forceReplay = false) {
  const overlay = document.getElementById('welcome-overlay');
  if (!overlay) return;

  let alreadySeen = false;
  try {
    alreadySeen = sessionStorage.getItem(WELCOME_SESSION_KEY) === '1';
  } catch {
    alreadySeen = false;
  }

  if (alreadySeen && !forceReplay) {
    overlay.classList.add('hidden');
    return;
  }

  clearTimeout(welcomeAutoTimer);
  clearTimeout(welcomeLeaveTimer);

  // Restart CSS animations cleanly on replay
  if (forceReplay) {
    const glow = overlay.querySelector('.welcome-glow');
    const content = overlay.querySelector('.welcome-content');
    if (glow) {
      glow.style.animation = 'none';
      void glow.offsetHeight;
      glow.style.animation = '';
    }
    if (content) {
      content.style.display = 'none';
      void content.offsetHeight;
      content.style.display = '';
    }
  }

  overlay.classList.remove('is-leaving', 'hidden');

  const skipBtn = document.getElementById('skip-welcome-btn');
  if (skipBtn) {
    skipBtn.onclick = dismissWelcomeOverlay;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  welcomeAutoTimer = setTimeout(dismissWelcomeOverlay, reducedMotion ? 2200 : 4300);
}

async function init() {
  // Show welcome animation immediately on fresh session before rendering homepage
  showWelcomeAnimation(false);

  try {
    const res = await fetch('/api/exhibition');
    if (!res.ok) throw new Error('Failed to load exhibition data');
    state = await res.json();

    document.getElementById('footer-school').textContent = state.meta.schoolName;
    document.getElementById('footer-event').textContent = `${state.meta.eventDate} · ${state.meta.eventTime}`;
    if (state.meta.schoolLogo) {
      const logoEl = document.getElementById('header-logo');
      logoEl.src = state.meta.schoolLogo;
      logoEl.classList.remove('hidden');

      const welcomeLogo = document.getElementById('welcome-logo');
      if (welcomeLogo) {
        welcomeLogo.src = state.meta.schoolLogo;
        welcomeLogo.classList.remove('hidden');
      }
    }

    window.addEventListener('hashchange', router);
    router();
  } catch (err) {
    dismissWelcomeOverlay();
    root.innerHTML = `<div class="container loading-state"><p>Unable to load exhibition data: ${esc(err.message)}</p></div>`;
  }
}

init();
