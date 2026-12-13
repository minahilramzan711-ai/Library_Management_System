CREATE DATABASE IF NOT EXISTS library_management_system;
USE library_management_system;
CREATE TABLE IF NOT EXISTS publisher(publisher_id INT AUTO_INCREMENT PRIMARY KEY, publisher_name VARCHAR(150) NOT NULL, address VARCHAR(255), phone VARCHAR(20), email VARCHAR(100));
CREATE TABLE IF NOT EXISTS category(category_id INT AUTO_INCREMENT PRIMARY KEY, category_name VARCHAR(100) NOT NULL, description TEXT);
CREATE TABLE IF NOT EXISTS subject(subject_id INT AUTO_INCREMENT PRIMARY KEY, subject_name VARCHAR(100) NOT NULL, description TEXT);
CREATE TABLE IF NOT EXISTS author(author_id INT AUTO_INCREMENT PRIMARY KEY, author_name VARCHAR(150) NOT NULL, email VARCHAR(100), phone VARCHAR(20));
CREATE TABLE IF NOT EXISTS book(book_id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(200) NOT NULL, publication_year YEAR, price DECIMAL(10,2),
 publisher_id INT NOT NULL, category_id INT NOT NULL, subject_id INT NOT NULL,
 FOREIGN KEY(publisher_id) REFERENCES publisher(publisher_id), FOREIGN KEY(category_id) REFERENCES category(category_id), FOREIGN KEY(subject_id) REFERENCES subject(subject_id));
CREATE TABLE IF NOT EXISTS book_author(book_id INT, author_id INT, PRIMARY KEY(book_id,author_id),
 FOREIGN KEY(book_id) REFERENCES book(book_id) ON DELETE CASCADE, FOREIGN KEY(author_id) REFERENCES author(author_id));
CREATE TABLE IF NOT EXISTS book_copy(copy_id INT AUTO_INCREMENT PRIMARY KEY, book_id INT NOT NULL, status VARCHAR(30) NOT NULL DEFAULT 'Available', location VARCHAR(100), acquisition_date DATE,
 FOREIGN KEY(book_id) REFERENCES book(book_id));
CREATE TABLE IF NOT EXISTS membership_type(membership_type_id INT AUTO_INCREMENT PRIMARY KEY, type_name VARCHAR(100) NOT NULL, duration_days INT NOT NULL, max_books INT NOT NULL);
CREATE TABLE IF NOT EXISTS member(member_id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(150) NOT NULL, address VARCHAR(255), phone VARCHAR(20), email VARCHAR(100) UNIQUE,
 membership_type_id INT NOT NULL, join_date DATE NOT NULL, password_hash VARCHAR(255),
 FOREIGN KEY(membership_type_id) REFERENCES membership_type(membership_type_id));
CREATE TABLE IF NOT EXISTS librarian(librarian_id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(150) NOT NULL, phone VARCHAR(20), address VARCHAR(255));
CREATE TABLE IF NOT EXISTS issue(issue_id INT AUTO_INCREMENT PRIMARY KEY, issue_date DATE NOT NULL, due_date DATE NOT NULL, return_date DATE,
 member_id INT NOT NULL, book_copy_id INT NOT NULL, librarian_id INT NOT NULL,
 FOREIGN KEY(member_id) REFERENCES member(member_id), FOREIGN KEY(book_copy_id) REFERENCES book_copy(copy_id), FOREIGN KEY(librarian_id) REFERENCES librarian(librarian_id));
CREATE TABLE IF NOT EXISTS fine(fine_id INT AUTO_INCREMENT PRIMARY KEY, issue_id INT NOT NULL, amount DECIMAL(10,2) NOT NULL, reason VARCHAR(255), status VARCHAR(30) NOT NULL DEFAULT 'Unpaid',
 FOREIGN KEY(issue_id) REFERENCES issue(issue_id));
CREATE TABLE IF NOT EXISTS payment(payment_id INT AUTO_INCREMENT PRIMARY KEY, fine_id INT NOT NULL, amount DECIMAL(10,2) NOT NULL, payment_method VARCHAR(50), payment_date DATE NOT NULL, reference_no VARCHAR(100),
 FOREIGN KEY(fine_id) REFERENCES fine(fine_id));
