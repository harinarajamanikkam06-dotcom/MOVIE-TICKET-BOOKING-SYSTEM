async function api(url,opt={}){
 const r=await fetch(url,{headers:{'Content-Type':'application/json'},...opt,body:opt.body?JSON.stringify(opt.body):undefined});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Something went wrong');return d}
async function nav(){
 const u=await api('/api/auth/me').catch(()=>null),p=location.pathname.replace(/^\//,'')||'index.html';
 const L=[['Home','/','index.html'],['Movies','/movies.html','movies.html'],['Theatres','/theatres.html','theatres.html'],['My Bookings','/bookings.html','bookings.html']];
 document.getElementById('nav').innerHTML=`<a class="logo" href="/">CINEBOOK</a>`+L.map(l=>`<a href="${l[1]}" class="${p==l[2]?'on':''}">${l[0]}</a>`).join('')+`<span class="sp"></span>`+
 (u?`<a href="/profile.html" class="${p=='profile.html'?'on':''}">${u.name}</a><a href="#" id="lo">Logout</a>`:`<a href="/login.html" class="${p=='login.html'?'on':''}">Login / Register</a>`);
 const lo=document.getElementById('lo');if(lo)lo.onclick=async e=>{e.preventDefault();await api('/api/auth/logout',{method:'POST'});location='/'};
 if(!document.getElementById('ft'))document.body.insertAdjacentHTML('beforeend',`<footer id="ft"><div><b class="logo">CINEBOOK</b><p class="mute">Book movie tickets online.</p></div><div><b>Explore</b><br><a href="/movies.html">Movies</a><br><a href="/theatres.html">Theatres</a><br><a href="/bookings.html">My Bookings</a></div><div><b>Contact</b><p class="mute">support@cinebook.example<br>+91 98765 43210<br>Chennai, Tamil Nadu</p></div><div><b>Follow us</b><br><a href="https://instagram.com" target="_blank" rel="noopener">Instagram</a><br><a href="https://x.com" target="_blank" rel="noopener">X</a><br><a href="https://youtube.com" target="_blank" rel="noopener">YouTube</a></div></footer>`);
 return u}
const $=id=>document.getElementById(id),qs=k=>new URLSearchParams(location.search).get(k);
const fmt=d=>new Date(d).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
const posterHtml=m=>`<div class="poster"><img src="${m.poster||''}" alt="${m.title} poster" loading="lazy" onerror="this.onerror=null;this.src='/assets/posters/'+this.alt.replace(/ poster$/,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'.svg'"></div>`;
const cardHtml=x=>`<div class="card">${posterHtml(x)}<div class="in"><b>${x.title}</b><div class="mute">${x.genre} | ${x.language} | ${x.release_year}</div><div class="row"><a class="btn ghost" href="movie.html?id=${x.id}">Details</a>${x.bookable?`<a class="btn" href="movie.html?id=${x.id}">Book Tickets</a>`:'<span class="mute">No shows yet</span>'}</div></div></div>`;
