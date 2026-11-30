// Real posters from TMDB. Usage (after setting TMDB_API_KEY in .env):
//   npm run posters          download images into frontend/assets/posters and save local paths
//   npm run posters:online   save verified TMDB image URLs instead of downloading
//   npm run posters:check    verify every poster saved in MySQL actually loads
require('dotenv').config();
const fs=require('fs'),path=require('path'),db=require('../backend/config/db'),{pick}=require('./match');
const KEY=process.env.TMDB_API_KEY||'',DIR=path.join(__dirname,'../frontend/assets/posters'),ROOT=path.join(__dirname,'../frontend');
const slug=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const mode=process.argv[2]||'';
// OpenPosterDB (api-1.json): GET {base}/{key}/tmdb/poster-default/movie-{tmdbId}. Set OPENPOSTERDB_URL to use it.
const OPDB=(process.env.OPENPOSTERDB_URL??'https://openposterdb.com').replace(/\/$/,''),OPKEY=process.env.OPENPOSTERDB_KEY||'t0-free-rpdb';
const posterUrl=h=>OPDB?`${OPDB}/${OPKEY}/tmdb/poster-default/movie-${h.id}?imageSize=large&ratings_limit=0&fit=cover`:'https://image.tmdb.org/t/p/w500'+h.poster_path;
async function tmdb(p){ // supports both v3 API keys and v4 read-access tokens
 const bearer=KEY.length>40,r=await fetch('https://api.themoviedb.org/3'+p+(bearer?'':'&api_key='+KEY),{headers:bearer?{Authorization:'Bearer '+KEY}:{}});
 if(r.status===401)throw new Error('TMDB rejected your key (401). Check TMDB_API_KEY in .env');
 if(!r.ok)throw new Error('TMDB error '+r.status);return r.json()}
async function getImage(url){
 const r=await fetch(url);if(!r.ok)throw new Error('image HTTP '+r.status);
 if(!(r.headers.get('content-type')||'').startsWith('image/'))throw new Error('not an image');
 const b=Buffer.from(await r.arrayBuffer());if(b.length<5000)throw new Error('image too small');return b}
async function check(movies){
 let bad=0;
 for(const m of movies){let ok=false,why='';
  try{if(/^https?:/.test(m.poster||'')){await getImage(m.poster);ok=true}
   else if(/\.jpg$|\.png$/.test(m.poster||'')){ok=fs.existsSync(path.join(ROOT,m.poster))&&fs.statSync(path.join(ROOT,m.poster)).size>5000;why=ok?'':'file missing'}
   else why='still a placeholder (run npm run posters)'}catch(e){why=e.message}
  console.log(ok?'OK  ':'FAIL',m.title,ok?'':'- '+why);if(!ok)bad++}
 console.log(`\n${movies.length-bad}/${movies.length} posters load correctly.`)}
(async()=>{
 const [movies]=await db.query('SELECT id,title,language,release_year,poster FROM movies ORDER BY id');
 if(mode==='--check'){await check(movies);return process.exit(0)}
 if(!KEY){console.error('Set TMDB_API_KEY in .env first (free key: themoviedb.org/settings/api)');process.exit(1)}
 fs.mkdirSync(DIR,{recursive:true});const failed=[];
 for(const m of movies){
  try{
   const q=encodeURIComponent(m.title);
   let hit=null;
   for(const y of [m.release_year,m.release_year-1,m.release_year+1,null]){
    const d=await tmdb(`/search/movie?query=${q}`+(y?`&primary_release_year=${y}`:'')+'&include_adult=false');
    hit=pick(m,d.results||[]);if(hit)break}
   if(!hit)throw new Error('no matching '+m.language+' movie with a poster on TMDB');
   const url=posterUrl(hit),buf=await getImage(url); // verified before saving
   let value=url;
   if(mode!=='--online'){fs.writeFileSync(path.join(DIR,slug(m.title)+'.jpg'),buf);value='/assets/posters/'+slug(m.title)+'.jpg'}
   await db.query('UPDATE movies SET poster=? WHERE id=?',[value,m.id]);
   console.log('OK  ',m.title,'->',hit.title,'('+(hit.release_date||'').slice(0,4)+')');
  }catch(e){failed.push(m.title);console.log('FAIL',m.title,'-',e.message)}}
 console.log(`\nDone: ${movies.length-failed.length}/${movies.length} posters saved.`+(failed.length?'\nFailed (add these images manually): '+failed.join(', '):''));process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)});
