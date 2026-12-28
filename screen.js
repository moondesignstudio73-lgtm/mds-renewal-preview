(() => {
  'use strict';
  const root=document.documentElement, doc=document, find=(s,p=doc)=>p.querySelector(s), all=(s,p=doc)=>[...p.querySelectorAll(s)];
  const lang=()=>root.lang==='en', tr=(a,b)=>lang()?b:a;
  const sections = new Map(all('[data-path]').map(el=>[el.dataset.path,el]));
  const live=matchMedia('(prefers-reduced-motion: reduce)'), low=()=>live.matches||root.classList.contains('calm');
  const motion=new WeakMap();
  function show(el,shift=6) {
    if(!el || !el.animate || low() || el.hidden)return;
    motion.get(el)?.cancel();
    motion.set(el,el.animate([{opacity:.62,transform:'translateY('+shift+'px)'},{opacity:1,transform:'none'}],{duration:300,easing:'cubic-bezier(.22,.7,.16,1)'}));
  }
  function pause(el=doc){for(const v of all('video',el))if(!v.paused)v.pause()}
  const reader=find('#reading'), fixed=matchMedia('(max-width:850px) and (min-height:551px)');
  const viewport=()=>fixed.matches?reader:window;
  const depth=()=>fixed.matches?reader.scrollTop:window.scrollY;
  const move=(...args)=>viewport().scrollTo(...args);
  function fit(){
    root.style.setProperty('--navHeight',getComputedStyle(find('#mast')).position==='fixed'?find('#mast').offsetHeight+'px':'0px');
  }
  const nr=(n,count)=>(n+count)%count;
  const pressed=(el,on)=>el.setAttribute('aria-pressed',on?'true':'false');
  const pad=n=>String(n).padStart(2,'0');
  const translate=(p=doc)=>{
    for(const el of all('[data-ko][data-en]',p))if(el.dataset.ko && el.dataset.en)el.textContent=el.dataset[lang()?'en':'ko'];
    for(const el of all('[data-aria-en],[data-alt-en]',p)){
      const name=el.dataset.ariaEn?'aria-label':'alt';
      if(!el.hasAttribute('data-previous'))el.dataset.previous=el.getAttribute(name)||'';
      el.setAttribute(name,lang()?el.dataset.ariaEn||el.dataset.altEn:el.dataset.previous);
    }
  };
  const active=()=>find('[data-path]:not([hidden])');
  let current='',focusTarget=null,back=false,intent='',part=-1,clicked=null;
  const returns=new Map(), pages=new Map();
  let seq=0,entry;
  function capture(el){
    const pos={el:el||returns.get(entry)?.el||null,y:depth()};
    returns.set(entry,pos);
    pages.set(current,pos);
  }
  function stamp(){
    if(!history.state?.preview){
      try{history.replaceState({preview:++seq},'')}catch{}
    }
    entry=history.state?.preview||('path '+location.hash);
    if(typeof entry==='number')seq=Math.max(entry,seq);
  }
  const tocs=all('.toc'), small=matchMedia('(max-width:850px)');
  function toc(el,open) {
    const b=find('button',el);b.setAttribute('aria-expanded',String(open));
    find('span:last-child',b).textContent=open?'−':'+';
    find('nav',el).hidden=!open;
  }
  for(const el of tocs) {
    const opener=find('button',el);
    opener.onclick=()=>toc(el,find('nav',el).hidden);
    el.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!find('nav',el).hidden){
        event.preventDefault();toc(el,false);opener.focus({preventScroll:true});
      }
    });
    toc(el,!small.matches);
  }
  // Keep the tracker and chapter offset on the same baseline.
  function offset(p){
    const top = getComputedStyle(find('#mast')).position==='fixed'?find('#mast').offsetHeight:0;
    return top + (small.matches ? find('.toggle-toc',p).offsetHeight+18 : 16);
  }
  let watch=0;
  function mark(){
    watch=0;
    const p=active();
    if(!p?.classList.contains('story'))return;
    const nodes=all('[data-part]',p),y=offset(p)+6;
    let k=nodes.filter(x=>x.getBoundingClientRect().top<=y).length-1;
    if((fixed.matches ? depth()+reader.clientHeight>=reader.scrollHeight-3 : depth()+innerHeight>=doc.documentElement.scrollHeight-3)) k=nodes.length-1;
    k=Math.max(k,0);
    if(k===part)return;
    part=k;
    all('.toc a',p).forEach((a,i)=>i===k?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
  }
  doc.addEventListener('click',e=>{
    if(small.matches&&!e.target.closest('.toc'))for(const el of tocs)toc(el,false);
  });
  doc.addEventListener('focusin',e=>{
    if(!small.matches)return;
    for(const el of tocs)if(!el.contains(e.target))toc(el,false);
  });
  const countJobs=new Map();
  function finishStats() {
    for(const [node,job] of countJobs){cancelAnimationFrame(job);node.textContent=node.dataset.count}
    countJobs.clear();
  }
  function count(node){
    if(node.dataset.seen||low()||doc.hidden)return;
    node.dataset.seen='1';
    const t=performance.now(),n=Number(node.dataset.count);
    const draw=now=>{
      const v=Math.max(0,Math.min(1,(now-t)/620));
      node.textContent=String(Math.round(n*(1-(1-v)**3)));
      if(v<1)countJobs.set(node,requestAnimationFrame(draw));else countJobs.delete(node);
    };
    draw(t);
  }
  if('IntersectionObserver' in window) {
    const obs=new IntersectionObserver(entries=>{
      for(const row of entries)if(row.isIntersecting&&row.target.offsetWidth)count(row.target);
    },{threshold:.3});
    for(const n of all('[data-count]'))obs.observe(n);
  }
  function close(){
    const d=find('dialog[open]');if(d)d.close();
  }
  function align(p,dest){
    const goal=Math.max(0,Math.round(dest.getBoundingClientRect().top+depth()-offset(p)));
    move({top:goal,behavior:'instant'});
  }
  // A shared chapter can be opened before fonts and the viewport settle.
  // A real scroll or focus change always wins over the initial correction.
  function settleChapter(p,dest){
    const key=entry,hash=location.hash,events=['pointerdown','touchstart','wheel','keydown','pagehide','popstate','hashchange'];
    let pending=true;
    function release(){
      pending=false;
      events.forEach(type=>window.removeEventListener(type,release,true));
    }
    events.forEach(type=>window.addEventListener(type,release,{capture:true,passive:true,once:true}));
    function sync(){
      if(!pending || hash!==location.hash || entry!==key || p!==active() || doc.activeElement!==dest){
        release();return;
      }
      fit();align(p,dest);mark();
    }
    const ready=doc.readyState==='complete'?Promise.resolve():new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
    requestAnimationFrame(sync);
    Promise.all([ready,doc.fonts?.ready]).then(()=>{
      if(pending)requestAnimationFrame(()=>requestAnimationFrame(()=>{sync();release()}));
    },release);
  }
  function jump(p,sub,wasBack,stay,first){
    const pos=wasBack?returns.get(entry):(!sub&&stay?pages.get(p.dataset.path):null);
    if(pos){
      move({top:pos.y,behavior:'instant'});
      let el=pos.el;
      if(!el?.isConnected||!el.offsetWidth)el=el?.closest('.toc')?.querySelector('button')||p;
      el.focus({preventScroll:true});
      return;
    }
    if(sub!=null){
      const dest=find('[data-part="'+sub+'"]',p);
      if(dest){dest.focus({preventScroll:true});
        align(p,dest);
        if(first)settleChapter(p,dest);
        else if(!wasBack&&!stay)show(dest,3);
        return}
    }
    move(0,0);p.focus({preventScroll:true});
  }
  const alias={notice:'gallery',news:'gallery',resources:'gallery',recruit:'gallery',members:'member','services/web/tools':'services/web'};
  function route(first=false) {
    let path=location.hash.slice(1)||'home';
    if(Object.hasOwn(alias,path))path=alias[path];
    const subsection=/^(work\/(?:paper-reborn|eobuba-2025))\/([0-4])$/.exec(path);
    if(subsection)path=subsection[1];
    if(!sections.has(path))path='home';
    stamp();
    const pane=sections.get(path),prev=current,wasBack=back&&!intent;
    close();pause();finishStats();part=-1;
    for(const [key,view] of sections)view.hidden=key!==path;
    for(const a of all('#mast a[href^="#"]'))(a.hash==='#'+path.split('/')[0]?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
    for(const el of tocs)if(small.matches)toc(el,false);
    current=path;
    find('.skip').href='#'+path;
    const heading=find('h2,h1',pane);
    doc.title=(path==='home'?'MDS':heading?.innerText?.replace(/\s+/g,' ')||'MDS')+' · '+tr('리뉴얼 검수용','Design preview');
    if(prev&&prev!==path&&!first&&!subsection) show(pane,4);
    const parent=prev.includes('/') && path===prev.split('/')[0];
    fit();
    const restore=wasBack||parent||(path==='home'&&prev&&intent==='#home'&&clicked?.classList.contains('return-home'));
    if(!first||subsection)jump(pane,subsection?.[2],wasBack,restore,first);
    if(first&&!subsection)move(0,0);
    // An event selection leads to a preview, not another empty checklist.
    // Preserve the page entrance on a plain link or a history traversal.
    if(path==='contact' && clicked?.matches('[data-draft],[data-need]') && find('[data-option]:checked')){
      const brief=find('#brief');
      const bottom=fixed.matches ? reader.getBoundingClientRect().bottom : innerHeight;
      if(brief.getBoundingClientRect().bottom>bottom-12){
        brief.tabIndex=-1;
        brief.focus({preventScroll:true});
        brief.closest('.brief').scrollIntoView({behavior:'instant',block:'center'});
      }
    }
    back=false;intent='';clicked=null;mark();
  }
  const onScroll=()=>{
    if(!matchesSize())return;
    if(!watch)watch=requestAnimationFrame(mark);
    if(current&&!intent&&!back){
      capture();
    }
  };
  let mobile=fixed.matches;
  const matchesSize=()=>fixed.matches===mobile;
  fixed.addEventListener?.('change',()=>{
    const saved=returns.get(entry);
    mobile=fixed.matches;
    if(!mobile)reader.scrollTop=0;
    if(saved)move({top:saved.y,behavior:'instant'});
    fit();mark();
  });
  for(const context of [reader,window])context.addEventListener('scroll',e=>{
    if((context===reader)===fixed.matches)onScroll();
  },{passive:true});
  window.addEventListener('popstate',()=>{back=!!history.state?.preview});
  window.addEventListener('hashchange',()=>route());
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  doc.addEventListener('click',e=>{
    if(e.defaultPrevented)return;
    const a=e.target.closest('a[href]');if(!a)return;
    if(!a.getAttribute('href').startsWith('#')){e.preventDefault();return}
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button)return;
    e.preventDefault();
    if(a.classList.contains('skip')){
      const pane=active();
      pane.focus({preventScroll:true});move(0,0);return;
    }
    intent=a.hash;clicked=a;
    const modal=a.closest('dialog');
    capture(modal?focusTarget:a);
    if(a.hasAttribute('data-draft')) {
      for(const b of all('[data-option]'))b.checked=all('.mr-draft input:checked').some(s=>(s.value==='film'?'film-event':s.value)===b.dataset.option);
      draft();
    }else if(a.dataset.need){
      for(const b of all('[data-option]'))b.checked=b.dataset.option===a.dataset.need;draft();
    }
    close();
    if(location.hash===intent){route();return}
    try{history.pushState({preview:++seq},'',intent)}
    catch{location.hash=intent;return}
    route();
  });
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden){pause();finishStats()}});
  window.addEventListener('pagehide',()=>{pause();finishStats()});
  window.addEventListener('resize',()=>{fit();mark()},{passive:true});
  if('ResizeObserver' in window)new ResizeObserver(fit).observe(find('#mast'));
  function placeQuick(){
    const quick=find('#quick'),host=small.matches?find('.dock'):find('.ribbon');
    if(quick.parentElement===host)return;
    const keep=doc.activeElement===quick;
    if(small.matches)host.prepend(quick);else host.append(quick);
    if(keep)quick.focus({preventScroll:true});
    fit();
  }
  placeQuick();
  small.addEventListener?.('change',()=>{placeQuick();tocs.forEach(el=>toc(el,!small.matches));mark()});
  const stop=()=>{if(!low())return;finishStats();for(const anim of doc.getAnimations?.()||[])anim.cancel()};
  live.addEventListener?.('change',stop);
  for(const b of all('button[aria-haspopup="dialog"]')){
    const d=doc.getElementById(b.getAttribute('aria-controls'));
    b.onclick=()=>{
      focusTarget=b;
      if(!d.open)d.showModal();
      show(d);find('[data-close]',d).focus({preventScroll:true});
    };
    find('[data-close]',d).onclick=()=>d.close();
    d.addEventListener('click',e=>{
      const z=d.getBoundingClientRect();
      if(e.target===d&&(e.clientX<z.left||e.clientX>z.right||e.clientY<z.top||e.clientY>z.bottom))d.close();
    });
    d.addEventListener('close',()=>{if(!intent&&doc.activeElement===doc.body)b.focus({preventScroll:true})});
  }
  find('#large').onchange=e=>{root.classList.toggle('large',e.target.checked);fit()};
  find('#motion').onchange=e=>{root.classList.toggle('calm',e.target.checked);stop()};
  find('#contrast').onchange=e=>doc.body.classList.toggle('contrast',e.target.checked);
  let frame=0;
  const frames=all('[data-mr-slide]'),cards=all('[data-caption]'), screen=find('.mr-screen');
  function turn(i,animate=true){
    frame=nr(i,frames.length);
    const target=frames[frame];
    for(const s of frames)s.hidden=s!==target;
    for(const c of cards)c.hidden=c.dataset.caption!==target.dataset.mrSlide;
    find('.mr-feature').dataset.selected=target.dataset.mrSlide;
    const label=pad(frame+1)+' / '+pad(frames.length);
    find('.mr-page').textContent=label;
    find('.mr-announce').textContent=label+' '+cards[frame].innerText;
    if(animate)show(target,5);
  }
  find('.mr-next').onclick=()=>turn(frame+1);
  find('.mr-prev').onclick=()=>turn(frame-1);
  find('.mr-feature').addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    const within=screen.contains(doc.activeElement)||!!doc.activeElement.closest('[data-caption]');
    turn(frame+(e.key==='ArrowLeft'?-1:1));
    if(within)find('a',frames[frame]).focus({preventScroll:true});
  });
  // Suppress only the click belonging to this swipe. A new touch starts clean,
  // even if layout takes longer than a fixed timer or the next tap is fast.
  let swipe,swiped=false;
  screen.addEventListener('pointerdown',e=>{swiped=false;if(e.isPrimary)swipe=[e.clientX,e.clientY,e.pointerId];else swipe=null},{passive:true});
  screen.addEventListener('pointercancel',()=>{swipe=null;swiped=false});
  screen.addEventListener('pointerup',e=>{
    if(!swipe||e.pointerId!==swipe[2])return;
    const dx=e.clientX-swipe[0],dy=e.clientY-swipe[1];swipe=null;
    if(Math.abs(dx)<40||Math.abs(dx)<Math.abs(dy)*1.5)return;
    swiped=true;turn(frame+(dx>0?-1:1));
  });
  screen.addEventListener('click',e=>{if(e.detail&&swiped){swiped=false;e.preventDefault();e.stopImmediatePropagation()}},true);
  const data=[{"id":"branding","result":["브랜드 아이덴티티, 포스터, 홍보 책자","Identity, posters and brochures"]},{"id":"web","result":["반응형 웹, 앱, 쇼핑몰, 맞춤 관리자","Responsive sites, apps, stores and administration"]},{"id":"film","result":["기업 홍보 영상, 인터뷰, 행사 기록","Brand films, interviews and events"]},{"id":"education","result":["생성형 AI 활용과 실무 교육","Practical workshops with generative AI"]},{"id":"3d-printing","result":["제품 설계, 시제품 제작, 출력","Product design, prototyping and printing"]},{"id":"upcycling","result":["신문지 쇼핑백 제작과 체험 수업","Newspaper bags and hands-on workshops"]}];
  let pick=0,party=1;
  function showcase(i){
    const v=data[i];
    for(const b of all('[data-pick]'))pressed(b,i===+b.dataset.pick);
    for(const m of all('[data-cover]'))m.hidden=i!==+m.dataset.cover;
    const display=find('.mr-deliverable');display.textContent=v.result[+lang()];
    for(const a of all('.mr-inspect-image a'))a.href='#services/'+v.id;
    if(i!==pick)show(find('[data-cover]:not([hidden])'));pick=i;
  }
  for(const b of all('[data-pick]')){
    b.onclick=()=>showcase(+b.dataset.pick);
    b.addEventListener('pointerenter',e=>{
      if(e.pointerType==='mouse'&&!find('.mr-picks :focus-visible'))showcase(+b.dataset.pick);
    });
  }
  function plan(){
    const n=all('.mr-draft input:checked').length;
    find('.mr-draft-count').textContent=n?tr(n+'개 선택',n+' selected'):'';
    find('[data-draft]').textContent=n?tr('문의 초안 보기','Preview brief'):tr('일반 문의','Inquiry');
    find('.mr-sample-result').textContent=tr(party+'명 선택',party+' selected');
  }
  for(const b of all('[data-party]'))b.onclick=()=>{party=+b.dataset.party;for(const a of all('[data-party]'))pressed(a,a===b);plan()};
  for(const b of all('[data-step]'))b.onclick=()=>{
    for(const a of all('[data-step]')){
      const box=doc.getElementById(a.getAttribute('aria-controls'));box.hidden=a!==b;
      pressed(a,a===b);if(a===b)show(box,10);
    }
  };
  for(const b of all('.mr-draft input'))b.onchange=plan;
  function draft(){
    const fields=all('[data-option]:checked').map(x=>find('span',x.parentElement).textContent);
    find('#brief').textContent=fields.length?tr(fields.join(' · ')+' 작업을 문의합니다.','I would like to discuss '+fields.join(', ')+'.'):tr('필요한 작업을 선택해 주세요.','Choose work to start.');
  }
  for(const b of all('[data-option]'))b.onchange=draft;
  find('#reset').onclick=()=>{for(const b of all('[data-option]'))b.checked=false;draft()};
  for(const group of all('[data-controls]')){
    const btns=all('button',group),views=all('[data-choice="'+group.dataset.controls+'"]',group.parentElement);
    const set=(b,animate=true)=>{
      btns.forEach((other,i)=>{const chosen=other===b;pressed(other,chosen);views[i].hidden=!chosen;
        if(!chosen)pause(views[i]);else if(animate)show(views[i])});
    };
    for(const b of btns)b.onclick=()=>set(b);
    set(btns[0],false);
  }
  for(const cls of ['.tabs','.mr-steps','.mr-picks','.mr-guests']){
    for(const g of all(cls))g.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const btns=all('button',g),i=btns.indexOf(e.target);
      if(i<0||!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
      e.preventDefault();
      const j=e.key==='Home'?0:e.key==='End'?btns.length-1:nr(i+(e.key==='ArrowLeft'?-1:1),btns.length);
      btns[j].focus({preventScroll:true});btns[j].click();
    });
  }
  const film=find('video'), still=find('#filmFallback'), retry=find('#retryFilm');
  let waiting=0,attempt=0;
  const clearHold=()=>{clearTimeout(waiting);waiting=0};
  function alternative(){
    clearHold();attempt++;
    const focused=doc.activeElement===film;
    film.pause();film.hidden=true;still.hidden=false;
    if(focused&&retry.offsetWidth)retry.focus({preventScroll:true});
  }
  function hold(){
    clearHold();
    waiting=setTimeout(()=>{
      if(!film.paused&&film.readyState<3&&film.offsetWidth)alternative();
    },4500);
  }
  for(const ev of ['playing','pause','ended'])film.addEventListener(ev,clearHold);
  for(const ev of ['play','waiting'])film.addEventListener(ev,hold);
  film.addEventListener('error',alternative);
  retry.addEventListener('click',()=>{
    const turn=++attempt;
    still.hidden=true;film.hidden=false;
    film.focus({preventScroll:true});film.load();
    const p=film.play();p?.catch(e=>{if(turn===attempt&&e.name!=='AbortError')alternative()});
  });
  const layer=find('#height');
  layer.oninput=()=>{
    find('#value').textContent=layer.value+'%';
    find('#model').style.clipPath='inset('+(100-layer.value)+'% 0 0)';
  };
  for(const [sel,param,attr,output] of [['#filter','show','item','#total'],['#galleryTabs','type','t','#posttotal']]){
    const group=find(sel),container=group.parentElement;
    for(const b of all('button',group))b.onclick=()=>{
      for(const a of all('button',group))pressed(a,a===b);
      const v=b.dataset[param];let n=0;
      for(const card of all('[data-'+attr+']',container)){
        card.hidden=!(v==='all'||v==='0'||card.dataset[attr]===v);
        if(!card.hidden){n++;show(card)}
      }
      find(output).textContent=n;
    };
  }
  for(const b of all('[data-shop]'))b.onclick=()=>{
    for(const v of all('[data-shop]'))pressed(v,v===b);
    find('#shopTitle').textContent=b.textContent;
  };
  function describeDemo(){
    const state=find('#demoStatus');
    const next=!find('#analysis').hidden ? tr('결과 화면을 준비합니다.','Preparing the example.')
      :find('#demoResult').hidden ? '' : tr('진단 예시가 열렸습니다. 4개 분야 각 50개 항목으로 총 200개입니다.','Example ready. Four categories of 50 checks each, 200 in total.');
    if(state.textContent!==next)state.textContent=next;
  }
  find('#demoResult').hidden=true;
  find('#inspect').onclick=e=>{
    const b=e.currentTarget;
    if(b.getAttribute('aria-disabled')==='true')return;
    b.setAttribute('aria-disabled','true');
    find('#analysis').hidden=false;find('#demoResult').hidden=true;
    describeDemo();
    setTimeout(()=>{
      b.removeAttribute('aria-disabled');find('#analysis').hidden=true;
      const el=find('#demoResult');el.hidden=false;show(el);
      describeDemo();
    },low()?0:840);
  };
  find('#locale').onclick=e=>{
    root.lang=lang()?'ko':'en';translate();
    e.currentTarget.textContent=lang()?'EN':'KO';
    e.currentTarget.setAttribute('aria-label',tr('한국어, English로 전환','English, switch to Korean'));
    showcase(pick);turn(frame,false);plan();draft();describeDemo();fit();mark();
    find('#shopTitle').textContent=find('[data-shop][aria-pressed="true"]').textContent;
    const title=find('h2,h1',active());
    doc.title=(current==='home'?'MDS':title?.innerText||'MDS')+' · '+tr('리뉴얼 검수용','Design preview');
  };
  showcase(0);plan();draft();turn(0,false);
  // Native fragment destinations work with scripting off. On enhanced routes
  // history and scroll offsets are handled here rather than by default jumps.
  for(const pane of sections.values())if(pane.id.includes('/'))pane.id=pane.id.replaceAll('/','-');
  for(const el of all('[data-part]'))el.removeAttribute('id');
  root.classList.add('go');
  route(true);
})();