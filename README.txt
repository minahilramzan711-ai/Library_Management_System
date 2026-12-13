HOW TO RUN
1. Install MySQL Server, MySQL Workbench and Node.js (LTS).
2. In Workbench: File > Open SQL Script > database/schema.sql > Execute. Then run sample_data.sql.
   If you already have this database, do NOT delete it; compare its column names with schema.sql first.
3. Edit .env: put your MySQL password and choose your own admin password.
4. In this folder:  npm install   then   npm start   (PowerShell: npm.cmd start)
5. Website: http://localhost:3000   Admin: http://localhost:3000/admin-login.html

ERD IN WORKBENCH (to compare with your class ERD)
Database > Reverse Engineer > choose library_management_system > Finish.

PRESENTATION DEMO
Run database/queries.sql one query at a time to show each result table.
In the website: register a member, issue copy 2, return issue 1 (it is late, so a fine appears), then pay it.
