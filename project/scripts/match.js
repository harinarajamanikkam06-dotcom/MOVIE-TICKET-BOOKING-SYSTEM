// Picks the correct TMDB result for a movie (language + title + year), never just "first result".
const LANG={Tamil:'ta',Telugu:'te',Malayalam:'ml',Hindi:'hi',Kannada:'kn',English:'en'};
const norm=s=>(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function pick(movie,results){
 let best=null,bs=-1;
 for(const r of results){
  if(!r.poster_path||r.original_language!==LANG[movie.language])continue;
  const y=+(r.release_date||'0').slice(0,4);
  const exact=[r.title,r.original_title].some(t=>norm(t)===norm(movie.title));
  const s=(exact?4:0)+(y===movie.release_year?3:Math.abs(y-movie.release_year)===1?1:0)+Math.min(r.popularity||0,100)/1000;
  if((exact||y===movie.release_year)&&s>bs){best=r;bs=s}
 }
 return best}
module.exports={pick,LANG};
