// Component catalog: all interactions are browser-memory-only, no storage or API.
const $ = (selector) => document.querySelector(selector);
const paths = {
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3h.01"/>',
  activity: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18m-11 0v3h4v-3"/>',
  pending: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/>',
  save: '<path d="M5 3h12l4 4v14H3V3h2Zm2 0v6h10V3M7 21v-8h10v8"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
const statuses = [
  ['มาเรียน', 'success', 'check'], ['สาย', 'warning', 'clock'], ['ลาป่วย', 'leave', 'calendar'],
  ['ลากิจ', 'leave', 'calendar'], ['ขาด', 'danger', 'alert'], ['ขออนุญาตเข้าสาย', 'info', 'clock'],
  ['กิจกรรม', 'official', 'activity'], ['รอตรวจสอบ', 'review', 'pending'], ['ยังไม่ยืนยัน', null, 'pending'],
];
function badge(label) { const [, tone, name] = statuses.find(s => s[0] === label); return `<span class="cw-badge" ${tone ? `data-tone="${tone}"` : ''}>${icon(name)}${label}</span>`; }
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
$('#status-examples').innerHTML = statuses.map(s => badge(s[0])).join('');

const rows = [{number:1,name:'นักเรียนตัวอย่าง ก',status:'มาเรียน',time:'07:45'}, {number:2,name:'นักเรียนตัวอย่าง ข',status:'สาย',time:'08:20'}, {number:3,name:'นักเรียนตัวอย่าง ค',status:'กิจกรรม',time:'07:50'}, {number:4,name:'นักเรียนตัวอย่าง ง',status:'ขาด',time:'—'}];
function filterTable(filter) {
  const filtered = rows.filter(r => filter === 'all' || (filter === 'present' ? ['มาเรียน', 'กิจกรรม', 'ขออนุญาตเข้าสาย','สาย'].includes(r.status) : r.status === 'ขาด'));
  $('#table-body').innerHTML = filtered.map(r => `<tr><td>${r.name}</td><td class="number">${r.number}</td><td>${badge(r.status)}</td><td class="tabular">${r.time}</td></tr>`).join('');
  $('#row-count').textContent = `${filtered.length} จาก ${rows.length} รายการ`;
  document.querySelectorAll('[data-table-filter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tableFilter === filter)));
}
document.querySelectorAll('[data-table-filter]').forEach(b => b.addEventListener('click', () => filterTable(b.dataset.tableFilter)));
$('#clear-table-filter').addEventListener('click', () => filterTable('all'));
filterTable('all');

let saveTimer;
const saveLabel = $('#demo-save').innerHTML;
$('#demo-save').addEventListener('click', () => {
  const b = $('#demo-save'); b.disabled = true; b.setAttribute('aria-busy','true'); b.innerHTML = '<span class="cw-spinner" aria-hidden="true"></span>กำลังบันทึก…';
  $('#button-feedback').textContent = 'กำลังบันทึกตัวอย่าง';
  saveTimer = setTimeout(() => { b.disabled = false; b.removeAttribute('aria-busy'); b.innerHTML = saveLabel; $('#button-feedback').textContent = 'บันทึกตัวอย่างสำเร็จ ไม่มีข้อมูลส่งเข้าระบบจริง'; }, 700);
});
$('#demo-reset').addEventListener('click', () => { clearTimeout(saveTimer); $('#demo-save').disabled=false; $('#demo-save').removeAttribute('aria-busy'); $('#demo-save').innerHTML=saveLabel; $('#button-feedback').textContent='ล้างสถานะตัวอย่างแล้ว'; });
$('#open-delete').addEventListener('click', () => $('#confirm-delete').showModal());
$('#open-drawer').addEventListener('click', () => $('#sample-drawer').showModal());
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => document.getElementById(b.dataset.close).close()));
$('#confirm-delete-action').addEventListener('click', () => { $('#confirm-delete').close(); $('#button-feedback').textContent='จำลองการลบสำเร็จ ไม่มีรายการจริงถูกลบ'; });
$('#retry').addEventListener('click', () => { $('#retry').textContent='ลองใหม่สำเร็จ (จำลอง)'; $('#retry').closest('.cw-message').dataset.tone='success'; $('#retry').closest('.cw-message').querySelector('h3').textContent='โหลดข้อมูลตัวอย่างสำเร็จ'; $('#retry').closest('.cw-message').querySelector('p').textContent='ข้อมูลที่กรอกยังอยู่ครบ'; });

function syncNote() { const required = $('#attendance-status').value === 'ขออนุญาตเข้าสาย'; $('#note').required = required; $('#note-required').textContent = required ? '(จำเป็น)' : '(ไม่บังคับ)'; }
function showError(id, invalid) { document.getElementById(id).setAttribute('aria-invalid',String(invalid)); document.getElementById(id === 'student-name' ? 'name-error' : 'note-error').hidden=!invalid; }
$('#attendance-status').addEventListener('change', syncNote);
$('#demo-form').addEventListener('submit', event => {
  event.preventDefault(); syncNote();
  const invalidName = !$('#student-name').value.trim(); const invalidNote = $('#note').required && !$('#note').value.trim();
  showError('student-name',invalidName); showError('note',invalidNote);
  if(invalidName || invalidNote) { $('#form-feedback').textContent='ยังบันทึกไม่ได้ กรุณาตรวจช่องที่ระบุ'; $(invalidName ? '#student-name' : '#note').focus(); return; }
  $('#form-feedback').textContent='บันทึกตัวอย่างสำเร็จ ข้อมูลยังอยู่ในฟอร์ม ไม่มีการส่งเข้าระบบจริง';
});
$('#demo-form').addEventListener('reset', () => { showError('student-name',false); showError('note',false); $('#form-feedback').textContent=''; setTimeout(syncNote,0); });
