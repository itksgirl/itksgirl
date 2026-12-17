const input=document.getElementById('user-input');
const form=document.getElementById('chat-form');
const context=document.createElement('div');context.className='ambient-context';context.hidden=true;context.setAttribute('aria-label','Sugestões para esta tarefa');
const label=document.createElement('span');label.textContent='Para esta tarefa';context.append(label);
const choices=[document.createElement('button'),document.createElement('button')];
choices.forEach(button=>{button.type='button';context.append(button);button.addEventListener('click',()=>{if(input.disabled||form.querySelector('.stop-button:not([hidden])'))return;const extra=button.dataset.instruction;const max=input.maxLength>0?input.maxLength:1000;input.value=(input.value.trim()+'\n\n'+extra).slice(0,max);input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();});});
input.closest('.composer').after(context);
let timer;
function refresh(){
 const text=input.value.trim();let options=null;
 if(/erro|bug|exception|traceback/i.test(text))options=[['Revisar erro','Explique a causa do erro e proponha uma correção mínima.'],['Criar teste','Inclua um teste que permita verificar a correção.']];
 else if(/código|codigo|function |def |const /i.test(text))options=[['Explicar etapas','Explique o código por etapas, com exemplos.'],['Revisar segurança','Aponte riscos de segurança e melhorias relevantes no código.']];
 else if(/estudar|aprender|iniciante|livro/i.test(text))options=[['Passo a passo','Organize a explicação em etapas para iniciantes.'],['Praticar','Inclua um exercício curto para eu praticar.']];
 context.hidden=!options;if(!options)return;
 options.forEach(([title,instruction],i)=>{choices[i].textContent=title;choices[i].dataset.instruction=instruction;});
}
input.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(refresh,350)});
form.addEventListener('submit',()=>{clearTimeout(timer);context.hidden=true});

