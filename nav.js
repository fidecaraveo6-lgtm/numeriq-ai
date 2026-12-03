(()=>{'use strict';
const $=id=>document.getElementById(id);
const routes={
 home:{title:'Inicio',ids:['hero','homeSectionHead','resultsPanel','manualResultsPanel']},
 forecast:{title:'Pronóstico',ids:['forecastHead','games']},
 results:{title:'Resultados',ids:['resultsPanel']},
 pyramid:{title:'Pirámide',ids:['numeriqLab']},
 lab:{title:'Laboratorio',ids:['numeriqLab']},
 radar:{title:'Radar Predictivo 5X',ids:['radar5xPanel']},
 history:{title:'Historial',ids:['historyPanel']},
 hits:{title:'Centro de Aciertos',ids:['hitsPanel']},
 data:{title:'Datos y respaldos',ids:['dataPanel','backupPanel']},
 manual:{title:'Captura manual',ids:['manualResultsPanel']}
};
function init(){
 const shell=document.querySelector('.app-shell'),main=shell?.querySelector('main');if(!shell||!main||$('sideDrawer'))return;
 const hero=main.querySelector('.hero'),head=main.querySelector('.section-head'),games=main.querySelector('#games'),results=$('resultsPanel'),manual=$('manualResultsPanel'),lab=$('numeriqLab'),radar=$('radar5xPanel'),history=$('historyPanel'),hits=$('hitsPanel'),data=$('dataPanel');
 if(!hero||!head||!games||!results||!lab||!history||!hits||!data)return;
 head.id='homeSectionHead';
 const forecastHead=document.createElement('div');forecastHead.className='section-head';forecastHead.id='forecastHead';forecastHead.innerHTML='<div><div class="eyebrow">COMBINACIONES Y ESTRATEGIAS</div><h2>Pronósticos</h2></div><span class="tag">TODOS LOS MOTORES</span>';
 head.parentNode.insertBefore(forecastHead,games);
 const backup=document.querySelector('body > .position-panel');
 if(backup)backup.id='backupPanel';
 const views={};
 Object.keys(routes).filter(k=>!['results','pyramid'].includes(k)).forEach(k=>{const v=document.createElement('section');v.className='app-view';v.id='view-'+k;v.hidden=true;main.appendChild(v);views[k]=v;});
 views.results=views.home;views.pyramid=views.lab;
 const move=(id,key)=>{const el=$(id);if(el)views[key].appendChild(el)};
 move('hero','home');move('homeSectionHead','home');move('resultsPanel','home');move('manualResultsPanel','home');
 move('forecastHead','forecast');move('games','forecast');
 // Resultados reutiliza la tarjeta de resultados del Inicio; no se duplica ni se mueve.
 // The shared results panel stays in home and is toggled separately for the results route.
 move('numeriqLab','lab');move('radar5xPanel','radar');move('historyPanel','history');move('hitsPanel','hits');move('dataPanel','data');move('backupPanel','data');
 // A single physical panel can be shown from only one view; results route points to the home view.
 const menuItems=[
  ['home','⌂','Inicio'],['results','◎','Resultados'],['forecast','☆','Pronóstico'],['pyramid','△','Pirámide'],
  ['lab','⌘','Laboratorio'],['radar','✦','Radar Predictivo 5X'],['history','▤','Historial'],['hits','◉','Centro de Aciertos'],
  ['data','⇧','Importar y respaldar'],['manual','✎','Captura manual']
 ];
 const drawer=document.createElement('div');drawer.className='drawer-backdrop';drawer.id='drawerBackdrop';drawer.hidden=true;
 drawer.innerHTML='<aside class="side-drawer" id="sideDrawer" aria-label="Menú principal"><div class="drawer-head"><div class="drawer-brand"><span class="drawer-mark">N✦</span><b>NUMERIQ <em>AI</em></b></div><button class="drawer-close" id="drawerClose" aria-label="Cerrar menú">▣</button></div><button class="drawer-update" id="drawerUpdate">↻　Actualizar sorteos</button><nav class="drawer-links">'+menuItems.map((x,i)=>'<button type="button" data-view="'+x[0]+'" class="'+(i===0?'active':'')+'"><span class="drawer-icon">'+x[1]+'</span><span>'+ (i+1)+'. '+x[2]+'</span></button>').join('')+'</nav><div class="drawer-foot"><span>NUMERIQ AI · Suite de análisis</span><small>Los datos permanecen en este dispositivo</small><button type="button" id="drawerTheme">☾　Cambiar apariencia</button></div></aside><button class="drawer-scrim" id="drawerScrim" aria-label="Cerrar menú"></button>';
 document.body.appendChild(drawer);
 const oldMenu=$('mainMenu');if(oldMenu)oldMenu.hidden=true;
 const menuButton=document.createElement('button');menuButton.className='nav-toggle';menuButton.id='navToggle';menuButton.type='button';menuButton.setAttribute('aria-label','Abrir menú');menuButton.textContent='☰';
 const topbar=shell.querySelector('.topbar');topbar.insertBefore(menuButton,topbar.firstChild);
 const bottom=document.createElement('div');bottom.className='bottom-bar';bottom.innerHTML='<button type="button" id="bottomMenu"><span>☰</span><small>Menú</small></button><span>Juega responsable · Suerte 🍀</span><b class="bottom-mark">✣</b>';document.body.appendChild(bottom);
 const manualView=views.manual; // Captura manual tiene pantalla propia.
 const manualPanel=$('manualResultsPanel');if(manualPanel)manualView.appendChild(manualPanel);
 
 function show(key){
  if(!routes[key])key='home';
  const actualView=(key==='results'?'home':key==='pyramid'?'lab':key);
  Object.entries(views).forEach(([name,view])=>{if(name==='results'||name==='pyramid')return;view.hidden=name!==actualView;});
  if(key==='results'){const hero=$('hero'),homeHead=$('homeSectionHead');if(hero)hero.hidden=true;if(homeHead)homeHead.hidden=true;}else{const hero=$('hero'),homeHead=$('homeSectionHead');if(hero)hero.hidden=false;if(homeHead)homeHead.hidden=false;}
  // Restore the one selected card inside the lab; pyramid opens its shape module directly.
  document.querySelectorAll('.drawer-links [data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===key));
  document.title='NUMERIQ AI · '+routes[key].title;
  drawer.hidden=true;document.body.classList.remove('drawer-open');
  if(key==='pyramid'){
   const labCards=$('labCards'),output=$('labOutput');
   if(labCards){labCards.hidden=false;labCards.querySelectorAll('.lab-card').forEach(card=>card.hidden=card.dataset.lab!=='shapes');}
   const shape=labCards?.querySelector('[data-lab="shapes"]');if(shape)shape.click();
  }else if(key==='lab'){
   const labCards=$('labCards');if(labCards)labCards.querySelectorAll('.lab-card').forEach(card=>card.hidden=false);
   const output=$('labOutput');if(output){output.hidden=false;if(!$('labBack'))output.innerHTML='<p class="muted">Elige una herramienta para comenzar.</p>';}
  }
  if(key==='manual'&&manualPanel)manualPanel.scrollIntoView({block:'start'});
  window.scrollTo({top:0,behavior:'instant'});
 }
 function openDrawer(){drawer.hidden=false;document.body.classList.add('drawer-open')}
 menuButton.addEventListener('click',openDrawer);$('bottomMenu').addEventListener('click',openDrawer);
 $('drawerClose').addEventListener('click',()=>{drawer.hidden=true;document.body.classList.remove('drawer-open')});
 $('drawerScrim').addEventListener('click',()=>{drawer.hidden=true;document.body.classList.remove('drawer-open')});
 drawer.querySelector('.drawer-links').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)show(b.dataset.view)});
 $('drawerUpdate').addEventListener('click',()=>{drawer.hidden=true;document.body.classList.remove('drawer-open');show('home');const b=$('syncTrisBtn');if(b)b.click()});
 $('drawerTheme').addEventListener('click',()=>document.body.classList.toggle('light-mode'));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!drawer.hidden){drawer.hidden=true;document.body.classList.remove('drawer-open')}});
 show('home');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();