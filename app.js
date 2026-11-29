import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
const configured = SUPABASE_URL.startsWith('https://') && SUPABASE_ANON_KEY.length > 20;
const sb = configured ? createClient(SUPABASE_URL,SUPABASE_ANON_KEY) : null;
let session=null, profile=null, leagues=[], clubs=[], cups=[], players=[], matches=[], applications=[], activeLeague=null, activeCup=null;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(t){$('toast').textContent=t;$('toast').style.display='block';setTimeout(()=>$('toast').style.display='none',2600)}
function fail(e){console.error(e);toast(e.message||'Something went wrong')}
window.showPage=p=>{document.querySelectorAll('.section').forEach(x=>x.classList.toggle('active',x.id===p));document.querySelectorAll('[data-page]').forEach(x=>x.classList.toggle('active',x.dataset.page===p));window.scrollTo({top:0,behavior:'smooth'})};
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
window.loginDiscord=async()=>{if(!sb)return toast('Add your Supabase URL and anon key in config.js first');const {error}=await sb.auth.signInWithOAuth({provider:'discord',options:{redirectTo:location.origin+location.pathname,scopes:'identify email'}});if(error)fail(error)};
window.logout=async()=>{const {error}=await sb.auth.signOut();if(error)fail(error)};
async function load(){
 if(!sb){$('adminGate').textContent='Setup required: configure Supabase in config.js, run supabase/schema.sql, and enable Discord OAuth. See SETUP.md.';return}
 const {data:{session:s}}=await sb.auth.getSession();session=s;
 sb.auth.onAuthStateChange((_event,s)=>{session=s;setTimeout(init,0)});
 await init();
}
async function init(){
 if(!sb)return;
 if(session){const {data,error}=await sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle();if(error)console.warn(error);profile=data}
 const u=session?.user, meta=u?.user_metadata||{};
 $('loginBtn').classList.toggle('hidden',!!u);$('logoutBtn').classList.toggle('hidden',!u);
 $('userBox').classList.toggle('hidden',!u);
 if(u){const avatar=meta.avatar_url||meta.picture||'';$('userBox').innerHTML=(avatar?`<img src="${esc(avatar)}">`:'')+`<span>${esc(meta.full_name||meta.name||meta.custom_claims?.global_name||'Discord player')}</span>`}
 const admin=!!profile?.is_admin;$('adminNav').classList.toggle('hidden',!admin);$('adminNavMobile').classList.toggle('hidden',!admin);$('adminGate').classList.toggle('hidden',admin);$('adminContent').classList.toggle('hidden',!admin);
 await refresh();
}
async function query(table,order='created_at'){const {data,error}=await sb.from(table).select('*').order(order,{ascending:true});if(error)throw error;return data||[]}
async function refresh(){
 if(!sb)return;
 try{
 [leagues,clubs,cups,players,matches]=await Promise.all([query('leagues','name'),query('clubs','name'),query('tournaments','name'),query('players','display_name'),query('matches','match_date')]);
 applications=[];if(session){const {data,error}=await sb.from('rating_applications').select('*').order('created_at',{ascending:false});if(error)throw error;applications=data||[];}
 if(!activeLeague||!leagues.some(x=>x.id===activeLeague))activeLeague=leagues[0]?.id||null;
 if(!activeCup||!cups.some(x=>x.id===activeCup))activeCup=cups[0]?.id||null;
 render();
 }catch(e){fail(e)}
}
function clubName(id){return clubs.find(c=>c.id===id)?.name||'Unknown club'}
function logo(url,name){return url?`<img class="crest" src="${esc(url)}" alt="">`:`<span class="crest">${esc((name||'?').slice(0,2).toUpperCase())}</span>`}
function standings(leagueId){return clubs.filter(c=>c.league_id===leagueId).map(c=>{let s={club:c,p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0};matches.filter(m=>m.status==='played'&&m.tournament_id===null&&(m.league_id===leagueId)&&(m.home_club_id===c.id||m.away_club_id===c.id)).forEach(m=>{let h=m.home_club_id===c.id,f=h?m.home_score:m.away_score,a=h?m.away_score:m.home_score;s.p++;s.gf+=f;s.ga+=a;if(f>a){s.w++;s.pts+=3}else if(f===a){s.d++;s.pts++}else s.l++});s.gd=s.gf-s.ga;return s}).sort((a,b)=>b.pts-a.pts||b.gd-a.gd||b.gf-a.gf||a.club.name.localeCompare(b.club.name))}
function tableRows(rows){return rows.map((s,i)=>`<tr><td class="muted">${i+1}</td><td><div class="club">${logo(s.club.logo_url,s.club.name)}${esc(s.club.name)}</div></td><td>${s.p}</td><td>${s.w}</td><td>${s.d}</td><td>${s.l}</td><td>${s.gf}</td><td>${s.ga}</td><td>${s.gd>0?'+':''}${s.gd}</td><td class="pos">${s.pts}</td></tr>`).join('')||'<tr><td colspan="10" class="empty">No clubs or results in this league yet.</td></tr>'}
function render(){
 $('sLeagues').textContent=leagues.length;$('sClubs').textContent=clubs.length;$('sPlayers').textContent=players.length;$('sMatches').textContent=matches.filter(m=>m.status==='played').length;
 $('homeTable').innerHTML=activeLeague?`<div class="muted" style="margin-bottom:8px">${esc(leagues.find(x=>x.id===activeLeague)?.name||'')}</div>${standings(activeLeague).slice(0,4).map((s,i)=>`<div class="fixture"><div class="club"><b class="muted">${i+1}</b>${logo(s.club.logo_url,s.club.name)}${esc(s.club.name)}</div><b class="pos">${s.pts} pts</b></div>`).join('')||'<div class="empty">Add clubs to get started.</div>'}`:'<div class="empty">No leagues have been created yet.</div>';
 const top=[...players].sort((a,b)=>Number(b.rating)-Number(a.rating)).slice(0,4);$('homePlayers').innerHTML=top.map(p=>`<div class="player"><div class="club"><span class="avatar">${esc(p.display_name.slice(0,1).toUpperCase())}</span><div><b>${esc(p.display_name)}</b><div class="muted">${esc(p.discord_username||'Discord linked')}</div></div></div><b class="rating">${Number(p.rating).toFixed(0)}</b></div>`).join('')||'<div class="empty">No player ratings yet.</div>';
 $('leagueTabs').innerHTML=leagues.map(l=>`<button class="tab ${l.id===activeLeague?'active':''}" data-league="${l.id}">${esc(l.name)}</button>`).join('')||'<span class="muted">No leagues yet.</span>';
 $('leagueTabs').querySelectorAll('[data-league]').forEach(b=>b.onclick=()=>{activeLeague=b.dataset.league;render()});
 const league=leagues.find(l=>l.id===activeLeague);$('leagueTitle').textContent=league?.name||'No league selected';$('tableBody').innerHTML=league?tableRows(standings(league.id)):'<tr><td colspan="10" class="empty">Create a league in the admin panel.</td></tr>';
 $('cupTabs').innerHTML=cups.map(c=>`<button class="tab ${c.id===activeCup?'active':''}" data-cup="${c.id}">${esc(c.name)}</button>`).join('')||'<span class="muted">No tournaments yet.</span>';
 $('cupTabs').querySelectorAll('[data-cup]').forEach(b=>b.onclick=()=>{activeCup=b.dataset.cup;render()});
 const cup=cups.find(c=>c.id===activeCup);$('cupTitle').textContent=cup?.name||'No tournaments';$('cupMatches').innerHTML=cup?matches.filter(m=>m.tournament_id===cup.id).map(matchHTML).join('')||'<div class="empty">No tournament fixtures yet.</div>':'<div class="empty">Create a tournament from Admin.</div>';
 renderPlayers();renderMyApplications();if(profile?.is_admin)renderAdmin();
}
function matchHTML(m){return `<div class="fixture"><div><b>${esc(clubName(m.home_club_id))} <span class="muted">vs</span> ${esc(clubName(m.away_club_id))}</b><div class="muted" style="font-size:10px">${esc(m.match_date||'Date TBC')} · ${m.status==='played'?'Full time':'Scheduled'}</div></div><div class="score">${m.status==='played'?m.home_score+' – '+m.away_score:'VS'}</div></div>`}
window.renderPlayers=()=>{let q=($('playerSearch')?.value||'').toLowerCase(),pos=$('posFilter')?.value||'';let list=players.filter(p=>(p.display_name+' '+(p.discord_username||'')).toLowerCase().includes(q)&&(!pos||p.position===pos)).sort((a,b)=>b.rating-a.rating);$('playerList').innerHTML=list.map(p=>`<div class="player"><div class="club"><span class="avatar">${esc(p.display_name.slice(0,1).toUpperCase())}</span><div><b>${esc(p.display_name)}</b><div class="muted">${esc(p.discord_username||'Discord linked')} · ${esc(p.position||'—')} · ${esc(clubName(p.club_id))}</div></div></div><b class="rating">${Number(p.rating).toFixed(0)}</b></div>`).join('')||'<div class="empty">No players found.</div>'};
async function upload(file,folder){if(!file)return null;const ext=file.name.split('.').pop().replace(/[^a-z0-9]/gi,'');const path=`${folder}/${crypto.randomUUID()}.${ext}`;const {error}=await sb.storage.from('rfa-logos').upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;const {data}=sb.storage.from('rfa-logos').getPublicUrl(path);return data.publicUrl}
function setOptions(id,items,placeholder,label='name'){const el=$(id);if(!el)return;let old=el.value;el.innerHTML=`<option value="">${placeholder}</option>`+items.map(x=>`<option value="${x.id}">${esc(x[label])}</option>`).join('');if(items.some(x=>x.id===old))el.value=old}
function renderAdmin(){
 setOptions('clubLeague',leagues,'Choose league');setOptions('cupLeague',leagues,'Choose league');setOptions('playerClub',clubs,'Choose club');setOptions('matchCup',[...leagues.map(l=>({id:'league:'+l.id,name:l.name+' · League'})),...cups.map(c=>({id:'cup:'+c.id,name:c.name+' · Cup'}))],'Choose competition');setOptions('matchHome',clubs,'Home club');setOptions('matchAway',clubs,'Away club');
 $('adminLeagues').innerHTML=leagues.map(l=>`<div class="fixture"><div>${logo(l.logo_url,l.name)} <b>${esc(l.name)}</b></div><button class="btn danger" onclick="deleteLeague('${l.id}')">Delete</button></div>`).join('')||'<div class="empty">No leagues.</div>';
 $('adminClubs').innerHTML=clubs.map(c=>`<div class="fixture"><div class="club">${logo(c.logo_url,c.name)}${esc(c.name)}</div><button class="btn danger" onclick="deleteClub('${c.id}')">Delete</button></div>`).join('')||'<div class="empty">No clubs.</div>';
 $('adminCups').innerHTML=cups.map(c=>`<div class="fixture"><b>${esc(c.name)}</b><button class="btn danger" onclick="deleteCup('${c.id}')">Delete</button></div>`).join('')||'<div class="empty">No tournaments.</div>';
 $('adminPlayers').innerHTML=players.map(p=>`<div class="fixture"><div><b>${esc(p.display_name)}</b><div class="muted">${esc(p.discord_username||p.discord_user_id||'')} · ${Number(p.rating).toFixed(0)}</div></div><div style="display:flex;gap:6px"><button class="btn secondary" onclick="editRating('${p.id}',${p.rating})">Rate</button><button class="btn danger" onclick="deletePlayer('${p.id}')">Delete</button></div></div>`).join('')||'<div class="empty">No registered players.</div>';
 $('adminMatches').innerHTML=matches.map(m=>`<div class="fixture"><div><b>${esc(clubName(m.home_club_id))} ${m.status==='played'?m.home_score+'–'+m.away_score:'vs'} ${esc(clubName(m.away_club_id))}</b><div class="muted">${esc(m.match_date||'')}</div></div><button class="btn danger" onclick="deleteMatch('${m.id}')">Delete</button></div>`).join('');
 $('adminApplications').innerHTML=applications.map(a=>`<div class="fixture"><div><b>${esc(a.roblox_user)}</b><div class="muted">Discord: ${esc(a.discord_user_id)} · ${esc(a.position)} · Clubs: ${esc(a.clubs)} · ${esc(a.status)}</div></div>${a.status==='pending'?`<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn" onclick="approveApplication('${a.id}')">Approve</button><button class="btn danger" onclick="rejectApplication('${a.id}')">Reject</button></div>`:''}</div>`).join('')||'<div class="empty">No player applications yet.</div>';
}

function renderMyApplications(){
 const box=$('myApplications');if(!box)return;
 if(!session){box.innerHTML='<div class="empty">Sign in with Discord to view your applications.</div>';return}
 const mine=applications.filter(a=>a.auth_user_id===session.user.id);
 box.innerHTML=mine.map(a=>`<div class="fixture"><div><b>${esc(a.roblox_user)}</b><div class="muted">${esc(a.position)} · ${esc(a.clubs)}</div></div><span class="tag">${esc(a.status.toUpperCase())}</span></div>`).join('')||'<div class="empty">You have not submitted an application yet.</div>';
 const discord=$('applicationDiscordId');
 if(discord&&!discord.value)discord.value=profile?.discord_user_id||session.user.user_metadata?.provider_id||'';
}
window.submitRatingApplication=async()=>{
 if(!session)return toast('Sign in with Discord before applying');
 const discord_user_id=$('applicationDiscordId').value.trim(),roblox_user=$('applicationRobloxUser').value.trim(),position=$('applicationPosition').value,clubs_text=$('applicationClubs').value.trim();
 if(!/^\d{15,22}$/.test(discord_user_id))return toast('Enter a valid Discord ID (15–22 digits)');
 if(!roblox_user||!position||!clubs_text)return toast('Complete all application fields');
 try{
  const {error}=await sb.from('rating_applications').insert({auth_user_id:session.user.id,discord_user_id,roblox_user,position,clubs:clubs_text});
  if(error)throw error;
  $('applicationRobloxUser').value='';$('applicationPosition').value='';$('applicationClubs').value='';
  await refresh();toast('Application submitted');
 }catch(e){fail(e)}
};
window.approveApplication=id=>adminAction(async()=>{
 const a=applications.find(x=>x.id===id);if(!a)throw Error('Application not found');
 const {data:existing,error:lookupError}=await sb.from('players').select('id').eq('auth_user_id',a.auth_user_id).maybeSingle();if(lookupError)throw lookupError;
 if(existing){
  const {error}=await sb.from('players').update({discord_user_id:a.discord_user_id,display_name:a.roblox_user,position:a.position}).eq('id',existing.id);if(error)throw error;
 }else{
  const {error}=await sb.from('players').insert({auth_user_id:a.auth_user_id,discord_user_id:a.discord_user_id,display_name:a.roblox_user,position:a.position,rating:1});if(error)throw error;
 }
 const {error}=await sb.from('rating_applications').update({status:'approved',reviewed_by:session.user.id,reviewed_at:new Date().toISOString()}).eq('id',id);if(error)throw error;
});
window.rejectApplication=id=>adminAction(async()=>{
 const {error}=await sb.from('rating_applications').update({status:'rejected',reviewed_by:session.user.id,reviewed_at:new Date().toISOString()}).eq('id',id);if(error)throw error;
});
async function adminAction(fn){if(!profile?.is_admin)return toast('Admin permission required');try{await fn();await refresh();toast('RFA updated')}catch(e){fail(e)}}
window.createLeague=()=>adminAction(async()=>{let name=$('leagueName').value.trim();if(!name)throw Error('Enter a league name');let logo_url=await upload($('leagueLogo').files[0],'leagues');let {error}=await sb.from('leagues').insert({name,description:$('leagueDesc').value,logo_url});if(error)throw error;$('leagueName').value='';$('leagueDesc').value='';$('leagueLogo').value=''});
window.deleteLeague=id=>{if(confirm('Permanently delete this league and its related clubs, fixtures and tournament data?'))adminAction(async()=>{let {error}=await sb.from('leagues').delete().eq('id',id);if(error)throw error;if(activeLeague===id)activeLeague=null})};
window.createClub=()=>adminAction(async()=>{let name=$('clubName').value.trim(),league_id=$('clubLeague').value;if(!name||!league_id)throw Error('Enter a club name and choose its league');let logo_url=await upload($('clubLogo').files[0],'clubs');let {error}=await sb.from('clubs').insert({name,league_id,logo_url});if(error)throw error;$('clubName').value='';$('clubLogo').value=''});
window.deleteClub=id=>{if(confirm('Delete this club? Its player links and fixtures may also be removed.'))adminAction(async()=>{let {error}=await sb.from('clubs').delete().eq('id',id);if(error)throw error})};
window.createCup=()=>adminAction(async()=>{let name=$('cupName').value.trim(),league_id=$('cupLeague').value;if(!name||!league_id)throw Error('Enter a tournament name and choose its league');let {error}=await sb.from('tournaments').insert({name,description:$('cupDesc').value,league_id});if(error)throw error;$('cupName').value='';$('cupDesc').value=''});
window.deleteCup=id=>{if(confirm('Permanently delete this tournament and its fixtures?'))adminAction(async()=>{let {error}=await sb.from('tournaments').delete().eq('id',id);if(error)throw error})};
window.createPlayer=()=>adminAction(async()=>{let discord_user_id=$('discordId').value.trim(),display_name=$('playerName').value.trim(),club_id=$('playerClub').value,rating=Number($('playerRating').value);if(!/^\d{15,22}$/.test(discord_user_id))throw Error('Enter the player Discord ID (15–22 digits)');if(!display_name||!club_id||rating<1||rating>99)throw Error('Complete player details and rating');const {data:userData,error:userErr}=await sb.from('profiles').select('id,discord_username').eq('discord_user_id',discord_user_id).maybeSingle();if(userErr)throw userErr;if(!userData)throw Error('That Discord user must log into RFA at least once before you can link them');let {error}=await sb.from('players').upsert({auth_user_id:userData.id,discord_user_id,discord_username:userData.discord_username,display_name,club_id,position:$('playerPosition').value,rating},{onConflict:'auth_user_id'});if(error)throw error;$('discordId').value='';$('playerName').value=''});
window.editRating=(id,current)=>{let v=prompt('New player rating (1–99):',current);if(v===null)return;let rating=Number(v);if(!Number.isFinite(rating)||rating<1||rating>99)return toast('Rating must be between 1 and 99');adminAction(async()=>{let {error}=await sb.from('players').update({rating}).eq('id',id);if(error)throw error})};
window.deletePlayer=id=>{if(confirm('Delete this player profile and rating?'))adminAction(async()=>{let {error}=await sb.from('players').delete().eq('id',id);if(error)throw error})};
window.createMatch=()=>adminAction(async()=>{let competition=$('matchCup').value.split(':'),home_club_id=$('matchHome').value,away_club_id=$('matchAway').value;if(!home_club_id||!away_club_id||home_club_id===away_club_id||!competition[1])throw Error('Choose a competition and two different clubs');let row={league_id:competition[0]==='league'?competition[1]:null,tournament_id:competition[0]==='cup'?competition[1]:null,home_club_id,away_club_id,home_score:Number($('scoreHome').value),away_score:Number($('scoreAway').value),status:$('matchStatus').value,match_date:$('matchDate').value||null};let {error}=await sb.from('matches').insert(row);if(error)throw error});
window.deleteMatch=id=>{if(confirm('Delete this match?'))adminAction(async()=>{let {error}=await sb.from('matches').delete().eq('id',id);if(error)throw error})};
load();
