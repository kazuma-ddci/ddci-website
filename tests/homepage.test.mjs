import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {JSDOM,VirtualConsole} from 'jsdom';

const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
const script=await readFile(new URL('../public/homepage.js',import.meta.url),'utf8');
const css=await readFile(new URL('../public/homepage.css',import.meta.url),'utf8');
const contactCss=await readFile(new URL('../public/contact.css',import.meta.url),'utf8');

for(const [reduced,width] of [[false,700],[false,280],[true,400]]){
  test(`homepage navigation and animation lifecycle: reduced=${reduced}, field=${width}`,t=>{
    const callbacks=new Map(),observers=[],errors=[];let id=0,clock=0;
    const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
    const dom=new JSDOM(html,{url:'https://ddci-inc.co.jp/',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
    t.after(()=>dom.window.close());
    const w=dom.window,d=w.document;
    const style=d.createElement('style');style.textContent=css+'\n'+contactCss;d.head.append(style);
    w.matchMedia=()=>({matches:reduced,addEventListener(){}});
    w.requestAnimationFrame=cb=>{callbacks.set(++id,cb);return id;};w.cancelAnimationFrame=id=>callbacks.delete(id);
    w.HTMLElement.prototype.getBoundingClientRect=()=>({width,height:320});
    w.HTMLElement.prototype.scrollIntoView=function(){this.dataset.scrolled='true';};
    w.IntersectionObserver=class{constructor(cb){this.cb=cb;this.targets=[];observers.push(this);}observe(n){this.targets.push(n);}disconnect(){}};
    w.eval(script);
    assert.deepEqual(errors,[]);
    const ids=[...d.querySelectorAll('[id]')].map(n=>n.id);assert.equal(ids.length,new Set(ids).size);
    assert.equal(d.querySelectorAll('h1').length,1);
    assert.equal(d.querySelectorAll('main').length,1);
    d.querySelector('.skip-link').click();assert.equal(d.activeElement,d.querySelector('main'));
    assert.equal(d.querySelector('h1').textContent,'日々の仕事を、もっとスムーズに。');
    assert.equal(d.querySelectorAll('.service-capabilities li').length,20);
    assert.equal(d.querySelectorAll('.service-visual').length,4);
    assert.equal(d.querySelectorAll('.thread-motion button,.process-visual button,#service-motion-pause').length,0);
    assert.equal(w.getComputedStyle(d.querySelector('.thread-symbol')).width,'44px');
    assert.equal(w.getComputedStyle(d.querySelector('.thread-wordmark')).width,'126px');
    assert.equal(w.getComputedStyle(d.querySelector('.manifesto h2 em')).color,'rgb(163, 12, 41)');
    assert.equal(w.getComputedStyle(d.querySelector('.philosophy-link')).color,'rgb(255, 250, 245)');
    assert.equal(d.querySelector('.thread-stage').style.transform,`scale(${Math.max(1,Math.min(1.65,width/400))})`);
    if(reduced)assert.equal(w.getComputedStyle(d.querySelector('.voice-bars i')).animation,'none');
    else assert.match(w.getComputedStyle(d.querySelector('.voice-bars i')).animation,/wave .*infinite/);
    assert.match(w.getComputedStyle(d.querySelector('.service .signal')).animation,/packetMove/);

    d.querySelector('.thread-menu').click();assert.equal(d.querySelector('.thread-navigation').hidden,false);
    d.querySelector('.thread-navigation a[href="#process"]').click();
    assert.equal(d.querySelector('#process').dataset.scrolled,'true');assert.equal(d.querySelector('.thread-navigation').hidden,true);
    d.querySelector('[data-solution="sales"]').click();assert.match(d.querySelector('#after-title').textContent,/次の担当者/);
    assert.equal(d.querySelector('[data-solution="sales"]').tabIndex,0);
    assert.equal(d.querySelector('[data-solution="customer"]').tabIndex,-1);
    assert.equal(d.querySelector('.before .comparison-label-title').textContent,'改善前の困りごと');
    assert.equal(d.querySelector('.after .comparison-label-title').textContent,'改善後のイメージ');
    const motion=d.getElementById('process-motion'),phase=d.getElementById('process-phase'),person=d.querySelector('.human-character');
    function advance(seconds){for(let n=0;n<seconds*20;n++){clock+=50;const pending=[...callbacks];callbacks.clear();pending.forEach(([,cb])=>cb(clock));}}
    if(reduced){assert.equal(motion.dataset.state,'reduced');assert.equal(person.dataset.expression,'happy');assert.equal(callbacks.size,0);}
    else{
      assert.equal(person.dataset.expression,'worried');advance(9);assert.equal(person.dataset.expression,'happy');assert.match(phase.textContent,/03/);
      advance(5.5);assert.equal(person.dataset.expression,'worried');assert.match(phase.textContent,/01/);
      advance(9);assert.equal(person.dataset.expression,'happy');
      const observer=observers.find(o=>o.targets.includes(motion));observer.cb([{target:motion,isIntersecting:false}]);
      assert.equal(motion.dataset.state,'paused');assert.equal(w.getComputedStyle(d.querySelector('.voice-bars i')).animationPlayState,'paused');
      observer.cb([{target:motion,isIntersecting:true}]);assert.equal(motion.dataset.state,'playing');
    }
    w.dispatchEvent(new w.PageTransitionEvent('pagehide'));assert.equal(callbacks.size,0);
    w.dispatchEvent(new w.PageTransitionEvent('pageshow',{persisted:true}));
    assert.equal(callbacks.size,reduced?0:2,'Returning from another page resumes both animation loops');
    w.dispatchEvent(new w.PageTransitionEvent('pagehide'));assert.equal(callbacks.size,0);
    assert.deepEqual(errors,[]);
  });
}

test('public homepage has real form integration and resolvable local assets',async()=>{
  const dom=new JSDOM(html,{url:'https://ddci-inc.co.jp/'});const d=dom.window.document;
  const form=d.querySelector('#contact-form');
  assert.equal(form.getAttribute('action'),'/api/contact');assert.equal(form.method,'post');
  assert.ok(form.querySelector('#contact-verification'));assert.ok(form.querySelector('#contact-retry'));
  assert.equal(form.querySelector('[type=submit]').disabled,true);
  assert.equal(d.querySelector('#form-status').tabIndex,-1);
  assert.equal(d.querySelector('#contact .email').href,'mailto:contact@ddci-inc.co.jp');
  assert.ok(!/確認用の画面|送信されません|openai|Tweak|info@ddci/.test(html+script));
  assert.ok(!/data:image|<iframe/.test(html));
  assert.match(d.querySelector('.manifesto p').textContent,/本当に必要な改善を見極めます/);
  for(const a of d.querySelectorAll('a[href^="#"]'))assert.ok(d.getElementById(a.hash.slice(1)),a.href);
  for(const node of d.querySelectorAll('[src],link[href]')){
    const path=node.getAttribute('src')||node.getAttribute('href');
    if(path.startsWith('/'))await access(new URL('../public'+path.split('?')[0],import.meta.url));
  }
  dom.window.close();
});
