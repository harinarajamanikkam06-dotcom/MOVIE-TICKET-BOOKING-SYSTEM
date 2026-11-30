// One-command database setup: creates the database, tables and seed data (skips if already done).
require('dotenv').config();
const fs=require('fs'),path=require('path'),mysql=require('mysql2/promise');
(async()=>{
 const c=await mysql.createConnection({host:process.env.DB_HOST,user:process.env.DB_USER,password:process.env.DB_PASSWORD,multipleStatements:true});
 const name=process.env.DB_NAME||'movie_ticket_booking';
 let has=false;
 try{const [r]=await c.query(`SELECT COUNT(*) n FROM \`${name}\`.movies`);has=r[0].n>0}catch(e){}
 if(has)console.log('Database already set up. Skipping.');
 else{
  await c.query(`DROP DATABASE IF EXISTS \`${name}\``);
  await c.query(fs.readFileSync(path.join(__dirname,'../database/schema.sql'),'utf8'));
  await c.query(fs.readFileSync(path.join(__dirname,'../database/seed.sql'),'utf8'));
  console.log('Database created and seeded with 50 movies.')}
 await c.end();
})().catch(e=>{console.error('Database setup failed:',e.message,'\nCheck DB_USER and DB_PASSWORD in .env and that MySQL is running.');process.exit(1)});
