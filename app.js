(() => {
const C = window.DIP_CONFIG;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const lines = v => String(v ?? "").split(/\r?\n/).map(x => x.trim()).filter(Boolean);
let DOCS = [], view = [], page = 1, pageSize = C.PAGE_SIZE || 25;
const selectedFilters = {
  "filter-hospital": new Set(),
  "filter-experience": new Set(),
  "filter-department": new Set(),
  "filter-designation": new Set(),
  "filter-city": new Set(),
  "filter-location": new Set(),
  "filter-qualification": new Set()
};
const filterOptionHTML = (option, id) => {
  const checked = selectedFilters[id]?.has(option.value) || false;
  return `<button type="button" role="checkbox" aria-checked="${checked}" class="FILTER_OPTION_CLASS${checked ? " selected" : ""}" data-filter="${id}" data-value="${esc(option.value)}"><span class="filter-option-check" aria-hidden="true"></span><span>${esc(option.textContent)}</span></button>`;
};
const selectAllHTML = (id, className) => {
  const select = document.getElementById(id);
  const allValues = [...(select?.options || [])].filter(option => option.value).map(option => option.value);
  const allSelected = allValues.length > 0 && allValues.every(value => selectedFilters[id]?.has(value));
  return `<button type="button" role="checkbox" aria-checked="${allSelected}" class="${className} filter-select-all${allSelected ? " selected" : ""}" data-select-all="${id}"><span class="filter-option-check" aria-hidden="true"></span><span>Select All</span></button>`;
};

let activeFilterId = null;

let shortlist;
try { shortlist = new Set(JSON.parse(localStorage.getItem("dip_shortlist") || "[]")); }
catch { shortlist = new Set(); }
const safeUrl = value => {
  if (!value) return "";
  if (/[…]|\.\.\./.test(String(value))) return "";
  try { const raw = /^https?:\/\//i.test(String(value).trim()) ? String(value).trim() : `https://${String(value).trim()}`; const u = new URL(raw, location.href); return ["http:", "https:"].includes(u.protocol) ? u.href : ""; }
  catch { return ""; }
};

/* ---------- load from Google Sheets (JSONP: works from file:// and any host) ---------- */
function loadSheet() {
  return new Promise((resolve, reject) => {
    if (!C.SHEET_ID || C.SHEET_ID.startsWith("PASTE")) return reject(new Error("SHEET_ID not set in config.js"));
    const cb = "__dip_cb_" + Date.now();
    const s = document.createElement("script");
    const t = setTimeout(() => { done(); reject(new Error("Timed out — is the sheet shared as 'Anyone with the link: Viewer'?")); }, 20000);
    const done = () => { clearTimeout(t); delete window[cb]; s.remove(); };
    window[cb] = r => { done(); r && r.table ? resolve(r.table) : reject(new Error(r?.errors?.[0]?.message || "Bad response")); };
    s.onerror = () => { done(); reject(new Error("Could not load sheet — check sharing (Anyone with link → Viewer).")); };
    s.src = `https://docs.google.com/spreadsheets/d/${C.SHEET_ID}/gviz/tq?gid=${C.GID}&headers=1&tqx=out:json;responseHandler:${cb}`;
    document.body.appendChild(s);
  });
}

/* ---------- map sheet columns -> doctor objects ---------- */
function parseTable(table) {
  const labels = table.cols.map(c => (c.label || "").trim().toLowerCase());
  const find = re => labels.findIndex(l => re.test(l));
  const I = {
    name: find(/^doctor\s*name$/), dept: find(/^(department|speciality|specialty)/), desig: find(/^designation/),
    edu: find(/educational/), inst: find(/institut/), year: find(/^year/), exp: find(/^exp/),
    source: find(/^source$/), sourceUrl: find(/^source\s*(?:link|url)$/),
    photo: find(/photo|image/), expertise: find(/expertise/), phone: find(/appointment\s*contact|contact|phone|mobile/), profile: find(/^profile\s*page/),
    workingAt: find(/^working\s*at$/), city: find(/^city$/), branch: find(/^branch$/), area: find(/^area$/), state: find(/^state$/),
    regId: find(/^(registration|reg\.?\s*id)/), lastChecked: find(/^last\s*checked/), internationalPhone: find(/international.*contact|contact.*international/)
  };
  const branchCols = [];
  for (let n = 1; n <= 10; n++) {
    const b = {
      hospital: find(new RegExp(`hospital\\s*${n}\\b`)),
      city: find(new RegExp(`^city\\s*\\(${n}\\)`)),
      area: find(new RegExp(`^area\\s*\\(${n}\\)`)),
      branch: find(new RegExp(`^branch\\s*\\(${n}\\)$`)),
      url: find(new RegExp(`^branch\\s*\\(${n}\\).*url`)),
    };
    if (b.branch >= 0 || b.city >= 0 || b.hospital >= 0) branchCols.push(b);
  }
  const out = [];
  table.rows.forEach((r, k) => {
    const v = i => (i >= 0 && r.c[i] && r.c[i].v != null) ? String(r.c[i].v).trim() : "";
    const name = v(I.name); if (!name) return;
    const courses = lines(v(I.edu)), insts = lines(v(I.inst)), years = lines(v(I.year));
    const education = courses.map((c, j) => ({course: c, inst: insts[j] || "", year: years[j] || ""}));
    const expText = v(I.exp); const expNum = parseFloat(expText);
    const hospitalLines = lines(v(I.workingAt)), cityLines = lines(v(I.city)), branchLines = lines(v(I.branch)), areaLines = lines(v(I.area)), stateLines = lines(v(I.state)), urlLines = lines(v(I.profile)), phoneLines = lines(v(I.phone));
    const hospital = hospitalLines[0] || v(branchCols[0]?.hospital);
    let branches;
    if (branchCols.length) {
      branches = branchCols.map(b => ({hospital:v(b.hospital)||hospital,branch:v(b.branch),city:v(b.city),area:v(b.area),state:v(I.state),url:v(b.url)||v(I.profile),phone:v(I.phone)})).filter(b=>b.branch||b.city||b.area||b.url);
    } else {
      const count = Math.max(hospitalLines.length,cityLines.length,branchLines.length,areaLines.length,stateLines.length,urlLines.length,phoneLines.length,1);
      branches = Array.from({length:count},(_,i)=>({
        hospital:hospitalLines[i]||hospitalLines[0]||"", branch:branchLines[i]||"", city:cityLines[i]||cityLines[0]||"", area:areaLines[i]||"", state:stateLines[i]||stateLines[0]||"", url:urlLines[i]||urlLines[0]||"", phone:phoneLines[i]||phoneLines[0]||""
      }));
    }
    const source = v(I.source), sourceDomain = source.match(/(?:https?:\/\/)?(?:www\.)?fortishealthcare\.com[^\s]*/i)?.[0] || "";
    const sourceUrl = v(I.sourceUrl) || sourceDomain;
    const d = {
      id: k, name, dept: v(I.dept), desig: v(I.desig), education, hospital,
      expText, exp: isNaN(expNum) ? null : expNum, expertise: lines(v(I.expertise)).flatMap(x=>x.split(/[,;]/)).map(x=>x.trim()).filter(Boolean), branches, source, sourceUrl, photo: v(I.photo), phone: v(I.phone), phoneInternational: v(I.internationalPhone), state: stateLines.join(", "), regId:v(I.regId), lastChecked:v(I.lastChecked)
    };
    d._s = [name, d.dept, d.desig, hospital, expText, d.source, d.sourceUrl, v(I.phone),d.state,d.regId,d.lastChecked,...branches.flatMap(b => [b.hospital,b.branch,b.city,b.area,b.state,b.url,b.phone]), ...courses, ...insts, ...years].join(" ").toLowerCase();
    d._cities = branches.map(b => b.city); d._areas = branches.map(b => b.area);
    out.push(d);
  });
  return out;
}

/* ---------- render (one page of DOM at a time => fast with 10,000+ docs) ---------- */
const dash = v => v ? esc(v) : `<span class="empty">NA</span>`;
function compactListQualification(e) {
  const full = [e.qual, e.spec].filter(Boolean).join(" · ");
  if (/^MCh\s*,?\s*Fellowship in Colorectal/i.test(full)) return "MCh · Colorectal & Robotic Surgery";
  const compact = full.replace(/\bFellowship in\b/gi, "Fellowship:").replace(/\s+/g, " ").trim();
  return compact.length > 46 ? `${compact.slice(0, 43).trimEnd()}…` : compact;
}
/* ---------- helpers for qualification display ---------- */
const INST_RE = /college|university|institute|hospital|aiims|school|rcp|royal|smimer|vnsgu|vnsu|ssgh|gmc|msu|vims|muhs|ltmm|tmh|pgimer|kle|hbni/i;
function parseEdu(e) {
  let rest = (e.course || "").trim(), year = e.year || "", inst = e.inst || "";
  const yearMatch = rest.match(/(?:\(|\s)((?:19|20)\d{2})\)?[.,;]*$/);
  if (!year && yearMatch) year = yearMatch[1];
  if (yearMatch) rest = rest.slice(0, yearMatch.index).trim();
  const fromMatch = rest.match(/\s+from\s+(.+)$/i);
  if (!inst && fromMatch) { inst = fromMatch[1].trim(); rest = rest.slice(0, fromMatch.index).trim(); }

  const groups = [...rest.matchAll(/\(([^()]*)\)/g)].map(g => ({text:g[1].trim(), index:g.index, full:g[0]})).filter(g => g.text);
  const specs = [];
  for (const group of groups) {
    const pieces = group.text.split(/\s+[–-]\s+/).map(x => x.trim()).filter(Boolean);
    const last = pieces[pieces.length - 1] || "";
    if (!inst && (INST_RE.test(group.text) || pieces.length > 1 && INST_RE.test(last))) {
      inst = pieces.length > 1 ? pieces.slice(1).join(" - ") : group.text;
      if (pieces.length > 1) specs.push(pieces[0]);
    } else specs.push(group.text);
  }
  let qual = rest.replace(/\([^()]*\)/g, " ").replace(/\s+[-–]\s*$/, "").replace(/\s+/g, " ").trim();

  const institutionMatch = qual.match(/\b(?:[A-Z][A-Za-z.&'-]*\s+)*(?:College|University|Institute|Hospital|AIIMS|PGIMER|SMIMER|VNSGU|VIMS|MUHS|LTMM|TMH|KLE|HBNI)\b[^,;]*/i);
  if (institutionMatch && institutionMatch.index > 0) {
    const discoveredInstitution = institutionMatch[0].trim();
    inst = [inst, discoveredInstitution].filter(Boolean).join("; ");
    qual = `${qual.slice(0, institutionMatch.index)} ${qual.slice(institutionMatch.index + institutionMatch[0].length)}`.replace(/\s+/g, " ").replace(/[,.-]\s*$/, "").trim();
  }
  return { qual, spec: specs.join(", ").trim(), inst: inst.trim(), year: String(year).trim() };
}
const ICON = {
  cap: `<svg viewBox="0 0 24 24"><path d="M12 3 2 8l10 5 8-4v6h2V8z"/><path d="M6 12v4c0 1.5 3 3 6 3s6-1.5 6-3v-4l-6 3z"/></svg>`,
  bldg: `<svg viewBox="0 0 24 24"><path d="M4 21V5l8-2v18M12 9h8v12M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2"/></svg>`,
  cal: `<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`,
  pin: `<svg viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/></svg>`,
  phone: `<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>`,
  steth: `<svg viewBox="0 0 24 24"><path d="M6 3v6a4 4 0 0 0 8 0V3M10 13v2a4 4 0 0 0 8 0v-2"/><circle cx="18" cy="11" r="2"/></svg>`,
  user: `<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7"/></svg>`,
  link: `<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/></svg>`,
  globe: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>`,
  target: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.500"/></svg>`
};
const ic = k => `<i class="ic">${ICON[k]}</i>`;
const hasExp = d => d.expText && !/not available/i.test(d.expText);

function rowHTML(d) {
  const branches = d.branches.length ? d.branches : [{branch:d.hospital,area:"",url:""}];
  const edu = d.education.map(parseEdu);
  const depts = lines(d.dept), hospitals = branches.map(b=>b.hospital).filter(Boolean), cities=branches.map(b=>b.city).filter(Boolean), states=branches.map(b=>b.state).filter(Boolean);
  const multiCount = Math.max(depts.length, branches.length, hospitals.length, 1);
  const stack = (items, renderItem) => Array.from({length:multiCount}, (_, i) => `<div class="multi-entry">${items[i] ? renderItem(items[i]) : `<span class="empty">—</span>`}</div>`).join("");
  return `<article class="card" data-id="${d.id}" tabindex="0" role="button" aria-label="View ${esc(d.name)} profile">
    <div class="cell serial-cell" data-label="Sr. No.">${d.id + 1}</div>
    <div class="cell doctor-cell"><div class="avatar">${safeUrl(d.photo)?`<img loading="lazy" src="${esc(safeUrl(d.photo))}" alt="">`:`<img loading="lazy" src="doctor-placeholder.webp" alt="Doctor portrait">`}</div><div class="doctor-copy"><div class="name">${esc(d.name)}${d.verified?` <span class="verified-badge" title="Verified profile">✓</span>`:""}</div><small>${esc(lines(d.desig).join(" · ")||"NA")}</small><div class="doctor-source-meta">${safeUrl(d.sourceUrl)?`<span class="doctor-source-website">${ic("globe")}<a href="${esc(safeUrl(d.sourceUrl))}" target="_blank" rel="noopener noreferrer">${esc(new URL(safeUrl(d.sourceUrl)).hostname)}</a></span>`:""}<span class="doctor-source-origin">${ic("link")}<span>${esc(d.hospital || (d.branches[0]?.hospital) || "Hospital")} Official Website</span></span></div>${d.regId||d.lastChecked?`<small class="record-meta">${d.regId?`Reg. ${esc(d.regId)}`:""}${d.regId&&d.lastChecked?" · ":""}${d.lastChecked?`Checked ${esc(d.lastChecked)}`:""}</small>`:""}</div></div>
    <div class="cell qualifications" data-label="Educational qualifications">${edu.length?edu.map(e=>`<div class="edu-item"><b>${dash(e.qual)}</b><span>${dash(e.spec)}</span><span>${dash(e.inst)}</span><em>${e.year?esc(e.year):"NA"}</em></div>`).join(""):`<span class="empty">NA</span>`}</div>
    <div class="cell" data-label="Experience">${hasExp(d)?`${esc(d.expText)} years`:`<span class="empty">NA</span>`}</div>
    <div class="cell multi-cell" data-label="Working at">${stack(hospitals, v => esc(v))}</div>
    <div class="cell multi-cell" data-label="City">${stack(cities, v => esc(v))}</div>
    <div class="cell multi-cell" data-label="Department">${stack(depts, v => esc(v))}</div>
    <div class="cell multi-cell" data-label="Branch / Area">${stack(branches, b => `<span>${dash(b.branch||b.hospital)}</span>${b.area?`<small>${esc(b.area)}</small>`:""}`)}</div>
    <div class="cell multi-cell" data-label="State">${stack(states, v => esc(v))}</div>
    <div class="cell multi-cell" data-label="Profile / Contact">${stack(branches, b => `<button class="profile-link profile-open" data-act="profile" data-id="${d.id}" type="button">View Profile</button>${b.phone?`<small>${esc(b.phone)}</small>`:d.phone?`<small>${esc(d.phone)}</small>`:""}`)}</div>
    <div class="cell shortlist-cell" data-label="Shortlist"><button class="shortlist-icon${shortlist.has(d.name)?" on":""}" data-act="short" type="button" aria-label="${shortlist.has(d.name)?"Remove from":"Add to"} shortlist" aria-pressed="${shortlist.has(d.name)}">${shortlist.has(d.name)?"♥":"♡"}</button></div>
  </article>`;
}
function cardTableHTML(d) {
  const branches = d.branches.length ? d.branches : [{hospital:d.hospital,branch:"",area:"",city:d.city||"",state:d.state||"",phone:d.phone}];
  const edu = d.education.map(parseEdu);
  const depts = lines(d.dept);
  const photo = safeUrl(d.photo) ? `<img loading="lazy" src="${esc(safeUrl(d.photo))}" alt="">` : `<img loading="lazy" src="doctor-placeholder.webp" alt="Doctor portrait">`;
  const branchesHtml = branches.map(b => `<div class="compact-entry"><b>${esc([b.hospital,b.branch].filter(Boolean).join(", ") || "NA")}</b>${b.area || b.city ? `<small>${esc([b.area,b.city].filter(Boolean).join(", "))}</small>` : ""}</div>`).join("");
  const qualifications = edu.length ? edu.map(e => `<div class="compact-edu"><b>${dash(e.qual)}</b><span>${dash(e.spec)}</span><span>${dash(e.inst)}</span><em>${e.year ? esc(e.year) : "NA"}</em></div>`).join("") : `<span class="empty">NA</span>`;
  return `<article class="compact-doctor" data-id="${d.id}">
    <div class="compact-cell compact-doctor-cell"><div class="compact-avatar">${photo}</div><div><b class="compact-name">${esc(d.name)}${d.verified ? ` <span class="verified-badge" title="Verified profile">✓</span>` : ""}</b><small>${esc(lines(d.desig).join(" · ") || "NA")}</small></div></div>
    <div class="compact-cell compact-qualifications">${qualifications}</div>
    <div class="compact-cell">${esc(depts.join(" · ") || "NA")}</div>
    <div class="compact-cell compact-branches">${branchesHtml}</div>
    <div class="compact-cell">${hasExp(d) ? `${esc(d.expText)} years` : `<span class="empty">NA</span>`}</div>
    <div class="compact-cell compact-shortlist"><button class="shortlist-icon${shortlist.has(d.name) ? " on" : ""}" data-act="short" data-id="${d.id}" type="button" aria-label="${shortlist.has(d.name) ? "Remove from" : "Add to"} shortlist" aria-pressed="${shortlist.has(d.name)}">${shortlist.has(d.name) ? "♥" : "♡"}</button></div>
    <div class="compact-cell compact-profile"><button class="profile-link" data-act="profile" data-id="${d.id}" type="button">${branches.some(b => safeUrl(b.url)) ? "View Profile ↗" : "NA"}</button></div>
  </article>`;
}
function listTableHTML(d) {
  const branches = d.branches.length ? d.branches : [{hospital:d.hospital,branch:"",area:"",city:d.city||"",state:d.state||"",phone:d.phone,url:""}];
  const firstBranch = branches[0] || {};
  const hospitalName = firstBranch.hospital || d.hospital || "NA";
  const appointmentPhone = firstBranch.phone || d.phone || "";
  const appointmentPhoneHtml = appointmentPhone ? `<a href="tel:${esc(appointmentPhone.replace(/[^\d+]/g, ""))}">${esc(appointmentPhone)}</a>` : "NA";
  const edu = d.education.map(parseEdu);
  const depts = lines(d.dept);
  const designations = lines(d.desig);
  const qualificationHtml = edu.length
    ? edu.map(e => `<div class="list-qualification-entry">
        <div class="list-qualification-main"><b>${dash(e.qual)}</b></div>
        <div class="list-qualification-institution">${e.inst ? esc(e.inst) : `<span class="demo-value">Demo Institute</span>`}</div>
        <div class="list-qualification-year">${e.year ? esc(e.year) : `<span class="demo-value">20XX</span>`}</div>
      </div>`).join("")
    : `<div class="list-qualification-entry"><div class="list-qualification-main"><b class="empty">Not listed</b></div><div class="list-qualification-institution"><span class="demo-value">Demo Institute</span></div><div class="list-qualification-year"><span class="demo-value">20XX</span></div></div>`;
  const practiceCount = Math.max(branches.length, depts.length, designations.length, 1);
  const departmentRows = Array.from({length:practiceCount}, (_, i) => {
    const department = depts[i] || (depts.length === 1 ? depts[0] : "");
    return `<div class="list-simple-entry">${esc(department || "—")}</div>`;
  }).join("");
  const designationRows = Array.from({length:practiceCount}, (_, i) => {
    const designation = designations[i] || (designations.length === 1 ? designations[0] : "");
    return `<div class="list-simple-entry list-designation-entry">${esc(designation || "—")}</div>`;
  }).join("");
  const branchRows = Array.from({length:practiceCount}, (_, i) => {
    const branch = branches[i] || (branches.length === 1 ? branches[0] : {});
    const branchName = branch.branch || branch.hospital || "—";
    const url = safeUrl(branch.url);
    const profileAction = url
      ? `<a class="profile-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">View profile ↗</a>`
      : `<button class="profile-link" data-act="profile" data-id="${d.id}" data-branch-index="${i}" type="button">View profile</button>`;
    return `<div class="list-simple-entry list-branch-entry"><span class="list-branch-name">${esc(branchName)}</span>${profileAction}</div>`;
  }).join("");
  const photo = safeUrl(d.photo)
    ? `<img loading="lazy" src="${esc(safeUrl(d.photo))}" alt="Portrait of ${esc(d.name)}">`
    : `<img loading="lazy" src="doctor-placeholder.webp" alt="Doctor portrait placeholder">`;
  return `<article class="list-doctor" data-id="${d.id}">
    <div class="list-cell list-serial" data-label="Sr. No.">${d.id + 1}</div>
    <div class="list-cell list-name" data-label="Doctor">
      <div class="list-doctor-identity">
        <div class="list-photo">${photo}</div>
        <div class="list-doctor-hospital">
          <span class="list-name-hospital">${ic("bldg")}<span>${esc(hospitalName)}</span></span>
          ${appointmentPhoneHtml !== "NA" ? `<span class="list-name-phone">${ic("phone")}${appointmentPhoneHtml}</span>` : ""}
        </div>
      </div>
      <div class="list-doctor-copy">
        <b>${esc(d.name)}${d.verified ? ` <span class="verified-badge" title="Verified profile">✓</span>` : ""}</b>
        <div class="list-name-source-meta">
          ${safeUrl(d.sourceUrl) ? `<span class="list-name-website"><span class="list-name-icon" aria-hidden="true">${ic("globe")}</span><a href="${esc(safeUrl(d.sourceUrl))}" target="_blank" rel="noopener noreferrer">${esc(new URL(safeUrl(d.sourceUrl)).hostname)} ↗</a></span>` : ""}
          <span class="list-name-source-origin"><span>Source:</span> <span>${esc(`${hospitalName} Official Website`)}</span></span>
        </div>
      </div>
    </div>
    <div class="list-cell list-education" data-label="Educational qualifications">${qualificationHtml}</div>
    <div class="list-cell list-experience" data-label="Experience">${hasExp(d) ? esc(d.expText) : "Not listed"}</div>
    <div class="list-cell list-department" data-label="Department">${departmentRows}</div>
    <div class="list-cell list-designation" data-label="Designation">${designationRows}</div>
    <div class="list-cell list-areas" data-label="Branch">${branchRows}</div>
    <div class="list-cell list-actions" data-label="Shortlist">
      <button class="shortlist-icon${shortlist.has(d.name) ? " on" : ""}" data-act="short" data-id="${d.id}" type="button" aria-label="${shortlist.has(d.name) ? "Remove from" : "Add to"} shortlist" aria-pressed="${shortlist.has(d.name)}">♥</button>
    </div>
  </article>`;
}
function cardHTML(d) {
  const branches = d.branches.length ? d.branches : [{branch:"",area:"",city:d.city||"",state:d.state||"",hospital:d.hospital,phone:d.phone}];
  const edu = d.education.map(parseEdu), depts = lines(d.dept), desigs = lines(d.desig);
  const initials = d.name.replace(/^dr\.?\s*/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map(n => n[0]).join("").toUpperCase();
  const firstHospital = branches[0]?.hospital || d.hospital || "NA";
  const sourceUrl = safeUrl(d.sourceUrl);
  const sourceText = /official website/i.test(d.source || "") ? `${firstHospital !== "NA" ? `${firstHospital} ` : ""}Official Website` : (d.source || "Official Website");
  const firstBranch = branches[0] || {};
  const firstBranchText = [firstBranch.branch, firstBranch.area, firstBranch.city].filter(Boolean).join(", ") || "NA";
  const firstDepartment = depts[0] || "NA";
  const educationRows = edu.map(e => `<div class="doctor-education-row"><b title="${esc(e.qual)}">${esc(e.qual || "—")}</b><i>${ic("bldg")}${esc(e.inst || "—")}</i><em>${ic("cal")}${esc(e.year || "N/A")}</em></div>`).join("");
  const locationRows = branches.map((b, i) => { const phone = b.phone || d.phone || ""; const phoneHtml = phone ? `<a href="tel:${esc(phone.replace(/[^\d+]/g, ""))}">${esc(phone)}</a>` : "NA"; return `<div class="doctor-location-row"><span data-label="Branch" class="location-branch"><b>${esc(b.hospital || d.hospital || "NA")}</b></span><span data-label="Department">${esc(depts[i] || depts[0] || "NA")}</span><span data-label="Designation">${esc(desigs[i] || desigs[0] || "NA")}</span><span data-label="City">${esc(b.city || "NA")}</span><span data-label="Area">${esc(b.branch || b.area || "NA")}</span><span data-label="Profile"><button class="profile-link" data-act="profile" data-id="${d.id}" type="button">View Profile</button></span><span data-label="Appointment Contact No.">${phoneHtml}</span></div>`; }).join("");
  const appointment = d.phone ? `<a class="doctor-book" href="tel:${esc(d.phone.replace(/[^+\d]/g, ""))}">Book appointment</a>` : `<button class="doctor-book" type="button" data-act="book-sample">Book appointment</button>`;
  const extraSpecialties = depts.length > 1 ? `<p class="summary-specialties">${esc(depts.slice(1).join(", "))}</p>` : "";
  const photo = safeUrl(d.photo) ? `<img src="${esc(safeUrl(d.photo))}" alt="Portrait of ${esc(d.name)}" loading="lazy">` : `<img src="doctor-placeholder.webp" alt="Doctor portrait" loading="lazy">`;
  const verified = d.verified ? `<span class="verified-badge" title="Verified profile" aria-label="Verified">✓</span>` : "";
  const ratingText = d.rating != null ? `${esc(d.rating)}${d.reviewCount != null ? ` · ${esc(d.reviewCount)} reviews` : ""}` : "Not provided";
  const feeText = d.consultationFee != null ? esc(d.consultationFee) : "Not provided";
  const availabilityText = d.availability ? esc(d.availability) : "Not listed";
  return `<article class="doctor-card profile-card"><div class="doctor-card-top"><aside class="doctor-summary"><div class="summary-heading"><div class="doctor-photo">${photo}</div><div class="summary-name"><h2>${esc(d.name)} ${verified}</h2></div></div><div class="doctor-identity-details"><span><small>Designation</small><b>${esc(desigs[0] || "NA")}</b></span><span><small>Department</small><b>${esc(depts[0] || "NA")}</b></span><span><small>Branch Name</small><b>${esc(firstBranch.branch || "NA")}</b></span></div></aside><section class="doctor-card-main"><div class="doctor-card-meta"><div class="summary-detail hospital-contact"><span>${ic("bldg")}<b>${esc(firstHospital)}</b></span></div>${hasExp(d) ? `<div class="summary-fact experience-fact">${ic("cal")}<span><b>Experience :</b> ${esc(d.expText)} years</span></div>` : ""}<div class="summary-actions">${appointment}<button class="doctor-shortlist${shortlist.has(d.name) ? " on" : ""}" data-act="short" data-id="${d.id}" type="button" aria-pressed="${shortlist.has(d.name)}">${shortlist.has(d.name) ? "♥ Shortlist" : "♡ Shortlist"}</button></div></div><section class="doctor-education"><h3>${ic("cap")}Educational Qualifications</h3><div class="doctor-education-head"><b>Course</b><b>Institution</b><b>Year</b></div><div class="doctor-education-list">${educationRows || `<div class="doctor-education-row"><b>NA</b><i>—</i><em>N/A</em></div>`}</div></section></section></div><section class="doctor-locations"><h3>${ic("pin")}Practice Locations <span>${branches.length}</span></h3><div class="doctor-location-head"><b>Branch Name</b><b>Department</b><b>Designation</b><b>City</b><b>Branch Area</b><b>Profile</b><b>Appointment Contact No.</b></div>${locationRows}</section><div class="source-strip card-source-strip"><span>${ic("link")}Source: <b>${esc(sourceText)}</b></span>${sourceUrl?`<span class="sep"></span><span>${ic("globe")}Website: <a href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(new URL(sourceUrl).hostname)} ↗</a></span>`:""}</div></article>`;  return `<article class="doctor-card profile-card"><div class="doctor-card-top"><aside class="doctor-summary"><div class="summary-heading"><div class="doctor-photo">${photo}</div><div class="summary-name"><h2>${esc(d.name)} ${verified}</h2><p>${esc(desigs.join(" · ") || "NA")}</p></div></div><span class="department-pill">${esc(depts[0] || "Doctor")}</span>${extraSpecialties}<div class="summary-rule"></div><div class="summary-fact">${ic("pin")}<span>${esc(cityText || "NA")}</span></div>${hasExp(d) ? `<div class="summary-fact">${ic("cal")}<span>${esc(d.expText)} years experience</span></div>` : ""}<div class="summary-actions">${appointment}<button class="doctor-shortlist${shortlist.has(d.name) ? " on" : ""}" data-act="short" data-id="${d.id}" type="button" aria-pressed="${shortlist.has(d.name)}">${shortlist.has(d.name) ? "♥" : "♡"}</button></div></aside><section class="doctor-education"><h3>${ic("cap")}Education and qualifications</h3><div class="doctor-education-head"><b>Course</b><b>Institution</b><b>Year</b></div><div class="doctor-education-list">${educationRows || `<div class="doctor-education-row"><b>NA</b><i>—</i><em>N/A</em></div>`}</div></section></div><section class="doctor-locations"><h3>${ic("pin")}Practice locations <span>${branches.length}</span></h3><div class="doctor-location-head"><b>Branch / Hospital</b><b>Department</b><b>Designation</b><b>Location</b><b>Appointment contact</b><b>Doctor profile</b></div>${locationRows}</section></article>`;
}
function openProfile(d, selectedBranchIndex = -1) {
  const branches = d.branches.length ? d.branches : [{hospital:d.hospital,branch:"",city:"",area:"",url:""}];
  const edu = (d.education.length ? d.education : [{course:"",inst:"",year:""}]).map(parseEdu);
  const portrait = safeUrl(d.photo);
  const initials = d.name.replace(/^dr\.?\s*/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map(n => n[0]).join("").toUpperCase();
  const exp = hasExp(d) ? `${esc(d.expText)} Years Experience` : "";
  const sourceUrl = safeUrl(d.sourceUrl);
  const hospitalName = d.hospital || branches[0]?.hospital || "";
  const sourceText = /official website/i.test(d.source || "") ? `${hospitalName ? `${hospitalName} ` : ""}Official Website` : (d.source || "Official Website");
  const phone = d.phone ? esc(d.phone) : "";
  const bookingProfileUrl = safeUrl(branches.find(b => safeUrl(b.url))?.url);
  const chips = (d.expertise && d.expertise.length) ? d.expertise : [d.dept, d.desig].filter(Boolean);
  const chipHtml = chips.slice(0,3).map(c=>`<span>${esc(c)}</span>`).join("") + (chips.length>3?`<span class="more-chip">+${chips.length-3} More</span>`:"");
  const rows = branches.map((b, i)=>`<tr${i === selectedBranchIndex ? ' class="is-selected"' : ''}><td class="loc-name">${ic("bldg")}${dash(b.branch||b.hospital)}</td><td>${dash(d.dept)}</td><td>${dash(d.desig)}</td><td>${ic("pin")}${dash([b.area,b.city].filter(Boolean).join(", "))}</td><td>${phone?`${ic("phone")}<b>${phone}</b>`:dash("")}</td><td>${safeUrl(b.url)?`<a href="${esc(safeUrl(b.url))}" target="_blank" rel="noopener noreferrer">View Profile ↗</a>`:dash("")}</td></tr>`).join("");
  $("#modal-content").innerHTML = `<div class="profile-layout">
  <aside class="profile-sidebar">${portrait?`<img class="profile-photo" src="${esc(portrait)}" alt="Portrait of ${esc(d.name)}">`:`<img class="profile-photo" src="doctor-placeholder.webp" alt="Doctor portrait">`}<h2 id="modal-name">${esc(d.name)}${d.verified?` <span class="verified-badge" title="Verified profile">✓</span>`:""}</h2><span class="specialty">${esc(d.dept||d.desig||"Doctor")}</span>
    <div class="side-detail">${ic("steth")}<div><small>Department</small><b>${esc(d.dept||"NA")}</b></div></div>
    <div class="side-detail">${ic("user")}<div><small>Designation</small><b>${esc(d.desig||"NA")}</b></div></div>
    <div class="side-detail">${ic("pin")}<div><small>City</small><b>${esc(branches[0]?.city||"NA")}</b></div></div>
    <div class="side-foot">${exp?`<p>${ic("cal")}${exp}</p>`:""}<p>${ic("bldg")}${esc(d.hospital||"Hospital not listed")}</p></div>
  </aside>
  <div class="profile-main">
    <section class="panel"><div class="panel-head"><h3>${ic("cap")}Educational Qualifications</h3>${d.hospital?`<span class="pill">${ic("bldg")}${esc(d.hospital)}</span>`:""}${exp?`<span class="pill">${ic("cal")}${exp}</span>`:""}<span class="spacer"></span>${phone?`<a class="btn primary" href="tel:${esc(d.phone.replace(/[^+\d]/g,""))}">${ic("cal")}Book Appointment</a>`:bookingProfileUrl?`<a class="btn primary" href="${esc(bookingProfileUrl)}" target="_blank" rel="noopener noreferrer">${ic("cal")}Book Appointment</a>`:`<button class="btn primary" data-act="book-sample" type="button">${ic("cal")}Book Appointment</button>`}<button class="btn save${shortlist.has(d.name)?" on":""}" data-act="short" data-id="${d.id}" type="button">${shortlist.has(d.name)?"♥ Shortlisted":"♡ Shortlist"}</button></div>
      <table class="detail-table edu-table"><thead><tr><th>Qualification</th><th>Course / Specialization</th><th>Institution</th><th class="yr">Year</th></tr></thead><tbody>${edu.map(e=>`<tr><td>${dash(e.qual)}</td><td>${dash(e.spec)}</td><td>${dash(e.inst)}</td><td class="yr">${e.year?`<span class="year">${esc(e.year)}</span>`:`<span class="year na">N/A</span>`}</td></tr>`).join("")}</tbody></table></section>
    <section class="expertise"><strong>${ic("target")}Expertise</strong>${chipHtml}</section>
    <section class="panel"><h3 class="loc-title">${ic("pin")}Practice Locations (${branches.length})</h3>
      <div class="tscroll"><table class="detail-table locations"><thead><tr><th>Branch / Hospital</th><th>Department</th><th>Designation</th><th>Location</th><th>Appointment Contact No.</th><th>Doctor Profile</th></tr></thead><tbody>${rows}</tbody></table></div></section>
    <div class="source-strip">${sourceUrl?`<span>${ic("globe")}Website: <a href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(new URL(sourceUrl).hostname)} ↗</a></span><span class="sep"></span>`:""}<span>${ic("link")}Source: <b>${esc(sourceText)}</b></span></div>
  </div></div>`;
  $("#profile-modal").classList.add("open"); $("#profile-modal").setAttribute("aria-hidden","false"); document.body.classList.add("modal-open");
}
function closeProfile(){ $("#profile-modal").classList.remove("open"); $("#profile-modal").setAttribute("aria-hidden","true"); document.body.classList.remove("modal-open"); }
function render() {
  const total = view.length, pages = Math.max(1, Math.ceil(total / pageSize));
  page = Math.min(page, pages);
  const slice = view.slice((page - 1) * pageSize, page * pageSize);
  const isCard = document.body.dataset.view !== "list";
  const summary = $("#results-summary");
  if (summary) summary.textContent = total ? "" : "No doctors found";
  $("#gridhead").hidden = isCard;
  $("#gridhead").classList.toggle("list-head", !isCard);
  const gridhead = $("#gridhead");
  const viewControls = $("#view-controls");
  const controlsHome = $("#controls-home-slot");
  const searchPanel = viewControls.querySelector(".directory-search") || $("#toolbar-search-slot").querySelector(".directory-search") || gridhead.querySelector(".list-search-header .directory-search");
  const filtersPanel = viewControls.querySelector(".filters-panel") || $("#card-controls-slot").querySelector(".filters-panel");
  // Keep the filters in the requested two-row order:
  // Row 1: City, Department, Experience, Qualifications
  // Row 2: Hospital, Branch / Area, Designation
  const filterLabels = ["#filter-city", "#filter-department", "#filter-experience", "#filter-qualification", "#filter-hospital", "#filter-location", "#filter-designation"].map(selector => $(selector).closest("label"));
  controlsHome.append(viewControls);
  $("#toolbar-search-slot").append(searchPanel);
  $("#card-controls-slot").append(filtersPanel);
  // Place the filter panel above the search and Cards/List controls.
  const cardControlsSlot = $("#card-controls-slot");
  const resultsToolbar = document.querySelector(".results-toolbar");
  if (cardControlsSlot && resultsToolbar && resultsToolbar.parentNode) {
    resultsToolbar.parentNode.insertBefore(cardControlsSlot, resultsToolbar);
  }
  filterLabels.forEach(label => filtersPanel.append(label));
  filtersPanel.hidden = false;
  filtersPanel.querySelectorAll("label").forEach(label => {
    const select = label.querySelector("select");
    if (!select || label.querySelector(".card-filter-wrap")) return;
    const caption = (label.childNodes[0]?.textContent || "Filter").trim();
    const wrap = document.createElement("div");
    wrap.className = "card-filter-wrap";
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "card-filter-trigger";
    trigger.setAttribute("aria-expanded", "false");
    trigger.textContent = caption;
    const popover = document.createElement("div");
    popover.className = "card-filter-popover";
    popover.hidden = true;
    const search = document.createElement("input");
    search.type = "search";
    search.className = "card-filter-search";
    search.placeholder = "Search options...";
    search.setAttribute("aria-label", `Search ${caption} options`);
    search.autocomplete = "off";
    const options = document.createElement("div");
    options.className = "card-filter-options";
    const refreshOptions = () => {
      options.innerHTML = selectAllHTML(select.id, "card-filter-option") + [...select.options].filter(option => option.value).map(option =>
        filterOptionHTML(option, select.id).replace("FILTER_OPTION_CLASS", "card-filter-option")
      ).join("");
    };
    refreshOptions();
    popover.append(search, options);
    wrap.append(trigger, popover);
    select.classList.add("card-filter-native");
    label.append(wrap);
    trigger.addEventListener("click", () => {
      const opening = popover.hidden;
      filtersPanel.querySelectorAll(".card-filter-popover").forEach(menu => menu.hidden = true);
      filtersPanel.querySelectorAll(".card-filter-trigger").forEach(button => {
        button.setAttribute("aria-expanded", "false");
        button.closest("label")?.classList.remove("filter-open");
      });
      popover.hidden = !opening;
      trigger.setAttribute("aria-expanded", String(opening));
      if (opening) {
        activeFilterId = select.id;
        label.classList.add("filter-open");
        search.value = "";
        options.querySelectorAll(".card-filter-option").forEach(option => option.hidden = false);
        search.focus();
      }
    });
    search.addEventListener("input", () => {
      const query = search.value.trim().toLowerCase();
      options.querySelectorAll(".card-filter-option").forEach(option => option.hidden = !option.textContent.toLowerCase().includes(query));
    });
    options.addEventListener("click", event => {
      const selectAll = event.target.closest("[data-select-all]");
      if (selectAll) {
        event.preventDefault(); event.stopPropagation();
        const id = selectAll.dataset.selectAll, values = selectedFilters[id];
        const all = [...select.options].filter(item => item.value).map(item => item.value);
        const shouldSelect = !all.every(value => values.has(value));
        values.clear(); if (shouldSelect) all.forEach(value => values.add(value));
        refreshOptions(); activeFilterId = id; applyFilters();
        popover.hidden = false; trigger.setAttribute("aria-expanded", "true"); label.classList.add("filter-open");
        return;
      }
      const option = event.target.closest(".card-filter-option");
      if (!option || option.dataset.selectAll) return;
      event.preventDefault();
      event.stopPropagation();
      const values = selectedFilters[select.id];
      values.has(option.dataset.value) ? values.delete(option.dataset.value) : values.add(option.dataset.value);
      refreshOptions();
      trigger.textContent = caption;
      activeFilterId = select.id;
      applyFilters();
      const stillOpen = wrap.querySelector(".card-filter-popover");
      if (stillOpen) {
        stillOpen.hidden = false;
        trigger.setAttribute("aria-expanded", "true");
        label.classList.add("filter-open");
      }
    });
    select.addEventListener("change", () => {
      trigger.textContent = caption;
      refreshOptions();
    });
  });
  gridhead.innerHTML = isCard ? `<div><b>DOCTOR</b></div><div><b>EDUCATIONAL QUALIFICATIONS</b></div><div><b>DEPARTMENT</b></div><div><b>HOSPITAL</b></div><div><b>EXPERIENCE</b></div><div><b>SHORTLIST</b></div><div><b>PROFILE PAGE</b></div>` : `<div><b>S. NO.</b></div><div class="list-filterable-header"><button class="list-column-filter" type="button" aria-expanded="false">DOCTOR</button><div class="list-filter-popover list-hospital-filter" hidden></div></div><div class="list-filterable-header"><button class="list-column-filter" type="button" aria-expanded="false">EDUCATION</button><div class="list-filter-popover list-qualification-filter" hidden></div></div><div class="list-filterable-header"><button class="list-column-filter exp-column-filter" type="button" aria-expanded="false"><span class="exp-heading-label">EXP <small>(IN YRS)</small></span></button><div class="list-filter-popover list-experience-filter" hidden></div></div><div class="list-filterable-header"><button class="list-column-filter" type="button" aria-expanded="false">DEPARTMENT</button><div class="list-filter-popover list-department-filter" hidden></div></div><div class="list-filterable-header"><button class="list-column-filter" type="button" aria-expanded="false">DESIGNATION</button><div class="list-filter-popover list-designation-filter" hidden></div></div><div class="list-filterable-header"><button class="list-column-filter" type="button" aria-expanded="false">BRANCH</button><div class="list-filter-popover list-location-filter" hidden></div></div><div class="shortlist-heading" aria-label="Shortlist"><b>SHORTLIST</b></div>`;
  if (!isCard) {
    const filterTargets = {"#filter-hospital":".list-hospital-filter","#filter-experience":".list-experience-filter","#filter-department":".list-department-filter","#filter-designation":".list-designation-filter","#filter-location":".list-location-filter","#filter-qualification":".list-qualification-filter"};
    Object.entries(filterTargets).forEach(([selector, target]) => {
      const source = $(selector);
      const popover = gridhead.querySelector(target);
      popover.innerHTML = `<input class="list-filter-search" type="search" placeholder="Search..." aria-label="Search ${selector.slice(1)} options" autocomplete="off"><div class="list-filter-options">${selectAllHTML(selector.slice(1), "list-filter-option")}${[...source.options].filter(option => option.value).map(option => filterOptionHTML(option, selector.slice(1)).replace("FILTER_OPTION_CLASS", "list-filter-option")).join("")}</div>`;
    });
  }  $("#rows").classList.toggle("card-view", isCard);
  $("#rows").classList.toggle("list-view", !isCard);
  $("#rows").innerHTML = slice.length ? slice.map(isCard ? cardHTML : listTableHTML).join("") : `<div class="none">No doctors match these filters.</div>`;
  renderPager(pages);
  if (activeFilterId) {
    const cardSelect = $("#" + activeFilterId);
    const cardWrap = cardSelect?.closest("label")?.querySelector(".card-filter-wrap");
    if (cardWrap) {
      const menu = cardWrap.querySelector(".card-filter-popover");
      const trigger = cardWrap.querySelector(".card-filter-trigger");
      menu.hidden = false;
      trigger.textContent = cardWrap.closest("label")?.childNodes[0]?.textContent?.trim() || trigger.textContent;
      trigger.setAttribute("aria-expanded", "true");
      const select = $("#" + activeFilterId);
      const options = menu.querySelector(".card-filter-options");
      if (select && options) {
        options.innerHTML = selectAllHTML(activeFilterId, "card-filter-option") + [...select.options].filter(item => item.value).map(item =>
          filterOptionHTML(item, activeFilterId).replace("FILTER_OPTION_CLASS", "card-filter-option")
        ).join("");
      }
      cardWrap.closest("label")?.classList.add("filter-open");
    } else {
      const map = {
        "filter-hospital":".list-hospital-filter",
        "filter-experience":".list-experience-filter",
        "filter-department":".list-department-filter",
        "filter-designation":".list-designation-filter",
        "filter-location":".list-location-filter",
        "filter-qualification":".list-qualification-filter"
      };
      const menu = map[activeFilterId] && $("#gridhead").querySelector(map[activeFilterId]);
      if (menu) {
        menu.hidden = false;
        menu.closest(".list-filterable-header")?.querySelector(".list-column-filter")?.setAttribute("aria-expanded", "true");
        const select = $("#" + activeFilterId);
        const options = menu.querySelector(".list-filter-options");
        if (select && options) {
          options.innerHTML = selectAllHTML(activeFilterId, "list-filter-option") + [...select.options].filter(item => item.value).map(item =>
            filterOptionHTML(item, activeFilterId).replace("FILTER_OPTION_CLASS", "list-filter-option")
          ).join("");
        }
      }
    }
  }
}
function renderPager(pages) {
  const p = $("#pager"); if (pages <= 1) { p.innerHTML = ""; return; }
  const set = new Set([1, pages, page, page-1, page+1, page-2, page+2].filter(n => n >= 1 && n <= pages));
  const nums = [...set].sort((a,b)=>a-b); let html = `<button data-p="${page-1}" ${page===1?"disabled":""}>‹</button>`, prev = 0;
  nums.forEach(n => { if (n - prev > 1) html += `<button disabled>…</button>`; html += `<button data-p="${n}" class="${n===page?"cur":""}">${n}</button>`; prev = n; });
  p.innerHTML = html + `<button data-p="${page+1}" ${page===pages?"disabled":""}>›</button>`;
}

function optionSet(select, values, placeholder) {
  const selected = select.value;
  select.innerHTML = `<option value="">${placeholder}</option>` + values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");
  if (values.includes(selected)) select.value=selected;
}
function setupFilters() {
  const unique = values => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const hospitals = unique(DOCS.flatMap(d => (d.branches || []).map(b => b.hospital).concat(d.hospital || [])));
  const departments = unique(DOCS.flatMap(d => lines(d.dept)));
  const designations = unique(DOCS.flatMap(d => lines(d.desig)));
  const cities = unique(DOCS.flatMap(d => (d.branches || []).map(b => b.city)));
  const locations = unique(DOCS.flatMap(d => (d.branches || []).map(b => [b.branch, b.area, b.city, b.state].filter(Boolean).join(" · "))));
  const qualifications = unique(DOCS.flatMap(d => (d.education || []).map(e => parseEdu(e).qual)));
  optionSet($("#filter-hospital"), hospitals, "All hospitals");
  optionSet($("#filter-department"), departments, "All departments");
  optionSet($("#filter-designation"), designations, "All designations");
  optionSet($("#filter-city"), cities, "All cities");
  optionSet($("#filter-location"), locations, "All locations");
  optionSet($("#filter-qualification"), qualifications, "All qualifications");
}
function applyFilters() {
  const nameQuery = $("#search-name").value.trim().toLowerCase();
  const hospital = selectedFilters["filter-hospital"];
  const experience = selectedFilters["filter-experience"];
  const department = selectedFilters["filter-department"];
  const designation = selectedFilters["filter-designation"];
  const city = selectedFilters["filter-city"];
  const location = selectedFilters["filter-location"];
  const qualification = selectedFilters["filter-qualification"];
  view = DOCS.filter(d => {
    const branches = d.branches || [];
    const branchRecords = branches.length ? branches : [{hospital:d.hospital,city:d.city,state:d.state}];
    const nameMatch = !nameQuery || d.name.toLowerCase().includes(nameQuery);
    const hospitalMatch = !hospital.size || branchRecords.some(b => hospital.has(b.hospital || d.hospital));
    const departmentMatch = !department.size || lines(d.dept).some(value => department.has(value));
    const designationMatch = !designation.size || lines(d.desig).some(value => designation.has(value));
    const cityMatch = !city.size || branchRecords.some(b => city.has(b.city));
    const locationMatch = !location.size || branchRecords.some(b => location.has([b.branch, b.area, b.city, b.state].filter(Boolean).join(" · ")));
    const qualificationMatch = !qualification.size || (d.education || []).some(e => qualification.has(parseEdu(e).qual));
    const parsedYears = Number(d.exp ?? parseFloat(d.expText));
    const years = Number.isFinite(parsedYears) ? parsedYears : null;
    const experienceMatch = !experience.size || (years != null && (
      experience.has("0to5") && years >= 0 && years <= 5 ||
      experience.has("6to10") && years > 5 && years <= 10 ||
      experience.has("11to15") && years > 10 && years <= 15 ||
      experience.has("16to20") && years > 15 && years <= 20 ||
      experience.has("21to25") && years > 20 && years <= 25 ||
      experience.has("26to30") && years > 25 && years <= 30 ||
      experience.has("over30") && years > 30
    ));
    return nameMatch && hospitalMatch && experienceMatch && departmentMatch && designationMatch && cityMatch && locationMatch && qualificationMatch;
  });
  const sort = $("#sort-by").value;
  if (sort === "experience") view.sort((a, b) => (Number(b.exp) || parseFloat(b.expText) || 0) - (Number(a.exp) || parseFloat(a.expText) || 0));
  if (sort === "rating") view.sort((a, b) => (Number(b.rating) || -1) - (Number(a.rating) || -1));
  if (sort === "fee") view.sort((a, b) => (Number(a.consultationFee) || Infinity) - (Number(b.consultationFee) || Infinity));
  page = 1;
  render();
}function setShortlist(d) {
  shortlist.has(d.name) ? shortlist.delete(d.name) : shortlist.add(d.name);
  localStorage.setItem("dip_shortlist",JSON.stringify([...shortlist]));
  const on=shortlist.has(d.name);
  document.querySelectorAll(`[data-act="short"][data-id="${d.id}"]`).forEach(b=>{
    b.classList.toggle("on",on); b.setAttribute("aria-pressed",String(on));
    b.textContent=b.classList.contains("shortlist-icon")?(on || b.closest(".list-shortlist") ? "♥" : "♡"):(on?"♥ Shortlisted":"♡ Shortlist");
    b.setAttribute("aria-label",`${on?"Remove from":"Add to"} shortlist`);
  });
}
document.addEventListener("click", e => {
  if (e.target.closest("#card-controls-slot")) return;
  document.querySelectorAll("#card-controls-slot .card-filter-popover").forEach(menu => menu.hidden = true);
  document.querySelectorAll("#card-controls-slot .card-filter-trigger").forEach(button => {
    button.setAttribute("aria-expanded", "false");
    button.closest("label")?.classList.remove("filter-open");
  });
  if (!e.target.closest("#gridhead")) activeFilterId = null;
});
$("#gridhead").addEventListener("input", e => {
  const search = e.target.closest(".list-filter-search");
  if (!search) return;
  const query = search.value.trim().toLowerCase();
  search.parentElement.querySelectorAll(".list-filter-option").forEach(option => {
    option.hidden = !option.textContent.toLowerCase().includes(query);
  });
});
$("#gridhead").addEventListener("click", e => {
  const selectAll = e.target.closest(".list-filter-option[data-select-all]");
  if (selectAll) {
    e.preventDefault(); e.stopPropagation();
    const id = selectAll.dataset.selectAll, values = selectedFilters[id], select = $("#" + id);
    const all = [...(select?.options || [])].filter(item => item.value).map(item => item.value);
    const shouldSelect = !all.every(value => values.has(value));
    values.clear(); if (shouldSelect) all.forEach(value => values.add(value));
    activeFilterId = id; applyFilters();
    const stillOpen = $("#gridhead").querySelector(".list-" + ({
      "filter-hospital":"hospital", "filter-experience":"experience", "filter-department":"department",
      "filter-designation":"designation", "filter-location":"location", "filter-qualification":"qualification"
    }[id]) + "-filter");
    if (stillOpen) { stillOpen.hidden = false; stillOpen.closest(".list-filterable-header")?.querySelector(".list-column-filter")?.setAttribute("aria-expanded", "true"); }
    return;
  }
  const option = e.target.closest(".list-filter-option");
  if (option) {
    e.preventDefault();
    e.stopPropagation();
    const values = selectedFilters[option.dataset.filter];
    if (values) {
      values.has(option.dataset.value) ? values.delete(option.dataset.value) : values.add(option.dataset.value);
      const select = $("#" + option.dataset.filter);
      const popover = option.closest(".list-filter-popover");
      const target = popover?.querySelector(".list-filter-options");
      if (target && select) {
        activeFilterId = select.id;
        applyFilters();
        const stillOpen = $("#gridhead").querySelector(".list-" + ({
          "filter-hospital":"hospital",
          "filter-experience":"experience",
          "filter-department":"department",
          "filter-designation":"designation",
          "filter-location":"location",
          "filter-qualification":"qualification"
        }[select.id]) + "-filter");
        if (stillOpen) {
          stillOpen.hidden = false;
          stillOpen.closest(".list-filterable-header")?.querySelector(".list-column-filter")?.setAttribute("aria-expanded", "true");
        }
      }
    }
    return;
  }
  const heading = e.target.closest(".list-column-filter");
  if (heading) {
    const cell = heading.closest(".list-filterable-header");
    const popover = cell.querySelector(".list-filter-popover");
    const opening = popover.hidden;
    $("#gridhead").querySelectorAll(".list-filter-popover").forEach(menu => menu.hidden = true);
    $("#gridhead").querySelectorAll(".list-column-filter").forEach(button => button.setAttribute("aria-expanded", "false"));
    popover.hidden = !opening;
    heading.setAttribute("aria-expanded", String(opening));
    activeFilterId = opening ? ({
      "list-hospital-filter":"filter-hospital",
      "list-experience-filter":"filter-experience",
      "list-department-filter":"filter-department",
      "list-designation-filter":"filter-designation",
      "list-location-filter":"filter-location",
      "list-qualification-filter":"filter-qualification"
    }[popover.classList[1]] || null) : null;
    return;
  }
  if (!e.target.closest(".list-filter-popover") && !e.target.closest(".list-column-filter")) {
    $("#gridhead").querySelectorAll(".list-filter-popover").forEach(menu => menu.hidden = true);
    $("#gridhead").querySelectorAll(".list-column-filter").forEach(button => button.setAttribute("aria-expanded", "false"));
    activeFilterId = null;
  }
});
$("#search-form").addEventListener("submit",e=>{e.preventDefault();applyFilters();});
$("#search-name").addEventListener("input",applyFilters);
["#filter-hospital","#filter-experience","#filter-department","#filter-designation","#filter-city","#filter-location","#filter-qualification","#sort-by"].forEach(s=>$(s).addEventListener("change",applyFilters));

$("#page-size").addEventListener("change",e=>{pageSize=+e.target.value;page=1;render();});
$("#pager").addEventListener("click",e=>{const b=e.target.closest("button[data-p]");if(!b)return;page=+b.dataset.p;render();window.scrollTo({top:0,behavior:"smooth"});});
$("#rows").addEventListener("click",e=>{
  const card=e.target.closest(".card, .doctor-card, .compact-doctor, .list-doctor"); if(!card)return;
  const b=e.target.closest("button[data-act]"); if(!b)return;
  const d=DOCS.find(x=>x.id===+(b.dataset.id??card.dataset.id)); if(!d)return;
  if(b.dataset.act==="short")setShortlist(d);
  else if(b.dataset.act==="profile")openProfile(d, b.dataset.branchIndex == null ? -1 : +b.dataset.branchIndex);
  else if(b.dataset.act==="book-sample")alert("Appointment contact details are not listed. Please contact the hospital.");
});
$("#modal-content").addEventListener("click",e=>{const b=e.target.closest('button[data-act="short"]');if(b){const d=DOCS.find(x=>x.id===+b.dataset.id);if(d)setShortlist(d);}});
$("#profile-modal").addEventListener("click",e=>{if(e.target.hasAttribute("data-close"))closeProfile();});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeProfile();});
document.querySelectorAll("[data-view]").forEach(button=>button.addEventListener("click",()=>{document.body.dataset.view=button.dataset.view;document.querySelectorAll("[data-view]").forEach(b=>{b.classList.toggle("active",b===button);b.setAttribute("aria-pressed",String(b===button));});render();}));

/* ---------- boot ---------- */
(async () => {
  $("#page-size").value = String(pageSize);
  try {
    if (Array.isArray(window.DIP_DATA)) DOCS = window.DIP_DATA.slice(0, C.MAX_DOCTORS || Infinity);
    else DOCS = parseTable(await loadSheet()).slice(0, C.MAX_DOCTORS || Infinity);
    DOCS.forEach((d,i)=>d.id=i);
    setupFilters();
    const sort=$("#sort-by");
    sort.value = "default"; // Recommended is the initial ordering.
    sort.querySelector('[value="rating"]').disabled=!DOCS.some(d=>d.rating!=null);
    sort.querySelector('[value="fee"]').disabled=!DOCS.some(d=>d.consultationFee!=null);
  } catch (error) { DOCS = []; const banner=$("#banner"); banner.textContent=`Doctor records could not be loaded. Check doctors-data.js and reload. (${error.message})`; banner.hidden=false; }
  view = DOCS; render();
})();
})();
