(function () {
  'use strict';
  const pool = window.CINEMA_POOL, core = window.CinemaCore;
  const key = 'black-hand-cinema:' + pool.id;
  const $ = id => document.getElementById(id);
  const films = new Map(pool.films.map(f => [f.id, f]));
  const palette = ['#673a3c','#4f555e','#6b573c','#3e5b50','#604655','#465970','#71513f','#4e4b66','#5b6150','#754641','#4d5b5e'];
  const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const percent = n => new Intl.NumberFormat('ru-RU', {style:'percent',maximumFractionDigits:2}).format(n);
  const weightText = n => new Intl.NumberFormat('ru-RU',{maximumSignificantDigits:5}).format(n);
  let state = core.initial(pool), host = false, spinning = false, rotation = 0, storageAvailable = true;
  let loadingMessage = '';
  try {
    const saved = localStorage.getItem(key);
    if (saved) state = core.validate(JSON.parse(saved), pool);
  } catch (error) {
    loadingMessage = 'Сохранённый розыгрыш недоступен. Загружен исходный список; при необходимости импортируйте свой файл.';
  }
  function message(text, error = false) {
    $('cinema-message').textContent = text;
    $('cinema-message').classList.toggle('error', error);
  }
  function persist() {
    try { localStorage.setItem(key, JSON.stringify(state)); }
    catch (error) { storageAvailable = false; message('Браузер не разрешил сохранение. Используйте экспорт, чтобы не потерять розыгрыш.', true); }
  }
  function unit() {
    const a = new Uint32Array(2); crypto.getRandomValues(a);
    return ((a[0] >>> 5) * 67108864 + (a[1] >>> 6)) / 9007199254740992;
  }
  function drawWheel(parts) {
    const canvas = $('cinema-wheel'), ctx = canvas.getContext('2d');
    const size = canvas.width, c = size / 2, radius = c - 12;
    ctx.clearRect(0,0,size,size);
    for (const part of parts) {
      const index = pool.films.findIndex(f => f.id === part.id);
      const a = part.start * Math.PI * 2 - Math.PI / 2;
      const b = part.end * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();ctx.moveTo(c,c);ctx.arc(c,c,radius,a,b);ctx.closePath();
      ctx.fillStyle = palette[index % palette.length];ctx.fill();
      ctx.strokeStyle = '#d2ac7666';ctx.lineWidth = 2;ctx.stroke();
      if (part.end - part.start < .018) continue;
      const mid = (a+b)/2, title = films.get(part.id).title;
      ctx.save();ctx.translate(c,c);ctx.rotate(mid);
      ctx.textAlign = 'right';ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff2df';ctx.font = '500 26px system-ui, sans-serif';
      ctx.shadowColor = '#000';ctx.shadowBlur = 3;
      const short = title.length > 25 ? title.slice(0,24) + '…' : title;
      ctx.fillText(short,radius-32,0,radius*.7);ctx.restore();
    }
    ctx.beginPath();ctx.arc(c,c,radius,0,Math.PI*2);ctx.strokeStyle='#c9a16c';ctx.lineWidth=7;ctx.stroke();
    canvas.setAttribute('aria-label', parts.length === 1 ? 'Победитель: '+films.get(parts[0].id).title : 'Колесо выбывания: '+parts.length+' фильмов. Размер сектора соответствует шансу выбывания, указанному в таблице.');
  }
  function renderTable(parts) {
    const partMap = new Map(parts.map(s => [s.id,s]));
    const recordMap = new Map(state.films.map(f => [f.id,f]));
    const roundMap = new Map(state.history.map((h,i) => [h.id,i+1]));
    const order = [...pool.films], sort = $('film-sort').value;
    if (sort === 'title') order.sort((a,b) => a.title.localeCompare(b.title,'ru'));
    if (sort === 'votes') order.sort((a,b) => recordMap.get(b.id).votes-recordMap.get(a.id).votes);
    if (sort === 'risk') order.sort((a,b) => (partMap.get(b.id)?.probability ?? -1)-(partMap.get(a.id)?.probability ?? -1));
    const locked = !host || spinning || state.history.length > 0;
    $('film-rows').innerHTML = order.map(f => {
      const r = recordMap.get(f.id), p = partMap.get(f.id), winner = p && parts.length === 1;
      const effectiveWeight = state.mode === 'votes' ? 1/(r.votes+1) : r.coefficient;
      const status = winner ? 'Сегодня смотрим' : p ? 'Участвует' : 'Выбыл · тур '+roundMap.get(f.id);
      return `<tr data-film="${f.id}" class="${winner?'film-winner':p?'':'film-eliminated'}"><td><div class="film-info"><img src="${escape(f.poster)}" width="${f.width}" height="${f.height}" alt="Обложка: ${escape(f.title)}" loading="lazy"><div><strong class="film-title">${escape(f.title)}</strong><span class="film-year">${f.year}</span></div></div></td><td><input data-field="votes" data-id="${f.id}" type="number" min="0" max="1000000" step="1" value="${r.votes}" aria-label="Голоса: ${escape(f.title)}" ${locked||state.mode!=='votes'?'disabled':''}></td><td>${state.mode==='manual'?`<input data-field="coefficient" data-id="${f.id}" type="number" min="0.000001" max="1000000" step="any" value="${r.coefficient}" aria-label="Коэффициент: ${escape(f.title)}" ${locked?'disabled':''}>`:`<span class="computed-weight">${weightText(effectiveWeight)}</span>`}</td><td>${p&&!winner?`<span class="risk-value">${percent(p.probability)}</span><span class="risk-track" aria-hidden="true"><i style="width:${p.probability*100}%"></i></span>`:'<span class="risk-value">—</span>'}</td><td><span class="film-status">${status}</span></td></tr>`;
    }).join('');
  }
  function render() {
    const parts = core.segments(state), last = state.history.at(-1), winner = parts.length === 1;
    $('host-tools').hidden = !host;
    $('host-toggle').setAttribute('aria-pressed',String(host));
    $('host-toggle').textContent = host ? 'Выключить режим ведущего' : 'Включить режим ведущего';
    $('host-toggle').disabled = spinning;
    $('weight-mode').value = state.mode;
    $('weight-mode').disabled = spinning || state.history.length>0;
    $('draw-lock').hidden = state.history.length===0;
    $('mode-help').textContent = state.mode==='votes'
      ? 'Впиши число голосов напротив каждого фильма. При 0 голосов вес равен 1, при 4 — 0,2. Чем меньше вес, тем меньше сектор и риск выбывания.'
      : 'Впиши вес больше нуля. Вес 2 означает вдвое больший риск выбывания, чем вес 1. Проценты автоматически учитывают все оставшиеся фильмы.';
    $('spin-wheel').disabled = !host || spinning || winner;
    $('spin-wheel').textContent = winner ? 'Фильм выбран' : spinning ? 'Колесо вращается…' : 'Крутить колесо';
    $('undo-draw').disabled = !host || spinning || !state.history.length;
    $('restart-draw').disabled = !host || spinning || !state.history.length;
    $('import-draw').disabled = spinning;
    $('export-draw').disabled = spinning;
    $('round-counter').textContent = `Осталось ${parts.length} из ${pool.films.length} · выбыло ${state.history.length}`;
    $('spin-hint').textContent = winner ? 'Последний оставшийся фильм победил.' : !host ? 'Включите режим ведущего, чтобы настроить и запустить розыгрыш.' : 'Выпадет и выбывает один фильм. После вращения можно запустить следующий тур.';
    const result = $('draw-result');result.classList.toggle('winner',winner);
    if (winner) {
      const f=films.get(parts[0].id);
      result.innerHTML=`<img src="${escape(f.poster)}" alt="Обложка победителя: ${escape(f.title)}"><p>Сегодня смотрим<br>${escape(f.title)}</p><span>${f.year} · последний оставшийся фильм</span>`;
    } else if (last) {
      result.innerHTML=`<p>Выбывает<br>${escape(films.get(last.id).title)}</p><span>Тур ${state.history.length} · шанс выбывания был ${percent(last.probability)}</span>`;
    } else {
      result.innerHTML='<p>Кого пощадит колесо?</p><span>'+(host?'Настрой голоса или коэффициенты и запускай первый тур.':'Включите режим ведущего и настройте голоса.')+'</span>';
    }
    $('history-count').textContent = state.history.length ? `Проведено туров: ${state.history.length}` : 'Розыгрыш ещё не начат';
    $('draw-history').innerHTML = state.history.map(h=>`<li><strong>${escape(films.get(h.id).title)}</strong><small>Шанс выбывания в этом туре: ${percent(h.probability)}</small></li>`).join('');
    renderTable(parts);drawWheel(parts);
  }
  $('host-toggle').addEventListener('click',()=>{if(spinning)return;host=!host;render();});
  $('film-sort').addEventListener('change',()=>{if(!spinning)renderTable(core.segments(state));});
  $('weight-mode').addEventListener('change',()=>{
    if(!host||spinning||state.history.length)return;
    state.mode=$('weight-mode').value;persist();render();message('Способ расчёта обновлён. Проверьте проценты перед вращением.');
  });
  $('film-rows').addEventListener('change',e=>{
    const input=e.target;
    if(!input.matches('input[data-field]')||!host||spinning||state.history.length)return;
    const next=JSON.parse(JSON.stringify(state)), row=next.films.find(f=>f.id===input.dataset.id);
    row[input.dataset.field]=input.value.trim()===''?NaN:Number(input.value);
    try {state=core.validate(next,pool);persist();render();if(storageAvailable)message('Настройки сохранены. Проценты пересчитаны.');}
    catch(error){message(error.message,true);render();}
  });
  $('spin-wheel').addEventListener('click',()=>{
    if(!host||spinning)return;
    const parts=core.segments(state);if(parts.length<2)return;
    let selected, nextRotation;
    try {selected=core.choose(parts,unit());nextRotation=core.rotationFor(selected,rotation,unit());}
    catch(error){message('Не удалось получить случайное число. Попробуйте ещё раз.',true);return;}
    spinning=true;
    // Commit the outcome before animation: reloading cannot reroll this round.
    state.history.push({id:selected.id,probability:selected.probability,time:new Date().toISOString()});persist();
    $('spin-wheel').disabled=true;$('spin-wheel').textContent='Колесо вращается…';
    $('undo-draw').disabled=true;$('restart-draw').disabled=true;$('weight-mode').disabled=true;
    $('host-toggle').disabled=true;$('import-draw').disabled=true;$('export-draw').disabled=true;
    $('film-rows').querySelectorAll('input').forEach(input=>input.disabled=true);
    $('draw-result').innerHTML='<p>Колесо решает…</p><span>В этом туре выбывает один фильм.</span>';
    const canvas=$('cinema-wheel');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration=reduced?120:6200;
    canvas.style.transition=`transform ${duration}ms cubic-bezier(.12,.78,.15,1)`;
    rotation=nextRotation;canvas.style.transform=`rotate(${rotation}deg)`;
    let done=false;
    const finish=()=>{
      if(done)return;done=true;canvas.removeEventListener('transitionend',finish);
      $('draw-result').innerHTML=`<p>Выбывает<br>${escape(films.get(selected.id).title)}</p><span>Шанс выбывания был ${percent(selected.probability)}</span>`;
      setTimeout(()=>{
        spinning=false;canvas.style.transition='none';rotation=0;canvas.style.transform='rotate(0deg)';
        render();if(storageAvailable)message('Результат сохранён.');
      },reduced?0:1000);
    };
    canvas.addEventListener('transitionend',finish,{once:true});setTimeout(finish,duration+100);
  });
  $('undo-draw').addEventListener('click',()=>{if(!host||spinning||!state.history.length)return;state.history.pop();persist();render();message('Последнее выбывание отменено.');});
  $('restart-draw').addEventListener('click',()=>{
    if(!host||spinning||!state.history.length)return;
    if(!confirm('Вернуть все фильмы в розыгрыш? Голоса и коэффициенты сохранятся.'))return;
    state.history=[];persist();render();message('Все фильмы снова участвуют. Голоса и коэффициенты сохранены.');
  });
  $('export-draw').addEventListener('click',()=>{
    if(!host||spinning)return;
    const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}), href=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=href;a.download='black-hand-cinema-'+new Date().toISOString().slice(0,10)+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(href),1000);message('Розыгрыш экспортирован: настройки и уже выпавшие фильмы.');
  });
  $('import-draw').addEventListener('click',()=>{if(host&&!spinning)$('import-file').click();});
  $('import-file').addEventListener('change',async e=>{
    const file=e.target.files[0];if(!file||!host||spinning)return;
    try {
      if(file.size>65536)throw Error('Файл слишком большой. Нужен JSON, экспортированный из кинозала.');
      const next=core.validate(JSON.parse(await file.text()),pool);
      if(spinning)return;
      state=next;rotation=0;$('cinema-wheel').style.transform='rotate(0deg)';persist();render();message('Настройки и результат розыгрыша восстановлены из файла.');
    }catch(error){message(error instanceof SyntaxError?'Не удалось прочитать JSON. Текущий розыгрыш сохранён.':error.message,true);}
    finally{e.target.value='';}
  });
  render();if(loadingMessage)message(loadingMessage,true);
})();
