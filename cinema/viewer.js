(function () {
  'use strict';
  const pool=window.CINEMA_POOL, core=window.CinemaCore, $=id=>document.getElementById(id);
  const films=new Map(pool.films.map(f=>[f.id,f]));
  const palette=['#673a3c','#4f555e','#6b573c','#3e5b50','#604655','#465970','#71513f','#4e4b66','#5b6150','#754641','#4d5b5e'];
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const percent=n=>new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:2}).format(n);
  const number=n=>new Intl.NumberFormat('ru-RU',{maximumSignificantDigits:5}).format(n);
  let state=null, loading=false;
  function wheel(parts){
    const canvas=$('cinema-wheel'),ctx=canvas.getContext('2d'),c=canvas.width/2,r=c-12;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for(const p of parts){
      const a=p.start*2*Math.PI-Math.PI/2,b=p.end*2*Math.PI-Math.PI/2;
      ctx.beginPath();ctx.moveTo(c,c);ctx.arc(c,c,r,a,b);ctx.closePath();
      ctx.fillStyle=palette[pool.films.findIndex(f=>f.id===p.id)%palette.length];ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#d2ac7666';ctx.stroke();
      if(p.end-p.start<.018)continue;
      ctx.save();ctx.translate(c,c);ctx.rotate((a+b)/2);ctx.textAlign='right';ctx.textBaseline='middle';ctx.font='500 26px system-ui';ctx.fillStyle='#fff2df';ctx.shadowColor='#000';ctx.shadowBlur=3;
      const title=films.get(p.id).title;ctx.fillText(title.length>25?title.slice(0,24)+'…':title,r-32,0,r*.7);ctx.restore();
    }
    ctx.beginPath();ctx.arc(c,c,r,0,2*Math.PI);ctx.strokeStyle='#c9a16c';ctx.lineWidth=7;ctx.stroke();
    canvas.setAttribute('aria-label',parts.length===1?'Победитель: '+films.get(parts[0].id).title:'Колесо выбывания: '+parts.length+' фильмов. Вероятности указаны в таблице.');
  }
  function render(){
    if(!state)return;
    const parts=core.segments(state),pm=new Map(parts.map(p=>[p.id,p])),rm=new Map(state.films.map(f=>[f.id,f])),hm=new Map(state.history.map((h,i)=>[h.id,i+1]));
    const list=[...pool.films],sort=$('film-sort').value;
    if(sort==='title')list.sort((a,b)=>a.title.localeCompare(b.title,'ru'));
    if(sort==='votes')list.sort((a,b)=>rm.get(b.id).votes-rm.get(a.id).votes);
    if(sort==='risk')list.sort((a,b)=>(pm.get(b.id)?.probability??-1)-(pm.get(a.id)?.probability??-1));
    $('film-rows').innerHTML=list.map(f=>{
      const r=rm.get(f.id),p=pm.get(f.id),win=p&&parts.length===1,w=state.mode==='votes'?1/(r.votes+1):r.coefficient;
      return `<tr data-film="${f.id}" class="${win?'film-winner':p?'':'film-eliminated'}"><td><div class="film-info"><img src="${escape(f.poster)}" width="${f.width}" height="${f.height}" alt="Обложка: ${escape(f.title)}" loading="lazy"><div><strong class="film-title">${escape(f.title)}</strong><span class="film-year">${f.year}</span></div></div></td><td>${r.votes}</td><td>${number(w)}</td><td><span class="risk-value">${p&&!win?percent(p.probability):'—'}</span></td><td><span class="film-status">${win?'Сегодня смотрим':p?'Участвует':'Выбыл · тур '+hm.get(f.id)}</span></td></tr>`;
    }).join('');
    wheel(parts);$('round-counter').textContent=`Осталось ${parts.length} из ${pool.films.length} · выбыло ${state.history.length}`;
    const result=$('draw-result'),last=state.history.at(-1),win=parts.length===1;result.classList.toggle('winner',win);
    if(win){const f=films.get(parts[0].id);result.innerHTML=`<img src="${escape(f.poster)}" alt="Обложка победителя"><p>Сегодня смотрим<br>${escape(f.title)}</p><span>${f.year} · последний оставшийся фильм</span>`;}
    else if(last)result.innerHTML=`<p>Выбыл<br>${escape(films.get(last.id).title)}</p><span>Тур ${state.history.length} · шанс был ${percent(last.probability)}</span>`;
    else result.innerHTML='<p>Кого пощадит колесо?</p><span>Розыгрыш ещё не начат.</span>';
    $('history-count').textContent=state.history.length?'Проведено туров: '+state.history.length:'Розыгрыш ещё не начат';
    $('draw-history').innerHTML=state.history.map(h=>`<li><strong>${escape(films.get(h.id).title)}</strong><small>Шанс выбывания в этом туре: ${percent(h.probability)}</small></li>`).join('');
  }
  async function refresh(){
    if(loading)return;loading=true;
    try{
      const response=await fetch('draw-state.json?v='+Date.now(),{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);
      state=core.validate(await response.json(),pool);render();
      $('publication-status').textContent='Опубликованное состояние · проверено '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
    }catch(error){
      $('publication-status').textContent=state?'Не удалось проверить обновление. Показано последнее загруженное состояние.':'Не удалось загрузить состояние розыгрыша. Повторите обновление страницы.';
    }finally{loading=false;}
  }
  $('film-sort').addEventListener('change',render);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  refresh();setInterval(()=>{if(!document.hidden)refresh();},30000);
})();
