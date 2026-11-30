// No API key needed. Gets each film's poster from its Wikipedia article (lead image),
// verifies it, saves it to frontend/assets/posters and updates MySQL.  Run: npm run posters:wiki
require('dotenv').config();
const fs=require('fs'),path=require('path'),db=require('../backend/config/db');
const DIR=path.join(__dirname,'../frontend/assets/posters'),UA={'User-Agent':'CineBookCollegeProject/1.0 (student project)'};
const slug=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Accept a Wikipedia page only if it is a film from the right year (avoids wrong-movie posters)
const accept=(s,m)=>s&&s.type==='standard'&&s.thumbnail&&/film/i.test(s.description||'')&&(s.description||'').includes(String(m.release_year));
const candidates=m=>[`${m.title} (${m.release_year} film)`,`${m.title} (${m.language}-language film)`,`${m.title} (${m.language} film)`,`${m.title} (film)`,m.title];
async function find(m){
 for(const c of candidates(m)){
  const r=await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/'+encodeURIComponent(c.replace(/ /g,'_')),{headers:UA});
  await sleep(150);if(!r.ok)continue;const s=await r.json();if(accept(s,m))return s}
 return null}
async function getImage(url){
 const r=await fetch(url,{headers:UA});if(!r.ok)throw new Error('image HTTP '+r.status);
 const ct=r.headers.get('content-type')||'';if(!ct.startsWith('image/'))throw new Error('not an image');
 const b=Buffer.from(await r.arrayBuffer());if(b.length<5000)throw new Error('image too small');
 return {b,ext:ct.includes('png')?'png':'jpg'}}
module.exports={accept,candidates};
async function fetchAll(){ // only movies that still have a placeholder, so it is safe to run again
 fs.mkdirSync(DIR,{recursive:true});
 const [movies]=await db.query("SELECT id,title,language,release_year FROM movies WHERE poster IS NULL OR poster LIKE '%.svg' ORDER BY id");const failed=[];
 for(const m of movies){
  try{
   const s=await find(m);if(!s)throw new Error('no matching Wikipedia film page with a poster');
   let img;try{img=await getImage(s.thumbnail.source.replace(/\/\d+px-/,'/500px-'))}catch(e){img=await getImage(s.thumbnail.source)}
   const file=slug(m.title)+'.'+img.ext;fs.writeFileSync(path.join(DIR,file),img.b);
   await db.query('UPDATE movies SET poster=? WHERE id=?',['/assets/posters/'+file,m.id]);
   console.log('Poster OK  ',m.title);
  }catch(e){failed.push(m.title);console.log('Poster FAIL',m.title,'-',e.message)}}
 console.log(`Posters: ${movies.length-failed.length}/${movies.length} saved.`+(failed.length?' Still placeholders: '+failed.join(', '):''));
 return {total:movies.length,failed}}
module.exports.fetchAll=fetchAll;
if(require.main===module)fetchAll().then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(1)});
