require('dotenv').config();
const express=require('express'),session=require('express-session'),bcrypt=require('bcrypt'),path=require('path');
const {body,validationResult}=require('express-validator'),db=require('./config/db');
const app=express();app.use(express.json());
app.use(session({secret:process.env.SESSION_SECRET||'dev',resave:false,saveUninitialized:false,cookie:{httpOnly:true,maxAge:864e5}}));
app.use(express.static(path.join(__dirname,'../frontend')));
const wrap=f=>(q,s,n)=>f(q,s,n).catch(n);
const auth=(q,s,n)=>q.session.uid?n():s.status(401).json({error:'Please log in first'});
const valid=(q,s,n)=>{const e=validationResult(q);return e.isEmpty()?n():s.status(400).json({error:e.array()[0].msg})};
const r2=n=>Math.round(n*100)/100;

// ---- Auth ----
app.post('/api/auth/register',[body('name').trim().notEmpty().withMessage('Name required'),body('email').isEmail().withMessage('Invalid email'),
 body('mobile').matches(/^[6-9]\d{9}$/).withMessage('Enter a valid 10-digit mobile'),body('password').isLength({min:6}).withMessage('Password needs 6+ characters')],valid,wrap(async(q,s)=>{
 const {name,email,mobile,password}=q.body;
 const [x]=await db.query('SELECT id FROM users WHERE email=?',[email]);
 if(x.length)return s.status(409).json({error:'Email already registered'});
 const [r]=await db.query('INSERT INTO users(name,email,mobile,password_hash) VALUES(?,?,?,?)',[name,email,mobile,await bcrypt.hash(password,10)]);
 q.session.uid=r.insertId;s.json({id:r.insertId,name});}));
app.post('/api/auth/login',wrap(async(q,s)=>{
 const [u]=await db.query('SELECT * FROM users WHERE email=?',[q.body.email]);
 if(!u.length||!await bcrypt.compare(q.body.password||'',u[0].password_hash))return s.status(401).json({error:'Wrong email or password'});
 q.session.uid=u[0].id;s.json({id:u[0].id,name:u[0].name});}));
app.post('/api/auth/logout',(q,s)=>q.session.destroy(()=>s.json({ok:true})));
app.get('/api/auth/me',wrap(async(q,s)=>{
 if(!q.session.uid)return s.json(null);
 const [u]=await db.query('SELECT id,name,email,mobile FROM users WHERE id=?',[q.session.uid]);s.json(u[0]||null);}));

// ---- Movies / theatres / shows ----
app.get('/api/movies',wrap(async(q,s)=>{
 let sql='SELECT m.*,EXISTS(SELECT 1 FROM shows s WHERE s.movie_id=m.id AND s.show_time>NOW()) bookable FROM movies m WHERE 1',p=[];
 if(q.query.q){sql+=' AND title LIKE ?';p.push('%'+q.query.q+'%')}
 if(q.query.genre){sql+=' AND genre LIKE ?';p.push('%'+q.query.genre+'%')}
 for(const k of ['language','status'])if(q.query[k]){sql+=` AND ${k}=?`;p.push(q.query[k])}
 const [r]=await db.query(sql+' ORDER BY release_date DESC',p);s.json(r);}));
app.get('/api/movies/:id',wrap(async(q,s)=>{
 const [r]=await db.query('SELECT * FROM movies WHERE id=?',[q.params.id]);r.length?s.json(r[0]):s.status(404).json({error:'Movie not found'});}));
app.get('/api/theatres',wrap(async(q,s)=>s.json((await db.query('SELECT * FROM theatres'))[0])));
const SHOW=`SELECT sh.*,m.title,m.poster,t.name theatre,t.city,t.address,sc.screen_number FROM shows sh JOIN movies m ON m.id=sh.movie_id JOIN screens sc ON sc.id=sh.screen_id JOIN theatres t ON t.id=sc.theatre_id`;
app.get('/api/shows',wrap(async(q,s)=>{
 let sql=SHOW+' WHERE sh.show_time>NOW()',p=[];
 if(q.query.movie_id){sql+=' AND sh.movie_id=?';p.push(q.query.movie_id)}
 if(q.query.city){sql+=' AND t.city=?';p.push(q.query.city)}
 s.json((await db.query(sql+' ORDER BY sh.show_time',p))[0]);}));
app.get('/api/shows/:id',wrap(async(q,s)=>{
 const [r]=await db.query(SHOW+' WHERE sh.id=?',[q.params.id]);r.length?s.json(r[0]):s.status(404).json({error:'Show not found'});}));
app.get('/api/shows/:id/seats',wrap(async(q,s)=>{
 const [r]=await db.query(`SELECT st.id,st.row_label,st.seat_number,st.category,
 CASE st.category WHEN 'Standard' THEN sh.price_standard WHEN 'Premium' THEN sh.price_premium ELSE sh.price_vip END price,
 (bs.id IS NOT NULL) booked FROM shows sh JOIN seats st ON st.screen_id=sh.screen_id
 LEFT JOIN booking_seats bs ON bs.seat_id=st.id AND bs.show_id=sh.id WHERE sh.id=? ORDER BY st.row_label,st.seat_number`,[q.params.id]);s.json(r);}));

// ---- Bookings (transactional, server-side pricing) ----
app.post('/api/bookings',auth,wrap(async(q,s)=>{
 const {show_id,seat_ids}=q.body;
 if(!Array.isArray(seat_ids)||!seat_ids.length||seat_ids.length>10)return s.status(400).json({error:'Select 1 to 10 seats'});
 const c=await db.getConnection();
 try{
  await c.beginTransaction();
  const [sh]=await c.query('SELECT * FROM shows WHERE id=? AND show_time>NOW() FOR UPDATE',[show_id]);
  if(!sh.length){await c.rollback();return s.status(400).json({error:'Show is not available'})}
  const [seats]=await c.query(`SELECT id,category FROM seats WHERE screen_id=? AND id IN (?)`,[sh[0].screen_id,seat_ids]);
  if(seats.length!==seat_ids.length){await c.rollback();return s.status(400).json({error:'Invalid seats'})}
  const [taken]=await c.query('SELECT seat_id FROM booking_seats WHERE show_id=? AND seat_id IN (?)',[show_id,seat_ids]);
  if(taken.length){await c.rollback();return s.status(409).json({error:'Some seats were just booked. Please pick again.'})}
  const price=cat=>sh[0]['price_'+cat.toLowerCase()];
  const sub=seats.reduce((a,x)=>a+price(x.category),0),fee=r2(sub*.1),tax=r2((sub+fee)*.05),total=r2(sub+fee+tax);
  const [b]=await c.query('INSERT INTO bookings(user_id,show_id,subtotal,fee,tax,total) VALUES(?,?,?,?,?,?)',[q.session.uid,show_id,sub,fee,tax,total]);
  for(const x of seats)await c.query('INSERT INTO booking_seats(booking_id,show_id,seat_id,price) VALUES(?,?,?,?)',[b.insertId,show_id,x.id,price(x.category)]);
  await c.commit();s.json({id:b.insertId,subtotal:sub,fee,tax,total});
 }catch(e){await c.rollback();throw e}finally{c.release()}}));
const MY=`SELECT b.*,m.title,m.poster,t.name theatre,t.address,sc.screen_number,sh.show_time,
 (SELECT GROUP_CONCAT(CONCAT(st.row_label,st.seat_number) ORDER BY st.row_label,st.seat_number) FROM booking_seats bs JOIN seats st ON st.id=bs.seat_id WHERE bs.booking_id=b.id) seats,
 (SELECT status FROM payments WHERE booking_id=b.id ORDER BY id DESC LIMIT 1) payment_status
 FROM bookings b JOIN shows sh ON sh.id=b.show_id JOIN movies m ON m.id=sh.movie_id JOIN screens sc ON sc.id=sh.screen_id JOIN theatres t ON t.id=sc.theatre_id`;
app.get('/api/bookings/my-bookings',auth,wrap(async(q,s)=>s.json((await db.query(MY+' WHERE b.user_id=? ORDER BY b.id DESC',[q.session.uid]))[0])));
app.get('/api/bookings/:id',auth,wrap(async(q,s)=>{
 const [r]=await db.query(MY+' WHERE b.id=? AND b.user_id=?',[q.params.id,q.session.uid]);r.length?s.json(r[0]):s.status(404).json({error:'Booking not found'});}));
app.post('/api/bookings/:id/cancel',auth,wrap(async(q,s)=>{
 const c=await db.getConnection();
 try{await c.beginTransaction();
  const [b]=await c.query(`SELECT b.*,sh.show_time FROM bookings b JOIN shows sh ON sh.id=b.show_id WHERE b.id=? AND b.user_id=? FOR UPDATE`,[q.params.id,q.session.uid]);
  if(!b.length||b[0].status!=='CONFIRMED'){await c.rollback();return s.status(400).json({error:'Booking cannot be cancelled'})}
  if(new Date(b[0].show_time)-Date.now()<2*36e5){await c.rollback();return s.status(400).json({error:'Cancellation closes 2 hours before the show'})}
  await c.query('DELETE FROM booking_seats WHERE booking_id=?',[b[0].id]);
  await c.query("UPDATE bookings SET status='CANCELLED' WHERE id=?",[b[0].id]);
  await c.commit();s.json({ok:true});
 }catch(e){await c.rollback();throw e}finally{c.release()}}));

// ---- Demo payment (no real card data is collected or stored) ----
app.post('/api/payments/demo',auth,wrap(async(q,s)=>{
 const {booking_id,method,outcome}=q.body;
 if(!['UPI','Credit Card','Debit Card','Net Banking'].includes(method))return s.status(400).json({error:'Choose a payment method'});
 const [b]=await db.query("SELECT * FROM bookings WHERE id=? AND user_id=? AND status='PENDING'",[booking_id,q.session.uid]);
 if(!b.length)return s.status(400).json({error:'No pending booking found'});
 const ok=outcome!=='failure';
 await db.query('INSERT INTO payments(booking_id,method,amount,status) VALUES(?,?,?,?)',[booking_id,method,b[0].total,ok?'SUCCESS':'FAILED']);
 if(ok)await db.query("UPDATE bookings SET status='CONFIRMED' WHERE id=?",[booking_id]);
 else{await db.query('DELETE FROM booking_seats WHERE booking_id=?',[booking_id]);await db.query("UPDATE bookings SET status='FAILED' WHERE id=?",[booking_id])}
 s.json({success:ok,booking_id});}));
app.get('/api/payments/:id',auth,wrap(async(q,s)=>{
 const [r]=await db.query('SELECT p.* FROM payments p JOIN bookings b ON b.id=p.booking_id WHERE p.id=? AND b.user_id=?',[q.params.id,q.session.uid]);r.length?s.json(r[0]):s.status(404).json({error:'Not found'});}));

app.use('/api',(q,s)=>s.status(404).json({error:'Not found'}));
app.use((e,q,s,n)=>{console.error(e);s.status(500).json({error:'Server error'})});
app.listen(process.env.PORT||3000,()=>{
 console.log('CineBook running on http://localhost:'+(process.env.PORT||3000));
 // Automatically fetch real posters in the background for movies that still have placeholders
 if(process.env.AUTO_POSTERS!=='false')require('../scripts/fetch-posters-wiki').fetchAll().catch(e=>console.log('Poster fetch skipped:',e.message));});
