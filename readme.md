# Library Management System

A database project for managing books, members, issues, fines and payments.

## Features
- Student registration and login
- Book search, issue and return
- Late fine and payment records
- Admin pages to manage library records

## Tools Used
MySQL, MySQL Workbench, Node.js, Express.js, HTML, CSS, JavaScript

## How to Run
1. In MySQL Workbench, run `database/schema.sql`, then `database/sample_data.sql`.
2. Create a file named `.env` in the project folder:

```
DB_HOST=localhost
DB_USER=your_mysql_user
DB_PASSWORD=your_mysql_password
DB_NAME=library_management_system
SESSION_SECRET=any_long_random_text
ADMIN_EMAIL=admin@library.com
ADMIN_PASSWORD=choose_a_password
FINE_PER_DAY=20
```

3. Install the libraries: `npm install`
4. Start the website: `npm start`
5. Open http://localhost:3000 (admin: http://localhost:3000/admin-login.html)
