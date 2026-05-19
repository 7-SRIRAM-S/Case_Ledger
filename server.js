// NO I18N
/**
 * Case Ledger — Legal Firm CRM
 * Complete Node.js backend: Express REST API + WebSocket real-time updates.
 * 5 entities, full CRUD, filtering/sorting/pagination, seeded data.
 */

const express = require('express'); //NO I18N
const http = require('http'); //NO I18N
const { WebSocketServer } = require('ws'); //NO I18N
const path = require('path'); //NO I18N

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'))); //NO I18N

/* ═══════════════════════════════════════════════════════════════════════════
   IN-MEMORY DATA STORE
   ═══════════════════════════════════════════════════════════════════════════ */

const db = {
  cases: [],
  clients: [],
  attorneys: [],
  courtDates: [],
  billing: []
};

const counters = { cases: 1000, clients: 1000, attorneys: 1000, courtDates: 1000, billing: 1000 };
const prefixes = { cases: 'CASE', clients: 'CLI', attorneys: 'ATT', courtDates: 'CD', billing: 'INV' }; //NO I18N

function nextId(col) { counters[col]++; return `${prefixes[col]}-${counters[col]}`; }
function now() { return new Date().toISOString(); }

/* ═══════════════════════════════════════════════════════════════════════════
   CRUD HELPERS
   ═══════════════════════════════════════════════════════════════════════════ */

function createEntity(col, data) {
  const entity = { id: nextId(col), ...data, createdAt: data.createdAt || now(), updatedAt: now() };
  db[col].push(entity);
  return entity;
}

function updateEntity(col, id, data) {
  const idx = db[col].findIndex(e => e.id === id);
  if (idx === -1) return null;
  const { id: _id, createdAt, ...rest } = data;
  db[col][idx] = { ...db[col][idx], ...rest, updatedAt: now() };
  return db[col][idx];
}

function deleteEntity(col, id) {
  const idx = db[col].findIndex(e => e.id === id);
  if (idx === -1) return null;
  return db[col].splice(idx, 1)[0];
}

function findById(col, id) { return db[col].find(e => e.id === id) || null; }

function queryCollection(col, query) {
  let results = [...db[col]];

  // Search across string fields
  if (query.search) {
    const q = query.search.toLowerCase();
    results = results.filter(item =>
      Object.values(item).some(v => typeof v === 'string' && v.toLowerCase().includes(q)) //NO I18N
    );
  }

  // Field filters
  const reserved = ['search', 'sort', 'page', 'limit', 'order']; //NO I18N
  Object.keys(query).forEach(key => {
    if (reserved.includes(key)) return;
    const val = query[key];
    if (val === undefined || val === '') return;
    results = results.filter(item => {
      if (item[key] === undefined) return true;
      return String(item[key]).toLowerCase() === String(val).toLowerCase();
    });
  });

  const total = results.length;

  // Sorting
  if (query.sort) {
    const field = query.sort;
    const order = query.order === 'asc' ? 1 : -1; //NO I18N
    results.sort((a, b) => {
      const va = a[field] ?? '';
      const vb = b[field] ?? '';
      if (va < vb) return -1 * order;
      if (va > vb) return 1 * order;
      return 0;
    });
  } else {
    results.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  // Pagination
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 50));
  const offset = (page - 1) * limit;
  const paged = results.slice(offset, offset + limit);

  return { data: paged, total, page, limit, totalPages: Math.ceil(total / limit) };
}

/* ═══════════════════════════════════════════════════════════════════════════
   WEBSOCKET
   ═══════════════════════════════════════════════════════════════════════════ */

function broadcast(type, entity, data) {
  const msg = JSON.stringify({ type, entity, data, timestamp: now() });
  wss.clients.forEach(c => { if (c.readyState === 1) c.send(msg); });
}

wss.on('connection', ws => {
  ws.send(JSON.stringify({ type: 'connected', entity: 'system', data: { message: 'Connected to Case Ledger CRM' }, timestamp: now() })); //NO I18N
});

/* ═══════════════════════════════════════════════════════════════════════════
   GENERIC CRUD ROUTE FACTORY
   ═══════════════════════════════════════════════════════════════════════════ */

function registerCRUD(routeName, col, label) {
  app.get(`/api/${routeName}`, (req, res) => {
    try { res.json(queryCollection(col, req.query)); }
    catch (e) { res.status(500).json({ error: e.message }); }
  });

  app.get(`/api/${routeName}/:id`, (req, res) => {
    const e = findById(col, req.params.id);
    if (!e) return res.status(404).json({ error: `${label} not found` });
    res.json(e);
  });

  app.post(`/api/${routeName}`, (req, res) => {
    try {
      const e = createEntity(col, req.body);
      broadcast(`${label.toLowerCase().replace(/\s/g, '_')}_created`, routeName, e); //NO I18N
      res.status(201).json(e);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.put(`/api/${routeName}/:id`, (req, res) => {
    const e = updateEntity(col, req.params.id, req.body);
    if (!e) return res.status(404).json({ error: `${label} not found` });
    broadcast(`${label.toLowerCase().replace(/\s/g, '_')}_updated`, routeName, e); //NO I18N
    res.json(e);
  });

  app.delete(`/api/${routeName}/:id`, (req, res) => {
    const e = deleteEntity(col, req.params.id);
    if (!e) return res.status(404).json({ error: `${label} not found` });
    broadcast(`${label.toLowerCase().replace(/\s/g, '_')}_deleted`, routeName, { id: req.params.id }); //NO I18N
    res.json({ success: true, id: req.params.id });
  });
}

registerCRUD('cases', 'cases', 'Case'); //NO I18N
registerCRUD('clients', 'clients', 'Client'); //NO I18N
registerCRUD('attorneys', 'attorneys', 'Attorney'); //NO I18N
registerCRUD('court-dates', 'courtDates', 'Court Date'); //NO I18N
registerCRUD('billing', 'billing', 'Billing'); //NO I18N

/* ═══════════════════════════════════════════════════════════════════════════
   SPECIALIZED ENDPOINTS
   ═══════════════════════════════════════════════════════════════════════════ */

// Dashboard stats
app.get('/api/stats', (req, res) => { //NO I18N
  const activeCases = db.cases.filter(c => c.status === 'Active').length; //NO I18N
  const pendingCases = db.cases.filter(c => c.status === 'Pending').length; //NO I18N
  const closedCases = db.cases.filter(c => c.status === 'Closed').length; //NO I18N
  const onHoldCases = db.cases.filter(c => c.status === 'On Hold').length; //NO I18N
  const totalCases = db.cases.length;
  const totalClients = db.clients.length;
  const activeClients = db.clients.filter(c => c.status === 'Active').length; //NO I18N
  const totalAttorneys = db.attorneys.filter(a => a.status === 'Active').length; //NO I18N

  const upcoming = db.courtDates.filter(d => d.status === 'Scheduled' && new Date(d.dateTime) > new Date()); //NO I18N
  const upcomingCourtDates = upcoming.length;
  const nextCourtDate = upcoming.sort((a, b) => a.dateTime.localeCompare(b.dateTime))[0] || null;

  const allB = db.billing;
  const totalBilled = allB.reduce((s, b) => s + (b.hours * b.rate), 0);
  const paidAmount = allB.filter(b => b.status === 'Paid').reduce((s, b) => s + (b.hours * b.rate), 0); //NO I18N
  const pendingAmount = allB.filter(b => b.status === 'Pending' || b.status === 'Invoiced').reduce((s, b) => s + (b.hours * b.rate), 0); //NO I18N
  const overdueAmount = allB.filter(b => b.status === 'Overdue').reduce((s, b) => s + (b.hours * b.rate), 0); //NO I18N
  const draftAmount = allB.filter(b => b.status === 'Draft').reduce((s, b) => s + (b.hours * b.rate), 0); //NO I18N
  const unbilledHours = allB.filter(b => b.status === 'Draft' || b.status === 'Pending').reduce((s, b) => s + b.hours, 0); //NO I18N
  const totalHours = allB.reduce((s, b) => s + b.hours, 0);

  // Recent activity
  const recentActivity = [];
  for (const [col, items] of Object.entries(db)) {
    items.forEach(item => {
      let title = item.id;
      if (item.title) title = item.title;
      else if (item.firstName) title = `${item.firstName} ${item.lastName}`;
      else if (item.content) title = item.content.substring(0, 60);
      else if (item.type) title = item.type;
      recentActivity.push({ id: item.id, entity: col, title, timestamp: item.createdAt });
    });
  }
  recentActivity.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

  // Billing by practice area
  const billingByArea = {};
  db.cases.forEach(c => {
    const entries = db.billing.filter(b => b.caseId === c.id);
    const amt = entries.reduce((s, e) => s + (e.hours * e.rate), 0);
    if (!billingByArea[c.practiceArea]) billingByArea[c.practiceArea] = 0;
    billingByArea[c.practiceArea] += amt;
  });

  // Cases by practice area
  const casesByArea = {};
  db.cases.forEach(c => { casesByArea[c.practiceArea] = (casesByArea[c.practiceArea] || 0) + 1; });

  // Attorney utilization
  const attorneyStats = db.attorneys.filter(a => a.status === 'Active').map(a => { //NO I18N
    const caseCount = db.cases.filter(c => c.leadAttorneyId === a.id && c.status === 'Active').length; //NO I18N
    return { id: a.id, name: `${a.firstName} ${a.lastName}`, caseCount };
  });

  res.json({
    cases: { total: totalCases, active: activeCases, pending: pendingCases, closed: closedCases, onHold: onHoldCases },
    clients: { total: totalClients, active: activeClients },
    attorneys: { total: totalAttorneys },
    courtDates: { upcoming: upcomingCourtDates, next: nextCourtDate },
    billing: {
      totalBilled: Math.round(totalBilled), paid: Math.round(paidAmount), pending: Math.round(pendingAmount),
      overdue: Math.round(overdueAmount), draft: Math.round(draftAmount),
      unbilledHours: Math.round(unbilledHours * 10) / 10, totalHours: Math.round(totalHours * 10) / 10
    },
    recentActivity: recentActivity.slice(0, 15),
    billingByArea, casesByArea, attorneyStats
  });
});

// Global search
app.get('/api/search', (req, res) => { //NO I18N
  const q = (req.query.q || '').toLowerCase();
  if (!q || q.length < 2) return res.json({ results: [] });

  const results = [];
  const searchFields = {
    cases: ['id', 'title', 'caseNumber', 'description', 'practiceArea', 'judge', 'courtName'], //NO I18N
    clients: ['id', 'firstName', 'lastName', 'email', 'company', 'phone'], //NO I18N
    attorneys: ['id', 'firstName', 'lastName', 'email', 'specialty', 'barNumber'], //NO I18N
    courtDates: ['id', 'type', 'location', 'judge', 'notes'], //NO I18N
    billing: ['id'] //NO I18N
  };

  for (const [col, fields] of Object.entries(searchFields)) {
    db[col].forEach(item => {
      const matched = fields.some(f => item[f] && String(item[f]).toLowerCase().includes(q));
      if (matched) {
        let display = item.id;
        if (item.title) display = item.title;
        else if (item.firstName) display = `${item.firstName} ${item.lastName}`;
        else if (item.content) display = item.content.substring(0, 80);
        results.push({ id: item.id, entity: col, display, status: item.status });
      }
    });
  }
  res.json({ results: results.slice(0, 50) });
});

// Case timeline
app.get('/api/cases/:id/timeline', (req, res) => { //NO I18N
  const cid = req.params.id;
  const events = [];
  db.courtDates.filter(d => d.caseId === cid).forEach(d => events.push({ type: 'court_date', id: d.id, date: d.dateTime, title: d.type, detail: d.location, status: d.status })); //NO I18N
  events.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  res.json({ data: events });
});

// Case billing summary
app.get('/api/cases/:id/billing-summary', (req, res) => { //NO I18N
  const entries = db.billing.filter(b => b.caseId === req.params.id);
  const totalHours = entries.reduce((s, e) => s + e.hours, 0);
  const totalAmount = entries.reduce((s, e) => s + (e.hours * e.rate), 0);
  const paid = entries.filter(e => e.status === 'Paid').reduce((s, e) => s + (e.hours * e.rate), 0); //NO I18N
  const pending = entries.filter(e => e.status === 'Pending' || e.status === 'Invoiced').reduce((s, e) => s + (e.hours * e.rate), 0); //NO I18N
  const overdue = entries.filter(e => e.status === 'Overdue').reduce((s, e) => s + (e.hours * e.rate), 0); //NO I18N
  res.json({ totalHours: Math.round(totalHours * 10) / 10, totalAmount: Math.round(totalAmount), paid: Math.round(paid), pending: Math.round(pending), overdue: Math.round(overdue), entryCount: entries.length });
});

// Login endpoint
app.post('/api/login', (req, res) => { //NO I18N
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
  const attorney = db.attorneys.find(a => a.email.toLowerCase() === email.toLowerCase());
  if (!attorney) return res.status(401).json({ error: 'No account found with that email.' });
  // Demo: accept "password" as the password for any attorney
  if (password !== 'password') return res.status(401).json({ error: 'Invalid password.' }); //NO I18N
  res.json({ user: { id: attorney.id, firstName: attorney.firstName, lastName: attorney.lastName, email: attorney.email, specialty: attorney.specialty, role: 'Attorney' } });
});

// SPA fallback
app.get('*', (req, res) => { res.sendFile(path.join(__dirname, 'public', 'index.html')); }); //NO I18N

/* ═══════════════════════════════════════════════════════════════════════════
   SEED DATA
   ═══════════════════════════════════════════════════════════════════════════ */

function seed() {
  // ——— Attorneys (8) ————————————————————————————————————————————————————————
  [
    { firstName: 'Rebecca', lastName: 'Thorne', email: 'r.thorne@caseled.com', phone: '(312) 555-0101', barNumber: 'IL-2015-44210', specialty: 'Corporate Litigation', hourlyRate: 475, status: 'Active', hireDate: '2015-09-14' }, //NO I18N
    { firstName: 'Marcus', lastName: 'Chen', email: 'm.chen@caseled.com', phone: '(312) 555-0102', barNumber: 'IL-2017-33182', specialty: 'Intellectual Property', hourlyRate: 450, status: 'Active', hireDate: '2017-03-01' }, //NO I18N
    { firstName: 'Diana', lastName: 'Okafor', email: 'd.okafor@caseled.com', phone: '(312) 555-0103', barNumber: 'IL-2018-55678', specialty: 'Family Law', hourlyRate: 395, status: 'Active', hireDate: '2018-06-20' }, //NO I18N
    { firstName: 'James', lastName: 'Patterson', email: 'j.patterson@caseled.com', phone: '(312) 555-0104', barNumber: 'IL-2012-22019', specialty: 'Criminal Defense', hourlyRate: 425, status: 'Active', hireDate: '2012-01-10' }, //NO I18N
    { firstName: 'Sofia', lastName: 'Reyes', email: 's.reyes@caseled.com', phone: '(312) 555-0105', barNumber: 'IL-2019-67834', specialty: 'Immigration', hourlyRate: 375, status: 'Active', hireDate: '2019-08-15' }, //NO I18N
    { firstName: 'William', lastName: 'Grant', email: 'w.grant@caseled.com', phone: '(312) 555-0106', barNumber: 'IL-2010-11456', specialty: 'Real Estate', hourlyRate: 400, status: 'Active', hireDate: '2010-05-03' }, //NO I18N
    { firstName: 'Aisha', lastName: 'Patel', email: 'a.patel@caseled.com', phone: '(312) 555-0107', barNumber: 'IL-2020-78901', specialty: 'Employment Law', hourlyRate: 385, status: 'On Leave', hireDate: '2020-02-17' }, //NO I18N
    { firstName: 'Thomas', lastName: 'Eriksson', email: 't.eriksson@caseled.com', phone: '(312) 555-0108', barNumber: 'IL-2016-43290', specialty: 'Tax Law', hourlyRate: 460, status: 'Active', hireDate: '2016-11-01' } //NO I18N
  ].forEach(a => createEntity('attorneys', a)); //NO I18N
  const att = db.attorneys.map(a => a.id);

  // ——— Clients (20) ————————————————————————————————————————————————————————
  [
    { firstName: 'Jonathan', lastName: 'Whitmore', email: 'j.whitmore@acmecorp.com', phone: '(312) 555-1001', company: 'Acme Corporation', address: '100 Industrial Pkwy', city: 'Chicago', state: 'IL', zip: '60601', clientType: 'Corporate', status: 'Active', dateOfBirth: '', notes: 'Long-standing client since 2018.' }, //NO I18N
    { firstName: 'Sarah', lastName: 'Nguyen', email: 'sarah.nguyen@gmail.com', phone: '(847) 555-1002', company: '', address: '2244 Maple Ave', city: 'Evanston', state: 'IL', zip: '60201', clientType: 'Individual', status: 'Active', dateOfBirth: '1985-03-22', notes: '' }, //NO I18N
    { firstName: 'David', lastName: 'Rosenberg', email: 'd.rosenberg@techstart.io', phone: '(415) 555-1003', company: 'TechStart Inc', address: '88 Innovation Dr', city: 'San Francisco', state: 'CA', zip: '94107', clientType: 'Corporate', status: 'Active', dateOfBirth: '', notes: 'Series B startup, IP-heavy portfolio.' }, //NO I18N
    { firstName: 'Maria', lastName: 'Gonzalez', email: 'maria.g@outlook.com', phone: '(312) 555-1004', company: '', address: '1510 W Fullerton Ave', city: 'Chicago', state: 'IL', zip: '60614', clientType: 'Individual', status: 'Active', dateOfBirth: '1990-07-14', notes: 'Immigration case — H-1B processing.' }, //NO I18N
    { firstName: 'Robert', lastName: 'Langford', email: 'r.langford@langford-dev.com', phone: '(312) 555-1005', company: 'Langford Development LLC', address: '300 N LaSalle St', city: 'Chicago', state: 'IL', zip: '60654', clientType: 'Corporate', status: 'Active', dateOfBirth: '', notes: 'Real estate development firm.' }, //NO I18N
    { firstName: 'Emily', lastName: 'Carter', email: 'emily.carter@yahoo.com', phone: '(708) 555-1006', company: '', address: '445 Oak Park Blvd', city: 'Oak Park', state: 'IL', zip: '60302', clientType: 'Individual', status: 'Active', dateOfBirth: '1978-11-30', notes: 'Divorce proceedings, two minor children.' }, //NO I18N
    { firstName: 'Michael', lastName: 'Torres', email: 'm.torres@torresgroup.com', phone: '(312) 555-1007', company: 'Torres Group', address: '200 W Adams St', city: 'Chicago', state: 'IL', zip: '60606', clientType: 'Corporate', status: 'Active', dateOfBirth: '', notes: 'Employment dispute — class action defense.' }, //NO I18N
    { firstName: 'Linda', lastName: 'Osei', email: 'linda.osei@gov.il.us', phone: '(217) 555-1008', company: 'State of Illinois — DHS', address: '100 S Grand Ave', city: 'Springfield', state: 'IL', zip: '62762', clientType: 'Government', status: 'Active', dateOfBirth: '', notes: 'Government contract compliance review.' }, //NO I18N
    { firstName: 'Andrew', lastName: 'Kim', email: 'andrew.kim@kimventures.com', phone: '(312) 555-1009', company: 'Kim Ventures', address: '55 E Monroe St', city: 'Chicago', state: 'IL', zip: '60603', clientType: 'Corporate', status: 'Prospective', dateOfBirth: '', notes: 'Referred by J. Whitmore. Interested in tax advisory.' }, //NO I18N
    { firstName: 'Rachel', lastName: 'Brooks', email: 'rachel.b@protonmail.com', phone: '(773) 555-1010', company: '', address: '3321 N Clark St', city: 'Chicago', state: 'IL', zip: '60657', clientType: 'Individual', status: 'Active', dateOfBirth: '1992-01-08', notes: 'Criminal defense matter — DUI charges.' }, //NO I18N
    { firstName: 'Daniel', lastName: 'Fitzgerald', email: 'd.fitz@fitzlaw.com', phone: '(312) 555-1011', company: 'Fitzgerald & Associates', address: '77 W Wacker Dr', city: 'Chicago', state: 'IL', zip: '60601', clientType: 'Corporate', status: 'Inactive', dateOfBirth: '', notes: 'Former client, all matters resolved.' }, //NO I18N
    { firstName: 'Priya', lastName: 'Sharma', email: 'priya.sharma@infosync.in', phone: '(312) 555-1012', company: 'InfoSync Technologies', address: '500 W Madison St', city: 'Chicago', state: 'IL', zip: '60661', clientType: 'Corporate', status: 'Active', dateOfBirth: '', notes: 'H-1B visa sponsorship and IP registration.' }, //NO I18N
    { firstName: 'George', lastName: 'Hartwell', email: 'george.h@hartwell.org', phone: '(312) 555-1013', company: 'Hartwell Foundation', address: '180 N Michigan Ave', city: 'Chicago', state: 'IL', zip: '60601', clientType: 'Non-Profit', status: 'Active', dateOfBirth: '', notes: 'Non-profit formation and tax exemption.' }, //NO I18N
    { firstName: 'Jessica', lastName: 'Morgan', email: 'jess.morgan@live.com', phone: '(630) 555-1014', company: '', address: '892 Butterfield Rd', city: 'Naperville', state: 'IL', zip: '60563', clientType: 'Individual', status: 'Active', dateOfBirth: '1988-05-19', notes: 'Estate planning and will preparation.' }, //NO I18N
    { firstName: 'Anthony', lastName: 'Russo', email: 'a.russo@russofoods.com', phone: '(312) 555-1015', company: 'Russo Foods Inc', address: '2200 S Halsted St', city: 'Chicago', state: 'IL', zip: '60608', clientType: 'Corporate', status: 'Active', dateOfBirth: '', notes: 'Franchise agreement disputes.' }, //NO I18N
    { firstName: 'Fatima', lastName: 'Al-Rashid', email: 'fatima.ar@gmail.com', phone: '(847) 555-1016', company: '', address: '1050 Skokie Blvd', city: 'Wilmette', state: 'IL', zip: '60091', clientType: 'Individual', status: 'Active', dateOfBirth: '1995-09-02', notes: 'Citizenship application assistance.' }, //NO I18N
    { firstName: 'Charles', lastName: 'Worthington III', email: 'cworthington@worthcap.com', phone: '(312) 555-1017', company: 'Worthington Capital', address: '190 S LaSalle St', city: 'Chicago', state: 'IL', zip: '60603', clientType: 'Corporate', status: 'Active', dateOfBirth: '', notes: 'Tax planning for high-net-worth portfolio.' }, //NO I18N
    { firstName: 'Nina', lastName: 'Volkov', email: 'nina.v@volkovdesign.com', phone: '(312) 555-1018', company: 'Volkov Design Studio', address: '1120 W Fulton Market', city: 'Chicago', state: 'IL', zip: '60607', clientType: 'Corporate', status: 'Prospective', dateOfBirth: '', notes: 'Interested in trademark registration.' }, //NO I18N
    { firstName: 'Brian', lastName: 'Nakamura', email: 'brian.n@nakamuralaw.com', phone: '(312) 555-1019', company: '', address: '40 E Huron St', city: 'Chicago', state: 'IL', zip: '60611', clientType: 'Individual', status: 'Active', dateOfBirth: '1975-12-05', notes: 'Personal injury claim — auto accident.' }, //NO I18N
    { firstName: 'Olivia', lastName: 'Henderson', email: 'olivia.h@greenleaf.org', phone: '(312) 555-1020', company: 'GreenLeaf Environmental', address: '225 N Columbus Dr', city: 'Chicago', state: 'IL', zip: '60601', clientType: 'Non-Profit', status: 'Active', dateOfBirth: '', notes: 'Environmental compliance consulting.' } //NO I18N
  ].forEach(c => createEntity('clients', c)); //NO I18N
  const cli = db.clients.map(c => c.id);

  // ——— Cases (18) ——————————————————————————————————————————————————————————
  [
    { title: 'Acme Corp v. GlobalTech — Patent Infringement', caseNumber: '2026-CV-04412', clientId: cli[0], leadAttorneyId: att[0], practiceArea: 'Corporate Litigation', caseType: 'Civil', status: 'Active', priority: 'Critical', courtName: 'N.D. Illinois', judge: 'Hon. Patricia Maxwell', opposingCounsel: 'Baker & Sterling LLP', filingDate: '2026-01-15', statuteOfLimitations: '2028-01-15', description: 'Patent infringement claim re: proprietary manufacturing process. Three patents at issue.', fees: 125000 }, //NO I18N
    { title: 'Nguyen Custody Modification', caseNumber: '2026-DR-00892', clientId: cli[1], leadAttorneyId: att[2], practiceArea: 'Family Law', caseType: 'Family', status: 'Active', priority: 'High', courtName: 'Cook County Circuit Court', judge: 'Hon. Robert Davis', opposingCounsel: 'Martin & Associates', filingDate: '2026-02-20', statuteOfLimitations: '', description: 'Petition to modify custody from joint to primary. Client alleges relocation-related concerns.', fees: 18000 }, //NO I18N
    { title: 'TechStart IP Portfolio Registration', caseNumber: 'TM-2026-00341', clientId: cli[2], leadAttorneyId: att[1], practiceArea: 'Intellectual Property', caseType: 'Transactional', status: 'Active', priority: 'Medium', courtName: 'USPTO', judge: '', opposingCounsel: '', filingDate: '2026-03-10', statuteOfLimitations: '', description: 'Filing 5 trademark applications and 2 provisional patents for SaaS product suite.', fees: 35000 }, //NO I18N
    { title: 'Gonzalez H-1B Visa Application', caseNumber: 'IMM-2026-0178', clientId: cli[3], leadAttorneyId: att[4], practiceArea: 'Immigration', caseType: 'Administrative', status: 'Pending', priority: 'High', courtName: 'USCIS', judge: '', opposingCounsel: '', filingDate: '2026-04-05', statuteOfLimitations: '2026-10-01', description: 'H-1B petition for software engineer position. Premium processing requested.', fees: 8500 }, //NO I18N
    { title: 'Langford Development — Zoning Appeal', caseNumber: '2026-ZA-0056', clientId: cli[4], leadAttorneyId: att[5], practiceArea: 'Real Estate', caseType: 'Administrative', status: 'Active', priority: 'Medium', courtName: 'Chicago Zoning Board', judge: 'Commissioner Walters', opposingCounsel: 'City of Chicago — Law Dept', filingDate: '2026-03-28', statuteOfLimitations: '2026-09-28', description: 'Appeal of denied zoning variance for mixed-use development at 1800 N Milwaukee.', fees: 22000 }, //NO I18N
    { title: 'Carter v. Carter — Dissolution of Marriage', caseNumber: '2026-DR-01244', clientId: cli[5], leadAttorneyId: att[2], practiceArea: 'Family Law', caseType: 'Family', status: 'Active', priority: 'High', courtName: 'Cook County Circuit Court', judge: 'Hon. Marilyn Foster', opposingCounsel: 'Greenberg Family Law', filingDate: '2026-01-30', statuteOfLimitations: '', description: 'Contested divorce with children. Issues: custody, spousal support, property division.', fees: 25000 }, //NO I18N
    { title: 'Torres Group — Class Action Defense', caseNumber: '2026-CV-05580', clientId: cli[6], leadAttorneyId: att[6], practiceArea: 'Employment Law', caseType: 'Civil', status: 'Active', priority: 'Critical', courtName: 'N.D. Illinois', judge: 'Hon. Samuel Wright', opposingCounsel: 'Workers United Legal Fund', filingDate: '2026-02-10', statuteOfLimitations: '2029-02-10', description: 'Class action alleging wage theft across 3 restaurant locations. 142 plaintiffs.', fees: 180000 }, //NO I18N
    { title: 'State of Illinois — DHS Compliance Review', caseNumber: 'GOV-2026-0890', clientId: cli[7], leadAttorneyId: att[0], practiceArea: 'Corporate Litigation', caseType: 'Administrative', status: 'Pending', priority: 'Medium', courtName: 'N/A — Administrative', judge: '', opposingCounsel: '', filingDate: '2026-04-15', statuteOfLimitations: '', description: 'Regulatory compliance audit for government contract renewal. HIPAA and data governance review.', fees: 45000 }, //NO I18N
    { title: 'Brooks — DUI Defense', caseNumber: '2026-CR-03321', clientId: cli[9], leadAttorneyId: att[3], practiceArea: 'Criminal Defense', caseType: 'Criminal', status: 'Active', priority: 'High', courtName: 'Cook County Criminal Court', judge: 'Hon. Angela Morris', opposingCounsel: "Cook County State's Attorney", filingDate: '2026-04-28', statuteOfLimitations: '', description: 'First-offense DUI. BAC 0.11. Client seeks supervision disposition.', fees: 7500 }, //NO I18N
    { title: 'InfoSync — Patent Filing (AI Module)', caseNumber: 'PAT-2026-0044', clientId: cli[11], leadAttorneyId: att[1], practiceArea: 'Intellectual Property', caseType: 'Transactional', status: 'Active', priority: 'Medium', courtName: 'USPTO', judge: '', opposingCounsel: '', filingDate: '2026-04-01', statuteOfLimitations: '', description: 'Utility patent application for machine-learning-based data synchronization module.', fees: 15000 }, //NO I18N
    { title: 'Hartwell Foundation — 501(c)(3) Application', caseNumber: 'TAX-2026-0112', clientId: cli[12], leadAttorneyId: att[7], practiceArea: 'Tax Law', caseType: 'Transactional', status: 'Closed', priority: 'Low', courtName: 'IRS', judge: '', opposingCounsel: '', filingDate: '2025-11-05', statuteOfLimitations: '', description: 'Successful application for tax-exempt status. Determination letter received March 2026.', fees: 12000 }, //NO I18N
    { title: 'Morgan Estate Planning', caseNumber: 'EST-2026-0067', clientId: cli[13], leadAttorneyId: att[5], practiceArea: 'Real Estate', caseType: 'Transactional', status: 'Active', priority: 'Low', courtName: 'N/A', judge: '', opposingCounsel: '', filingDate: '2026-04-20', statuteOfLimitations: '', description: 'Will preparation, revocable trust creation, healthcare power of attorney.', fees: 5500 }, //NO I18N
    { title: 'Russo Foods — Franchise Dispute', caseNumber: '2026-CV-06120', clientId: cli[14], leadAttorneyId: att[0], practiceArea: 'Corporate Litigation', caseType: 'Civil', status: 'Active', priority: 'High', courtName: 'N.D. Illinois', judge: 'Hon. David Kim', opposingCounsel: 'National Franchise Counsel LLC', filingDate: '2026-03-05', statuteOfLimitations: '2028-03-05', description: 'Breach of franchise agreement — territorial encroachment by franchisor.', fees: 55000 }, //NO I18N
    { title: 'Al-Rashid Naturalization', caseNumber: 'IMM-2026-0234', clientId: cli[15], leadAttorneyId: att[4], practiceArea: 'Immigration', caseType: 'Administrative', status: 'Pending', priority: 'Medium', courtName: 'USCIS Chicago Field Office', judge: '', opposingCounsel: '', filingDate: '2026-04-10', statuteOfLimitations: '', description: 'N-400 naturalization application. Applicant meets 5-year residency requirement.', fees: 4500 }, //NO I18N
    { title: 'Worthington Capital — Tax Restructuring', caseNumber: 'TAX-2026-0189', clientId: cli[16], leadAttorneyId: att[7], practiceArea: 'Tax Law', caseType: 'Transactional', status: 'Active', priority: 'High', courtName: 'N/A', judge: '', opposingCounsel: '', filingDate: '2026-03-15', statuteOfLimitations: '', description: 'Corporate restructuring for tax efficiency. Involves 3 holding entities and offshore considerations.', fees: 85000 }, //NO I18N
    { title: 'Sharma — H-1B Transfer', caseNumber: 'IMM-2026-0301', clientId: cli[11], leadAttorneyId: att[4], practiceArea: 'Immigration', caseType: 'Administrative', status: 'Active', priority: 'Medium', courtName: 'USCIS', judge: '', opposingCounsel: '', filingDate: '2026-05-01', statuteOfLimitations: '', description: 'H-1B transfer from previous employer to InfoSync Technologies.', fees: 6000 }, //NO I18N
    { title: 'GreenLeaf — Environmental Compliance', caseNumber: '2026-ADM-0445', clientId: cli[19], leadAttorneyId: att[0], practiceArea: 'Corporate Litigation', caseType: 'Administrative', status: 'On Hold', priority: 'Low', courtName: 'EPA Region 5', judge: '', opposingCounsel: 'EPA Enforcement Division', filingDate: '2026-02-28', statuteOfLimitations: '2027-02-28', description: 'Response to EPA notice of violation. Potential remediation plan negotiation.', fees: 32000 }, //NO I18N
    { title: 'Nakamura — Personal Injury Claim', caseNumber: '2026-PI-00789', clientId: cli[18], leadAttorneyId: att[3], practiceArea: 'Criminal Defense', caseType: 'Civil', status: 'Pending', priority: 'Medium', courtName: 'Cook County Circuit Court', judge: 'Hon. Karen Liu', opposingCounsel: 'AllState Insurance — In-House', filingDate: '2026-05-05', statuteOfLimitations: '2028-05-05', description: 'Auto accident on I-94. Client sustained neck and back injuries. Liability disputed.', fees: 0 } //NO I18N
  ].forEach(c => createEntity('cases', c)); //NO I18N
  const cs = db.cases.map(c => c.id);

  // ——— Court Dates (22) ————————————————————————————————————————————————————
  [
    { caseId: cs[0], dateTime: '2026-05-09T09:00:00', type: 'Motion Hearing', location: 'Courtroom 12A, Dirksen Federal Building, Chicago', judge: 'Hon. Patricia Maxwell', status: 'Scheduled', notes: 'Motion to compel document production from defendant.', reminderSent: true }, //NO I18N
    { caseId: cs[0], dateTime: '2026-06-15T09:30:00', type: 'Deposition', location: 'Baker & Sterling LLP — Conference Room B', judge: '', status: 'Scheduled', notes: 'Deposition of Dr. Samuel Huang, expert witness.', reminderSent: false }, //NO I18N
    { caseId: cs[0], dateTime: '2026-08-22T10:00:00', type: 'Trial', location: 'Courtroom 12A, Dirksen Federal Building, Chicago', judge: 'Hon. Patricia Maxwell', status: 'Scheduled', notes: 'Jury trial — estimated 5 days. Panel selection Aug 22 AM.', reminderSent: false }, //NO I18N
    { caseId: cs[1], dateTime: '2026-05-10T14:00:00', type: 'Mediation', location: 'Cook County Courthouse, Room 304', judge: 'Mediator: Dr. Francis Lee', status: 'Scheduled', notes: 'Court-ordered mediation session. Both parties attending.', reminderSent: true }, //NO I18N
    { caseId: cs[1], dateTime: '2026-06-20T10:00:00', type: 'Status Conference', location: 'Cook County Courthouse, Room 512', judge: 'Hon. Robert Davis', status: 'Scheduled', notes: 'Post-mediation status. Discuss trial scheduling if unresolved.', reminderSent: false }, //NO I18N
    { caseId: cs[4], dateTime: '2026-05-12T13:30:00', type: 'Motion Hearing', location: 'Chicago City Hall, Hearing Room 2', judge: 'Commissioner Walters', status: 'Scheduled', notes: 'Zoning variance appeal hearing. Bring architectural renderings.', reminderSent: true }, //NO I18N
    { caseId: cs[5], dateTime: '2026-05-08T11:00:00', type: 'Status Conference', location: 'Cook County Courthouse, Room 1804', judge: 'Hon. Marilyn Foster', status: 'Scheduled', notes: 'Review temporary orders. Discussion of parenting plan.', reminderSent: true }, //NO I18N
    { caseId: cs[5], dateTime: '2026-07-14T09:00:00', type: 'Trial', location: 'Cook County Courthouse, Room 1804', judge: 'Hon. Marilyn Foster', status: 'Scheduled', notes: 'Contested hearing on custody and support.', reminderSent: false }, //NO I18N
    { caseId: cs[6], dateTime: '2026-05-11T10:00:00', type: 'Motion Hearing', location: 'Dirksen Federal Building, Courtroom 19B', judge: 'Hon. Samuel Wright', status: 'Scheduled', notes: 'Defendant motion to dismiss. Oral argument requested.', reminderSent: true }, //NO I18N
    { caseId: cs[6], dateTime: '2026-07-08T09:30:00', type: 'Settlement Conference', location: 'Dirksen Federal Building, Magistrate Suite', judge: 'Magistrate Chen', status: 'Scheduled', notes: 'Court-facilitated settlement conference. Prepare authority letter.', reminderSent: false }, //NO I18N
    { caseId: cs[8], dateTime: '2026-05-13T09:00:00', type: 'Arraignment', location: 'Leighton Criminal Court Building, Room 101', judge: 'Hon. Angela Morris', status: 'Scheduled', notes: 'Initial arraignment. Enter not-guilty plea. Request discovery.', reminderSent: true }, //NO I18N
    { caseId: cs[8], dateTime: '2026-06-24T10:00:00', type: 'Motion Hearing', location: 'Leighton Criminal Court Building, Room 101', judge: 'Hon. Angela Morris', status: 'Scheduled', notes: 'Motion to suppress breathalyzer results.', reminderSent: false }, //NO I18N
    { caseId: cs[12], dateTime: '2026-05-14T14:00:00', type: 'Status Conference', location: 'Dirksen Federal Building, Courtroom 8A', judge: 'Hon. David Kim', status: 'Scheduled', notes: 'Case management conference. Exchange initial disclosures.', reminderSent: true }, //NO I18N
    { caseId: cs[12], dateTime: '2026-09-10T09:00:00', type: 'Trial', location: 'Dirksen Federal Building, Courtroom 8A', judge: 'Hon. David Kim', status: 'Scheduled', notes: 'Bench trial on breach of franchise agreement.', reminderSent: false }, //NO I18N
    { caseId: cs[3], dateTime: '2026-05-20T10:00:00', type: 'Status Conference', location: 'USCIS Chicago Field Office', judge: '', status: 'Scheduled', notes: 'Interview for H-1B petition. Client to bring all original documents.', reminderSent: false }, //NO I18N
    { caseId: cs[13], dateTime: '2026-06-05T11:00:00', type: 'Status Conference', location: 'USCIS Chicago Field Office', judge: '', status: 'Scheduled', notes: 'Naturalization interview. Civics and English test.', reminderSent: false }, //NO I18N
    { caseId: cs[14], dateTime: '2026-05-22T15:00:00', type: 'Motion Hearing', location: 'Offices of Thomas Eriksson — Conference Room', judge: '', status: 'Scheduled', notes: 'Internal strategy meeting re: restructuring timeline.', reminderSent: false }, //NO I18N
    { caseId: cs[17], dateTime: '2026-06-12T10:30:00', type: 'Mediation', location: 'ADR Center, 150 N Michigan Ave', judge: 'Mediator: Jennifer Walsh', status: 'Scheduled', notes: 'First mediation session. Insurance adjuster will attend.', reminderSent: false }, //NO I18N
    { caseId: cs[10], dateTime: '2026-03-15T10:00:00', type: 'Status Conference', location: 'IRS Appeals Office, 230 S Dearborn', judge: '', status: 'Completed', notes: 'Determination letter approved. Case closed.', reminderSent: true }, //NO I18N
    { caseId: cs[0], dateTime: '2026-04-10T10:00:00', type: 'Status Conference', location: 'Dirksen Federal Building, Courtroom 12A', judge: 'Hon. Patricia Maxwell', status: 'Completed', notes: 'Scheduling order entered. Discovery deadline June 30.', reminderSent: true }, //NO I18N
    { caseId: cs[6], dateTime: '2026-03-20T14:00:00', type: 'Status Conference', location: 'Dirksen Federal Building, Courtroom 19B', judge: 'Hon. Samuel Wright', status: 'Completed', notes: 'Class certification briefing schedule set.', reminderSent: true }, //NO I18N
    { caseId: cs[16], dateTime: '2026-04-25T09:00:00', type: 'Status Conference', location: 'EPA Region 5 — 77 W Jackson Blvd', judge: '', status: 'Completed', notes: 'Initial conference with EPA. 90-day hold agreed.', reminderSent: true } //NO I18N
  ].forEach(cd => createEntity('courtDates', cd)); //NO I18N

  // ——— Billing Entries (25) ————————————————————————————————————————————————
  [
    { caseId: cs[0], hours: 3.5, rate: 475, status: 'Pending' }, //NO I18N
    { caseId: cs[0], hours: 2.0, rate: 475, status: 'Pending' }, //NO I18N
    { caseId: cs[0], hours: 5.0, rate: 475, status: 'Invoiced' }, //NO I18N
    { caseId: cs[0], hours: 1.5, rate: 475, status: 'Paid' }, //NO I18N
    { caseId: cs[1], hours: 2.5, rate: 395, status: 'Pending' }, //NO I18N
    { caseId: cs[1], hours: 1.0, rate: 395, status: 'Draft' }, //NO I18N
    { caseId: cs[2], hours: 4.0, rate: 450, status: 'Pending' }, //NO I18N
    { caseId: cs[2], hours: 2.5, rate: 450, status: 'Draft' }, //NO I18N
    { caseId: cs[3], hours: 3.0, rate: 375, status: 'Pending' }, //NO I18N
    { caseId: cs[4], hours: 2.0, rate: 400, status: 'Pending' }, //NO I18N
    { caseId: cs[5], hours: 1.5, rate: 395, status: 'Draft' }, //NO I18N
    { caseId: cs[5], hours: 3.0, rate: 395, status: 'Invoiced' }, //NO I18N
    { caseId: cs[6], hours: 6.0, rate: 385, status: 'Pending' }, //NO I18N
    { caseId: cs[6], hours: 4.0, rate: 385, status: 'Invoiced' }, //NO I18N
    { caseId: cs[7], hours: 3.0, rate: 475, status: 'Draft' }, //NO I18N
    { caseId: cs[8], hours: 2.0, rate: 425, status: 'Draft' }, //NO I18N
    { caseId: cs[8], hours: 1.5, rate: 425, status: 'Draft' }, //NO I18N
    { caseId: cs[9], hours: 5.0, rate: 450, status: 'Pending' }, //NO I18N
    { caseId: cs[11], hours: 2.0, rate: 400, status: 'Draft' }, //NO I18N
    { caseId: cs[12], hours: 3.5, rate: 475, status: 'Pending' }, //NO I18N
    { caseId: cs[13], hours: 1.5, rate: 375, status: 'Draft' }, //NO I18N
    { caseId: cs[14], hours: 4.5, rate: 460, status: 'Pending' }, //NO I18N
    { caseId: cs[14], hours: 2.0, rate: 460, status: 'Draft' }, //NO I18N
    { caseId: cs[15], hours: 2.0, rate: 375, status: 'Pending' }, //NO I18N
    { caseId: cs[10], hours: 8.0, rate: 460, status: 'Paid' } //NO I18N
  ].forEach(b => createEntity('billing', b)); //NO I18N

  console.log(`  Seeded: ${db.attorneys.length} attorneys, ${db.clients.length} clients, ${db.cases.length} cases`);
  console.log(`          ${db.courtDates.length} court dates, ${db.billing.length} billing entries`);
}

/* ═══════════════════════════════════════════════════════════════════════════
   START SERVER
   ═══════════════════════════════════════════════════════════════════════════ */

const PORT = process.env.PORT || 3000;
seed();
server.listen(PORT, () => {
  console.log(`\n  ⚖️  Case Ledger CRM — localhost:${PORT}\n`);
});
