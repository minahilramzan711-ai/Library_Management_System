USE library_management_system;
-- Run one at a time (Ctrl+Enter) to show each result table
SELECT * FROM publisher;
SELECT * FROM category;
SELECT * FROM subject;
SELECT * FROM author;
SELECT * FROM book;
SELECT * FROM book_author;
SELECT * FROM book_copy;
SELECT * FROM membership_type;
SELECT * FROM member;
SELECT * FROM librarian;
SELECT * FROM issue;
SELECT * FROM fine;
SELECT * FROM payment;
-- Books with their authors and available copies
SELECT b.title, GROUP_CONCAT(DISTINCT a.author_name) authors, COUNT(DISTINCT c.copy_id) available
FROM book b LEFT JOIN book_author ba USING(book_id) LEFT JOIN author a USING(author_id)
LEFT JOIN book_copy c ON c.book_id=b.book_id AND c.status='Available' GROUP BY b.book_id, b.title;
-- Overdue books
SELECT m.name, b.title, i.due_date, DATEDIFF(CURDATE(),i.due_date) days_late FROM issue i
JOIN member m USING(member_id) JOIN book_copy c ON c.copy_id=i.book_copy_id JOIN book b USING(book_id)
WHERE i.return_date IS NULL AND i.due_date<CURDATE();
