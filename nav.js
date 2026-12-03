(()=>{'use strict';
const $=id=>document.getElementById(id);
const routes={
 home:{title:'Inicio',ids:['hero']},
 forecast:{title:'Pronósticos',ids:['forecastHead','games']},
 results:{title:'Resultados',ids:['resultsPanel']},
 trisRadar:{title:'Radar 5X · TRIS',ids:['radar5xPanel']},
 melateRadar:{title:'Radar 5X · Melate',ids:['radarMelatePanel']},
 pyramid:{title:'Pirámide',ids:['numeriqLab']},
 lab:{title:'Laboratorio',ids:['numeriqLab']},
 history:{title:'Historial',ids:['historyPanel']},
 hits:{title:'Centro de Aciertos',ids:['hitsPanel']},
 data:{title:'Importar y respaldar',ids:['dataPanel','backupPanel']},
 manual:{title:'Captura manual',ids:['manualResultsPanel']}
};
function init(){
 const shell=document.querySelector('.app-shell'),main=shell&&shell.querySelector('main'),topbar=shell&&shell.querySelector('.topbar');
 if(!main||!topbar||$('sideDrawer'))return;
 const hero=main.querySelector('.hero');if(hero)hero.id='hero';
 const required=['hero','games','resultsPanel','numeriqLab','historyPanel','hitsPanel','dataPanel'];
 if(required.some(id=>!$(id)))return;
 const originalHead=main.querySelector('.section-head');
 if(originalHead)originalHead.id='forecastHead';
 const forecastHead=$('forecastHead');
 if(forecastHead){forecastHead.innerHTML='<div><div class="eyebrow">COMBINACIONES Y ESTRATEGIAS</div><h2>Pronósticos</h2></div><span class="tag">TODOS LOS JUEGOS</span>';}
 const views={};
 Object.keys(routes).forEach(k=>{const v=document.createElement('section');v.className='app-view';v.id='view-'+k;v.hidden=true;main.appendChild(v);views[k]=v;});
 const move=(id,key)=>{const el=$(id);if(el)views[key].appendChild(el);};
 move('hero','home');move('forecastHead','forecast');move('games','forecast');
 move('resultsPanel','results');move('radar5xPanel','trisRadar');move('radarMelatePanel','melateRadar');
 move('numeriqLab','lab');move('historyPanel','history');move('hitsPanel','hits');move('dataPanel','data');move('manualResultsPanel','manual');
 const backup=document.querySelector('body > .position-panel');if(backup){backup.id='backupPanel';move('backupPanel','data');}
 const items=[
 ['home','⌂','Inicio'],['forecast','☆','Pronósticos'],['results','◷','Resultados'],
 ['trisRadar','▦','Radar 5X · TRIS'],['melateRadar','◉','Radar 5X · Melate'],
 ['pyramid','△','Pirámide'],['lab','⌘','Laboratorio'],['history','▤','Historial'],
 ['hits','◎','Centro de Aciertos'],['data','⇧','Importar y respaldar'],['manual','✎','Captura manual']
 ];
 const drawer=document.createElement('div');drawer.className='drawer-backdrop';drawer.id='drawerBackdrop';drawer.hidden=true;
 drawer.innerHTML='<aside class="side-drawer" id="sideDrawer" aria-label="Menú principal"><div class="drawer-head"><div class="drawer-brand"><span class="drawer-mark">N✦</span><b>NUMERIQ <em>AI</em></b></div><button class="drawer-close" id="drawerClose" type="button">×</button></div><nav class="drawer-links">'+items.map((x,i)=>'<button type="button" data-view="'+x[0]+'"><span class="drawer-icon">'+x[1]+'</span><span>'+x[2]+'</span></button>').join('')+'</nav><div class="drawer-foot"><small>Los datos permanecen en este dispositivo</small><button type="button" id="drawerTheme">☾ Cambiar apariencia</button></div></aside><button class="drawer-scrim" id="drawerScrim" aria-label="Cerrar menú"></button>';
 document.body.appendChild(drawer);
 const old=$('mainMenu');if(old)old.hidden=true;
 const toggle=document.createElement('button');toggle.className='nav-toggle';toggle.id='navToggle';toggle.type='button';toggle.textContent='☰';toggle.setAttribute('aria-label','Abrir menú');
 topbar.insertBefore(toggle,topbar.firstChild);
 const bottom=document.createElement('div');bottom.className='bottom-bar';bottom.innerHTML='<button type="button" id="bottomMenu"><span>☰</span><small>Secciones</small></button><span>NUMERIQ AI</span><b class="bottom-mark">✣</b>';document.body.appendChild(bottom);
 function show(key){
  if(!routes[key])key='home';
  Object.entries(views).forEach(([name,v])=>v.hidden=name!==key&&!(key==='pyramid'&&name==='lab'));
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===key));
  if(key==='pyramid'){
   const cards=$('labCards');if(cards)cards.querySelectorAll('.lab-card').forEach(c=>c.hidden=c.dataset.lab!=='shapes');
   const shape=cards&&cards.querySelector('[data-lab="shapes"]');if(shape)shape.click();
  }else if(key==='lab'){
   const cards=$('labCards');if(cards)cards.querySelectorAll('.lab-card').forEach(c=>c.hidden=false);
   const out=$('labOutput');if(out){out.hidden=false;out.innerHTML='<p class="muted">Elige una herramienta para comenzar.</p>';}
  }
  document.title='NUMERIQ AI · '+routes[key].title;drawer.hidden=true;document.body.classList.remove('drawer-open');
  window.scrollTo({top:0,behavior:'auto'});
 }
 const open=()=>{drawer.hidden=false;document.body.classList.add('drawer-open');};
 toggle.addEventListener('click',open);$('bottomMenu').addEventListener('click',open);
 $('drawerClose').addEventListener('click',()=>{drawer.hidden=true;document.body.classList.remove('drawer-open');});
 $('drawerScrim').addEventListener('click',()=>{drawer.hidden=true;document.body.classList.remove('drawer-open');});
 drawer.querySelector('.drawer-links').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)show(b.dataset.view);});
 // Al volver desde una herramienta del Laboratorio, restablecer todas las tarjetas.
 // Esto evita que el filtro temporal de Pirámide deje ocultos los otros módulos.
 $('labOutput')?.addEventListener('click',e=>{if(e.target.closest('#labBack')){$('labCards')?.querySelectorAll('.lab-card').forEach(card=>{card.hidden=false;});}});
 $('drawerTheme').addEventListener('click',()=>document.body.classList.toggle('light-mode'));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!drawer.hidden){drawer.hidden=true;document.body.classList.remove('drawer-open');}});
 show('home');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();