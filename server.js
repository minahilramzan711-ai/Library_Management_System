require('dotenv').config();
const express = require('express'), session = require('express-session'), bcrypt = require('bcryptjs');
const db = require('mysql2/promise').createPool({ host: process.env.DB_HOST, user: process.env.DB_USER,
       password: process.env.DB_PASSWORD, database: process.env.DB_NAME, dateStrings: true, allowPublicKeyRetrieval: true });
const app = express();
app.use(express.json(), express.static('public'));
app.use(session({ secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false, cookie: { sameSite: 'lax' } }));

const wrap = fn => (req, res) => fn(req, res).catch(e => res.status(400).json({ error: e.message }));
const need = role => (req, res, next) => req.session.role === role ? next() : res.status(403).json({ error: 'Please log in as ' + role });
const must = (ok, msg) => { if (!ok) throw new Error(msg); };
async function tx(work) {
  const c = await db.getConnection();
  try { await c.beginTransaction(); const r = await work(c); await c.commit(); return r; }
  catch (e) { await c.rollback(); throw e; }
  finally { c.release(); }
}

app.get('/api/types', wrap(async (req, res) => res.json((await db.query('SELECT * FROM membership_type'))[0])));

app.post('/api/register', wrap(async (req, res) => {
  const { name, email, password, phone, address, membership_type_id } = req.body;
  must(name && email && password && membership_type_id, 'Name, email, password and membership type are required');
  const [old] = await db.query('SELECT 1 FROM member WHERE email=?', [email]);
  must(!old.length, 'This email is already registered');
  await db.query('INSERT INTO member(name,email,password_hash,phone,address,membership_type_id,join_date) VALUES(?,?,?,?,?,?,CURDATE())',
    [name, email, await bcrypt.hash(password, 10), phone || null, address || null, membership_type_id]);
  res.json({ message: 'Account created. You can log in now.' });
}));

app.post('/api/login', wrap(async (req, res) => {
  const [[m]] = await db.query('SELECT member_id,password_hash FROM member WHERE email=?', [req.body.email]);
  must(m && m.password_hash && await bcrypt.compare(String(req.body.password), m.password_hash), 'Wrong email or password');
  req.session.role = 'member'; req.session.memberId = m.member_id;
  res.json({ message: 'Logged in' });
}));

app.post('/api/admin-login', wrap(async (req, res) => {
  must(req.body.email === process.env.ADMIN_EMAIL && req.body.password === process.env.ADMIN_PASSWORD, 'Wrong email or password');
  req.session.role = 'admin';
  res.json({ message: 'Logged in' });
}));

app.get('/api/me', (req, res) => res.json({ role: req.session.role || null }));
app.post('/api/logout', (req, res) => req.session.destroy(() => res.json({})));

app.get('/api/books', wrap(async (req, res) => {
  const q = `%${req.query.q || ''}%`;
  const [rows] = await db.query(`SELECT b.title, GROUP_CONCAT(DISTINCT a.author_name) authors, c.category_name category,
    b.publication_year year, COUNT(DISTINCT bc.copy_id) available
    FROM book b JOIN category c USING(category_id) LEFT JOIN book_author ba USING(book_id) LEFT JOIN author a USING(author_id)
    LEFT JOIN book_copy bc ON bc.book_id=b.book_id AND bc.status='Available'
    WHERE b.title LIKE ? OR c.category_name LIKE ? OR EXISTS(SELECT 1 FROM book_author x JOIN author y USING(author_id)
      WHERE x.book_id=b.book_id AND y.author_name LIKE ?)
    GROUP BY b.book_id, b.title, c.category_name, b.publication_year`, [q, q, q]);
  res.json(rows);
}));

app.get('/api/my-records', need('member'), wrap(async (req, res) => {
  const [rows] = await db.query(`SELECT b.title, i.issue_date, i.due_date, i.return_date, f.amount fine, f.status fine_status
    FROM issue i JOIN book_copy c ON c.copy_id=i.book_copy_id JOIN book b USING(book_id)
    LEFT JOIN fine f USING(issue_id) WHERE i.member_id=?`, [req.session.memberId]);
  res.json(rows);
}));

// Only these tables and columns can be reached from the admin page
const forms = {
  publisher: ['publisher_name', 'address', 'phone', 'email'],
  category: ['category_name', 'description'],
  subject: ['subject_name', 'description'],
  author: ['author_name', 'email', 'phone'],
  book: ['title', 'publication_year', 'price', 'publisher_id', 'category_id', 'subject_id'],
  book_author: ['book_id', 'author_id'],
  book_copy: ['book_id', 'location', 'acquisition_date'],
  membership_type: ['type_name', 'duration_days', 'max_books'],
  librarian: ['name', 'phone', 'address']
};
const views = [...Object.keys(forms), 'member', 'issue', 'fine', 'payment'];

app.use('/api/admin', need('admin'));
app.get('/api/admin/forms', (req, res) => res.json({ forms, views }));
app.get('/api/admin/table/:t', wrap(async (req, res) => {
  must(views.includes(req.params.t), 'Unknown table');
  const [rows] = await db.query('SELECT * FROM ??', [req.params.t]);
  rows.forEach(r => delete r.password_hash);
  res.json(rows);
}));
app.post('/api/admin/table/:t', wrap(async (req, res) => {
  must(Object.hasOwn(forms, req.params.t), 'This table has no add form');
  const data = {};
  forms[req.params.t].forEach(k => { if (req.body[k]) data[k] = req.body[k]; });
  await db.query('INSERT INTO ?? SET ?', [req.params.t, data]);
  res.json({ message: 'Saved' });
}));
app.delete('/api/admin/table/:t/:id', wrap(async (req, res) => {
  const t = req.params.t;
  must(Object.hasOwn(forms, t) && t !== 'book_author', 'Rows here cannot be deleted');
  await db.query('DELETE FROM ?? WHERE ??=?', [t, t === 'book_copy' ? 'copy_id' : t + '_id', req.params.id]);
  res.json({ message: 'Deleted' });
}));

app.post('/api/admin/issue', wrap(async (req, res) => {
  const { member_id, book_copy_id, librarian_id, due_date } = req.body;
  await tx(async c => {
    const [[m]] = await c.query('SELECT t.max_books FROM member m JOIN membership_type t USING(membership_type_id) WHERE m.member_id=? FOR UPDATE', [member_id]);
    must(m, 'Member not found');
    const [[copy]] = await c.query('SELECT status FROM book_copy WHERE copy_id=? FOR UPDATE', [book_copy_id]);
    must(copy && copy.status === 'Available', 'This copy is not available');
    const [[n]] = await c.query('SELECT COUNT(*) total FROM issue WHERE member_id=? AND return_date IS NULL', [member_id]);
    must(n.total < m.max_books, 'Member has reached the borrowing limit');
    const [[d]] = await c.query('SELECT ? >= CURDATE() ok', [due_date]);
    must(d.ok, 'Due date must be today or later');
    await c.query('INSERT INTO issue(issue_date,due_date,member_id,book_copy_id,librarian_id) VALUES(CURDATE(),?,?,?,?)', [due_date, member_id, book_copy_id, librarian_id]);
    await c.query("UPDATE book_copy SET status='Issued' WHERE copy_id=?", [book_copy_id]);
  });
  res.json({ message: 'Book issued' });
}));

app.post('/api/admin/return', wrap(async (req, res) => {
  const message = await tx(async c => {
    const [[i]] = await c.query('SELECT issue_id, book_copy_id, DATEDIFF(CURDATE(),due_date) late FROM issue WHERE issue_id=? AND return_date IS NULL FOR UPDATE', [req.body.issue_id]);
    must(i, 'No active issue with this ID');
    await c.query('UPDATE issue SET return_date=CURDATE() WHERE issue_id=?', [i.issue_id]);
    await c.query("UPDATE book_copy SET status='Available' WHERE copy_id=?", [i.book_copy_id]);
    if (i.late <= 0) return 'Returned on time';
    const amount = i.late * Number(process.env.FINE_PER_DAY || 20);
    await c.query("INSERT INTO fine(issue_id,amount,reason,status) VALUES(?,?,?,'Unpaid')", [i.issue_id, amount, i.late + ' days late']);
    return 'Returned late. Fine: Rs. ' + amount;
  });
  res.json({ message });
}));

app.post('/api/admin/payment', wrap(async (req, res) => {
  const { fine_id, payment_method, reference_no } = req.body, amount = Number(req.body.amount);
  await tx(async c => {
    const [[f]] = await c.query('SELECT amount FROM fine WHERE fine_id=? FOR UPDATE', [fine_id]);
    must(f, 'Fine not found');
    const [[p]] = await c.query('SELECT COALESCE(SUM(amount),0) paid FROM payment WHERE fine_id=?', [fine_id]);
    const left = f.amount - p.paid;
    must(amount > 0 && amount <= left, 'Enter an amount between 1 and ' + left);
    await c.query('INSERT INTO payment(fine_id,amount,payment_method,payment_date,reference_no) VALUES(?,?,?,CURDATE(),?)', [fine_id, amount, payment_method, reference_no || null]);
    await c.query('UPDATE fine SET status=? WHERE fine_id=?', [amount === left ? 'Paid' : 'Partially Paid', fine_id]);
  });
  res.json({ message: 'Payment recorded' });
}));

require('./student')(app, db, wrap, need, tx, must);
app.listen(3000, () => console.log('Open http://localhost:3000'));
