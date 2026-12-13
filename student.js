// Student features: browse, issue, return, pay
module.exports = (app, db, wrap, need, tx, must) => {
  const lists = {
    category: 'SELECT category_name, description FROM category',
    author: 'SELECT author_name FROM author',
    subject: 'SELECT subject_name, description FROM subject',
    publisher: 'SELECT publisher_name, address FROM publisher'
  };
  app.get('/api/lists/:t', wrap(async (req, res) => {
    must(Object.hasOwn(lists, req.params.t), 'Unknown list');
    res.json((await db.query(lists[req.params.t]))[0]);
  }));

  app.get('/api/catalogue', wrap(async (req, res) => {
    const q = `%${req.query.q || ''}%`;
    const [rows] = await db.query(`SELECT * FROM (SELECT b.book_id, b.title, GROUP_CONCAT(DISTINCT a.author_name) author,
      c.category_name category, s.subject_name subject, p.publisher_name publisher, COUNT(DISTINCT bc.copy_id) available
      FROM book b JOIN category c USING(category_id) JOIN subject s USING(subject_id) JOIN publisher p USING(publisher_id)
      LEFT JOIN book_author ba USING(book_id) LEFT JOIN author a USING(author_id)
      LEFT JOIN book_copy bc ON bc.book_id=b.book_id AND bc.status='Available'
      GROUP BY b.book_id, b.title, c.category_name, s.subject_name, p.publisher_name) x
      WHERE CONCAT_WS(' ', title, author, category, subject, publisher) LIKE ?`, [q]);
    res.json(rows);
  }));

  app.post('/api/student/issue', need('member'), wrap(async (req, res) => {
    const id = req.session.memberId;
    await tx(async c => {
      const [[m]] = await c.query('SELECT t.max_books FROM member m JOIN membership_type t USING(membership_type_id) WHERE m.member_id=? FOR UPDATE', [id]);
      const [[n]] = await c.query('SELECT COUNT(*) total FROM issue WHERE member_id=? AND return_date IS NULL', [id]);
      must(n.total < m.max_books, 'You have reached your borrowing limit');
      const [[copy]] = await c.query("SELECT copy_id FROM book_copy WHERE book_id=? AND status='Available' LIMIT 1 FOR UPDATE", [req.body.book_id]);
      must(copy, 'This book is not available');
      const [[lib]] = await c.query('SELECT librarian_id FROM librarian LIMIT 1');
      must(lib, 'Add a librarian first');
      await c.query('INSERT INTO issue(issue_date,due_date,member_id,book_copy_id,librarian_id) VALUES(CURDATE(),CURDATE()+INTERVAL 14 DAY,?,?,?)', [id, copy.copy_id, lib.librarian_id]);
      await c.query("UPDATE book_copy SET status='Issued' WHERE copy_id=?", [copy.copy_id]);
    });
    res.json({ message: 'Book issued for 14 days' });
  }));

  app.post('/api/student/return', need('member'), wrap(async (req, res) => {
    const message = await tx(async c => {
      const [[i]] = await c.query('SELECT issue_id, book_copy_id, DATEDIFF(CURDATE(),due_date) late FROM issue WHERE issue_id=? AND member_id=? AND return_date IS NULL FOR UPDATE', [req.body.issue_id, req.session.memberId]);
      must(i, 'This book is already returned');
      await c.query('UPDATE issue SET return_date=CURDATE() WHERE issue_id=?', [i.issue_id]);
      await c.query("UPDATE book_copy SET status='Available' WHERE copy_id=?", [i.book_copy_id]);
      if (i.late <= 0) return 'Returned on time';
      const amount = i.late * Number(process.env.FINE_PER_DAY || 20);
      await c.query("INSERT INTO fine(issue_id,amount,reason,status) VALUES(?,?,?,'Unpaid')", [i.issue_id, amount, i.late + ' days late']);
      return 'Returned late. Fine: Rs. ' + amount;
    });
    res.json({ message });
  }));

  app.post('/api/student/pay', need('member'), wrap(async (req, res) => {
    await tx(async c => {
      const [[f]] = await c.query("SELECT f.fine_id, f.amount FROM fine f JOIN issue i USING(issue_id) WHERE f.fine_id=? AND i.member_id=? AND f.status<>'Paid' FOR UPDATE", [req.body.fine_id, req.session.memberId]);
      must(f, 'No unpaid fine found');
      const [[p]] = await c.query('SELECT COALESCE(SUM(amount),0) paid FROM payment WHERE fine_id=?', [f.fine_id]);
      await c.query("INSERT INTO payment(fine_id,amount,payment_method,payment_date) VALUES(?,?,'Cash',CURDATE())", [f.fine_id, f.amount - p.paid]);
      await c.query("UPDATE fine SET status='Paid' WHERE fine_id=?", [f.fine_id]);
    });
    res.json({ message: 'Payment recorded' });
  }));

  app.get('/api/student/records', need('member'), wrap(async (req, res) => {
    const id = req.session.memberId;
    const [issues] = await db.query(`SELECT i.issue_id, b.title, i.issue_date, i.due_date, i.return_date, f.fine_id, f.amount fine, f.status fine_status
      FROM issue i JOIN book_copy c ON c.copy_id=i.book_copy_id JOIN book b USING(book_id) LEFT JOIN fine f USING(issue_id)
      WHERE i.member_id=? ORDER BY i.issue_id DESC`, [id]);
    const [payments] = await db.query(`SELECT p.payment_id, p.fine_id, p.amount, p.payment_method, p.payment_date
      FROM payment p JOIN fine f USING(fine_id) JOIN issue i USING(issue_id) WHERE i.member_id=?`, [id]);
    res.json({ issues, payments });
  }));
};
