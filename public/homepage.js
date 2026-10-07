
(() => {
  const root = document.getElementById('ddci-site');
  const page = root.querySelector('.thread-page');
  const field = root.querySelector('.thread-field');
  const svg = root.querySelector('.thread-drawing');
  const strandGroup = root.querySelector('.thread-strands');
  const pulseGroup = root.querySelector('.thread-pulses');
  const phases = Array.from(root.querySelectorAll('[data-stage]'));
  const character=root.querySelector('.human-character');
  const head=root.querySelector('.human-head');
  const leftArm=root.querySelector('.human-arm-left');
  const rightArm=root.querySelector('.human-arm-right');
  const brows=Array.from(root.querySelectorAll('.human-brow'));
  const tasks=Array.from(root.querySelectorAll('.human-task'));
  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery?.matches ?? false;
  const settings = {duration:6,thickness:1.55};
  let visible = true;
  let elapsed = reduced ? 20 : 0;
  let lastTime = null;
  let frameId = null;
  let width = 400;
  let height = 320;
  let currentStage = -1;
  const N = 160;
  const ns='http://www.w3.org/2000/svg';
  const colors=['#c5a194','#d58e91','#bc1030'];
  const paths=[];
  const pulses=[];
  function element(tag, attrs, parent) {
    const node=document.createElementNS(ns,tag);
    Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,String(value)));
    parent.append(node);
    return node;
  }
  colors.forEach((color,index)=>{
    const group=element('g',{},strandGroup);
    const halo=element('path',{stroke:'#f7f3ec','stroke-width':4.6,opacity:.86},group);
    const line=element('path',{stroke:color,'stroke-width':settings.thickness},group);
    paths.push({halo,line,index});
    const trail=element('path',{stroke:color,'stroke-width':2.9,opacity:0},pulseGroup);
    const dot=element('circle',{fill:color,r:index===2?2.5:1.9,opacity:0},pulseGroup);
    pulses.push({trail,dot,index});
  });
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{const t=clamp(x);return t*t*t*(t*(t*6-15)+10);};
  const lerp=(a,b,t)=>a+(b-a)*t;
  function point(u, index, progress, clock) {
    const phase=index*.92;
    const envelope=Math.pow(Math.sin(Math.PI*u),1.25);
    const amount=1-ease(clamp((progress-.04*u)/.96));
    const breathing=Math.sin(clock*.55+index)*.035*amount;
    const cleanX=width*.73+(index-1)*4+3*Math.sin(u*Math.PI*2);
    const cleanY=47+u*229;
    const knotX=width*(.43+.14*u)+Math.min(54,width*.155)*envelope*(Math.sin(u*Math.PI*6+phase+breathing)+.25*Math.sin(u*Math.PI*14-phase*.6));
    const knotY=101+(index-1)*4+36*envelope*(Math.sin(u*Math.PI*8+phase*.85)+.24*Math.sin(u*Math.PI*16-phase));
    return [lerp(cleanX,knotX,amount),lerp(cleanY,knotY,amount)];
  }
  function spline(points) {
    if (points.length<2) return '';
    const f=v=>v.toFixed(2);
    let d=`M${f(points[0][0])},${f(points[0][1])}`;
    for(let i=0;i<points.length-1;i++){
      const p0=points[Math.max(0,i-1)],p1=points[i],p2=points[i+1],p3=points[Math.min(points.length-1,i+2)];
      d+=`C${f(p1[0]+(p2[0]-p0[0])/6)},${f(p1[1]+(p2[1]-p0[1])/6)} ${f(p2[0]-(p3[0]-p1[0])/6)},${f(p2[1]-(p3[1]-p1[1])/6)} ${f(p2[0])},${f(p2[1])}`;
    }
    return d;
  }
  function draw() {
    const cycle=settings.duration+7.8;
    const time=reduced?cycle-1.5:elapsed%cycle;
    const progress=reduced?1:clamp((time-1.25)/settings.duration);
    const organized=ease(progress);
    const calm=ease((progress-.25)/.65);
    const fadeIn=elapsed<cycle?1:ease(time/.55);
    const fadeOut=1-ease((time-(cycle-.65))/.65);
    field.style.opacity=String(reduced?1:fadeIn*fadeOut);
    character.dataset.expression=calm>.7?'happy':'worried';
    const active=progress<=.12?0:progress<.985?1:2;
    if(active!==currentStage){phases.forEach((node,i)=>node.classList.toggle('is-current',i===active));currentStage=active;}
    field.style.setProperty('--calm',calm.toFixed(4));
    field.style.setProperty('--mess',(1-calm).toFixed(4));
    character.style.left=`${lerp(50,24,organized)}%`;
    character.style.top=`${lerp(175,166,organized)}px`;
    head.style.transform=`rotate(${lerp(9,0,calm)}deg)`;
    leftArm.style.transform=`rotate(${lerp(-148,-18,calm)}deg)`;
    rightArm.style.transform=`rotate(${lerp(32,24,calm)+(reduced?0:Math.sin(time*1.8)*2*calm)}deg)`;
    brows.forEach((brow,i)=>brow.style.transform=`rotate(${(i===0?-1:1)*lerp(22,2,calm)}deg)`);
    const scattered=[{x:.17,y:86,r:-13},{x:.82,y:143,r:11},{x:.19,y:215,r:-8}];
    tasks.forEach((task,index)=>{
      const local=ease((progress-index*.045)/.91);
      const start=scattered[index];
      const drift=reduced?0:Math.sin(time*1.1+index*2)*2*(1-local);
      const x=lerp(width*start.x,width*.73,local)-46;
      const y=lerp(start.y,88+index*67,local)-20+drift;
      task.style.transform=`translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${(start.r*(1-local)).toFixed(2)}deg)`;
      const complete=reduced?1:ease((time-1.25-settings.duration-index*.9)/.65);
      task.querySelector('.task-check').style.opacity=String(complete);
      task.style.borderColor=complete>.7?'#c5787d':'#ded0c1';
      task.dataset.complete=String(complete>.99);
    });
    paths.forEach(({line,halo,index})=>{
      const points=Array.from({length:N+1},(_,n)=>point(n/N,index,progress,time));
      const d=spline(points);
      line.setAttribute('d',d);halo.setAttribute('d',d);
      line.setAttribute('stroke-width',String(settings.thickness*(index===2?1:.75)));
      halo.setAttribute('stroke-width',String(settings.thickness+2.2));
      const pulse=pulses[index];
      const travel=(time*.105+index*.28)%1;
      const opacity=reduced?0:ease((progress-.64)/.36)*ease(travel/.08)*ease((1-travel)/.08);
      const position=point(travel,index,progress,time);
      pulse.dot.setAttribute('cx',position[0].toFixed(2));pulse.dot.setAttribute('cy',position[1].toFixed(2));pulse.dot.setAttribute('opacity',opacity.toFixed(3));
      const tail=Array.from({length:10},(_,n)=>point(Math.max(0,travel-.035+n*.035/9),index,progress,time));
      pulse.trail.setAttribute('d',spline(tail));pulse.trail.setAttribute('opacity',(opacity*.38).toFixed(3));
    });
  }
  function resize() {
    const bounds=field.getBoundingClientRect();
    const available=Math.max(250,bounds.width||400);
    const scale=Math.max(1,Math.min(1.65,available/400));
    width=available/scale;height=320;
    const stage=field.querySelector('.thread-stage');
    field.style.height=(height*scale)+'px';
    stage.style.width=width+'px';stage.style.height=height+'px';
    stage.style.transform='scale('+scale+')';
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    draw();
  }
  function frame(now) {
    frameId=null;
    if(!root.isConnected||reduced||!visible||document.hidden){lastTime=null;return;}
    if(lastTime!==null)elapsed+=Math.min(.08,(now-lastTime)/1000);
    lastTime=now;draw();frameId=requestAnimationFrame(frame);
  }
  function schedule() {
    if(frameId!==null){cancelAnimationFrame(frameId);frameId=null;}
    lastTime=null;
    if(!reduced&&visible&&!document.hidden)frameId=requestAnimationFrame(frame);
  }
  const menu=root.querySelector('.thread-menu');
  const nav=root.querySelector('.thread-navigation');
  function closeMenu(){nav.hidden=true;menu.setAttribute('aria-expanded','false');}
  menu.addEventListener('click',()=>{nav.hidden=!nav.hidden;menu.setAttribute('aria-expanded',String(!nav.hidden));});
  page.addEventListener('keydown',event=>{if(event.key==='Escape'&&!nav.hidden){closeMenu();menu.focus();}});
  page.addEventListener('click',event=>{if(!menu.contains(event.target)&&!nav.contains(event.target))closeMenu();});
  document.addEventListener('visibilitychange',schedule);
  let resizeObserver=null;
  let intersectionObserver=null;
  if(globalThis.ResizeObserver){resizeObserver=new ResizeObserver(resize);resizeObserver.observe(field);}
  else window.addEventListener('resize',resize);
  if(globalThis.IntersectionObserver){intersectionObserver=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;schedule();},{threshold:.2});intersectionObserver.observe(field);}
  motionQuery?.addEventListener?.('change',event=>{reduced=event.matches;elapsed=0;draw();schedule();});
  window.addEventListener('pagehide',()=>{if(frameId!==null)cancelAnimationFrame(frameId);frameId=null;resizeObserver?.disconnect();intersectionObserver?.disconnect();});
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return;
    visible=true;resizeObserver?.observe(field);intersectionObserver?.observe(field);resize();schedule();
  });
  resize();schedule();
})();

(() => {
  const root=document.getElementById('ddci-site');
  const byId=id=>root.querySelector(`[id="${id}"]`);
  const year=byId('year');if(year)year.textContent=new Date().getFullYear();
  const solutions={customer:{before:'情報があちこちに。\n確認だけで時間が過ぎる。',bc:'LINEのやりとり、表計算のリスト、担当者のメモ。案件の状況が一度に把握できない。',after:'顧客と案件の情報を、\n同じ場所で確認できる。',ac:'顧客・対応履歴・次のアクションを一元管理。入力の重複を減らし、チームで状況を共有する。',flow:['問い合わせ','顧客・案件管理','次の対応']},sales:{before:'担当が変わるたびに、\n説明をやり直している。',bc:'商談の経緯やお客様との約束が引き継がれず、確認の往復や対応漏れが起きている。',after:'必要な情報が、\n次の担当者へ届く。',ac:'各工程の担当範囲と引き継ぎ条件を明確に。申し送りの記録・通知を整え、チームの連携を支える。',flow:['商談・記録','申し送り・通知','導入・フォロー']},ai:{before:'会議が終わっても、\nまとめ作業が残っている。',bc:'メモの整理や資料の下書きに時間がかかり、決めたことの実行が後回しになる。',after:'話した内容を、\n次に使える情報へ。',ac:'会議の記録から要点やタスク、資料の下書きを整理。人が確認して、実務につなげる流れをつくる。',flow:['会話・メモ','AIで整理','人が確認・活用']}};
const tabs=[...root.querySelectorAll('[data-solution]')];function selectSolution(button){const d=solutions[button.dataset.solution];tabs.forEach(t=>{t.setAttribute('aria-selected',String(t===button));t.tabIndex=t===button?0:-1});byId('solution-panel').setAttribute('aria-labelledby',button.id);for(const [id,key]of [['before-title','before'],['before-copy','bc'],['after-title','after'],['after-copy','ac']])byId(id).textContent=d[key];const flow=byId('solution-flow');flow.replaceChildren();d.flow.forEach((label,i)=>{if(i){const b=document.createElement('b');b.textContent='→';flow.append(b)}const s=document.createElement('span');s.textContent=label;flow.append(s)})}tabs.forEach((t,i)=>{t.tabIndex=i?-1:0;t.addEventListener('click',()=>selectSolution(t));t.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();let k=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;selectSolution(tabs[k]);tabs[k].focus()})});

  const menu=root.querySelector('.thread-menu');
  const nav=root.querySelector('.thread-navigation');
  root.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',event=>{
    const target=byId(link.getAttribute('href').slice(1));
    if(!target)return;event.preventDefault();nav.hidden=true;menu.setAttribute('aria-expanded','false');target.scrollIntoView({behavior:'auto',block:'start'});
    if(link.classList.contains('skip-link'))target.focus({preventScroll:true});
  }));
  const motion=byId('process-motion');
  const phase=byId('process-phase');
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const serviceGrid=byId('service-motion-grid');
  let elapsed=0;
  let last=null;
  let frame=null;
  let inView=true;
  function paint(){
    const progress=elapsed%12000;
    phase.textContent=reduced?.matches?'話す → 整える → つくる':progress<4200?'01 — 話す':progress<7800?'02 — 整える':'03 — つくる';
  }
  function tick(now){
    frame=null;
    if(!root.isConnected||motion.dataset.state!=='playing'){last=null;return;}
    if(last!==null)elapsed+=now-last;
    last=now;
    paint();frame=requestAnimationFrame(tick);
  }
  function syncPlayback(){
    motion.dataset.state=reduced?.matches?'reduced':inView&&!document.hidden?'playing':'paused';
    serviceGrid.classList.toggle('motion-hidden',document.hidden);
    if(motion.dataset.state==='playing'){
      if(frame===null){last=null;frame=requestAnimationFrame(tick);}
    }else{
      if(frame!==null)cancelAnimationFrame(frame);
      frame=null;last=null;
    }
    paint();
  }
  let observer=null;
  if(globalThis.IntersectionObserver){
    observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(entry.target===motion)inView=entry.isIntersecting;
        else entry.target.classList.toggle('motion-offscreen',!entry.isIntersecting);
      }
      syncPlayback();
    },{threshold:0});
    observer.observe(motion);
    root.querySelectorAll('.service').forEach(card=>observer.observe(card));
  }
  document.addEventListener('visibilitychange',syncPlayback);
  reduced?.addEventListener?.('change',()=>{elapsed=0;syncPlayback();});
  syncPlayback();
  window.addEventListener('pagehide',()=>{if(frame!==null)cancelAnimationFrame(frame);frame=null;last=null;observer?.disconnect();});
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return;
    inView=true;observer?.observe(motion);root.querySelectorAll('.service').forEach(card=>observer?.observe(card));syncPlayback();
  });
  
})();
