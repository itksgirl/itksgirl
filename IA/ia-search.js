import {resources,starters} from './ia-resources.js';
const container=document.querySelector('.sidebar-inline-search');
const input=container.querySelector('input'),popup=container.querySelector('.inline-search-popover'),results=container.querySelector('#inline-search-results'),count=container.querySelector('[data-search-count]');
const sections=[['Conversas','conversas'],['Projetos','projetos'],['Códigos','codigos'],['Aprender','aprender'],['Livros','livros'],['Favoritos','favoritos'],['Design','design'],['Conteúdos · Ciência e tecnologia','conteudos']];
const entries=[...sections.map(([title,route])=>({title,route,detail:'Área da IA'})),...resources.map(r=>({title:r.title,route:'livros',detail:[r.author,r.topic,r.description].filter(Boolean).join(' · ')})),...starters.map(s=>({title:s.title,route:'codigos',detail:s.filename}))];
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

function render(){
 const q=norm(input.value.trim());results.replaceChildren();popup.hidden=!q;count.textContent='';if(!q)return;
 const matches=entries.filter(e=>norm(e.title+' '+e.detail).includes(q));
 count.textContent=matches.length?matches.length+' resultados':'Nenhum resultado.';
 for(const e of matches){const a=document.createElement('a');a.className='ai-search-result';a.href='#'+e.route;const title=document.createElement('strong');title.textContent=e.title;const detail=document.createElement('span');detail.textContent=e.detail;a.append(title,detail);a.addEventListener('click',()=>{input.value='';popup.hidden=true;document.getElementById('menu-close')?.click();});results.append(a);}
}
input.addEventListener('input',render);input.addEventListener('focus',render);
input.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();popup.hidden=true;}if(event.key==='ArrowDown'){const first=results.querySelector('a');if(first&&!popup.hidden){event.preventDefault();first.focus();}}if(event.key==='Enter'){event.preventDefault();if(!popup.hidden)results.querySelector('a')?.click();}});
container.addEventListener('focusout',()=>{setTimeout(()=>{if(!container.contains(document.activeElement))popup.hidden=true;},0);});
document.addEventListener('pointerdown',event=>{if(!container.contains(event.target))popup.hidden=true;});
document.querySelectorAll('[data-ai-settings]').forEach(button=>button.addEventListener('click',()=>document.getElementById('settings-button').click()));
