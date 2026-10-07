const menu = document.querySelector('.menu'), nav = document.getElementById('nav');
function setMenuOpen(open, restoreFocus = false) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.textContent = open ? '閉じる' : 'MENU';
  if (restoreFocus) menu.focus();
}
menu.addEventListener('click', () => setMenuOpen(!nav.classList.contains('open')));
nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenuOpen(false)));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    event.preventDefault();
    setMenuOpen(false, true);
  }
});
document.addEventListener('click', event => {
  if (!nav.contains(event.target) && !menu.contains(event.target)) setMenuOpen(false);
});
const solutions={customer:{before:'情報があちこちに。\n確認だけで時間が過ぎる。',bc:'LINEのやりとり、表計算のリスト、担当者のメモ。案件の状況が一度に把握できない。',after:'顧客と案件の情報を、\n同じ場所で確認できる。',ac:'顧客・対応履歴・次のアクションを一元管理。入力の重複を減らし、チームで状況を共有する。',flow:['問い合わせ','顧客・案件管理','次の対応']},sales:{before:'担当が変わるたびに、\n説明をやり直している。',bc:'商談の経緯やお客様との約束が引き継がれず、確認の往復や対応漏れが起きている。',after:'必要な情報が、\n次の担当者へ届く。',ac:'各工程の担当範囲と引き継ぎ条件を明確に。申し送りの記録・通知を整え、チームの連携を支える。',flow:['商談・記録','申し送り・通知','導入・フォロー']},ai:{before:'会議が終わっても、\nまとめ作業が残っている。',bc:'メモの整理や資料の下書きに時間がかかり、決めたことの実行が後回しになる。',after:'話した内容を、\n次に使える情報へ。',ac:'会議の記録から要点やタスク、資料の下書きを整理。人が確認して、実務につなげる流れをつくる。',flow:['会話・メモ','AIで整理','人が確認・活用']}};
const tabs=[...document.querySelectorAll('[data-solution]')];function selectSolution(button){const d=solutions[button.dataset.solution];tabs.forEach(t=>{t.setAttribute('aria-selected',String(t===button));t.tabIndex=t===button?0:-1});document.getElementById('solution-panel').setAttribute('aria-labelledby',button.id);for(const [id,key]of [['before-title','before'],['before-copy','bc'],['after-title','after'],['after-copy','ac']])document.getElementById(id).textContent=d[key];const flow=document.getElementById('solution-flow');flow.replaceChildren();d.flow.forEach((label,i)=>{if(i){const b=document.createElement('b');b.textContent='→';flow.append(b)}const s=document.createElement('span');s.textContent=label;flow.append(s)})}tabs.forEach((t,i)=>{t.tabIndex=i? -1:0;t.addEventListener('click',()=>selectSolution(t));t.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();let k=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;selectSolution(tabs[k]);tabs[k].focus()})});
document.getElementById('year').textContent=new Date().getFullYear();
const motion=document.getElementById('motion'),pause=document.getElementById('motion-pause');let elapsed=0,last=performance.now(),isPaused=false;const reduced=matchMedia('(prefers-reduced-motion: reduce)');pause.addEventListener('click',()=>{isPaused=!isPaused;motion.classList.toggle('paused',isPaused);pause.setAttribute('aria-pressed',String(isPaused));pause.setAttribute('aria-label',isPaused?'アニメーションを再生':'アニメーションを一時停止');pause.textContent=isPaused?'▶':'Ⅱ'});function tick(now){if(!isPaused&&!reduced.matches)elapsed+=(now-last);last=now;const t=elapsed%12000;document.getElementById('motion-phase').textContent=reduced.matches?'話す → 整える → つくる':t<4200?'01 — 話す':t<7800?'02 — 整える':'03 — つくる';requestAnimationFrame(tick)}requestAnimationFrame(tick);if('IntersectionObserver' in window&&!reduced.matches){const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.remove('pending');observer.unobserve(e.target)}}),{threshold:.08});document.querySelectorAll('.service,.wide-head,.manifesto,.about-message,.steps li').forEach(el=>{el.classList.add('reveal','pending');observer.observe(el)})}
const serviceGrid=document.getElementById('service-motion-grid'),servicePause=document.getElementById('service-motion-pause');if(serviceGrid&&servicePause){servicePause.addEventListener('click',()=>{const paused=serviceGrid.classList.toggle('motion-paused');servicePause.setAttribute('aria-pressed',String(paused));servicePause.textContent=paused?'動きを再生':'動きを止める'});if('IntersectionObserver'in window){const visibility=new IntersectionObserver(entries=>entries.forEach(e=>e.target.classList.toggle('motion-offscreen',!e.isIntersecting)),{threshold:0});serviceGrid.querySelectorAll('.service').forEach(card=>visibility.observe(card))}}
