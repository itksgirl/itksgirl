export function responseFeedback(text) {
 document.querySelectorAll('#chat-messages .response-feedback').forEach(previous=>previous.remove());
 const row=document.createElement('div');row.className='response-feedback';row.setAttribute('aria-label','Avaliar resposta');
 const label=document.createElement('span');label.textContent='Foi útil?';row.append(label);
 const status=document.createElement('span');status.className='feedback-status';status.setAttribute('role','status');
 const votes=[];
 for(const title of ['Sim','Não']){const b=document.createElement('button');b.type='button';b.className='studio-button';b.textContent=title;b.setAttribute('aria-pressed','false');b.onclick=()=>{votes.forEach(v=>v.setAttribute('aria-pressed',String(v===b)));status.textContent='Marcado nesta tela.';};votes.push(b);row.append(b);}
 const report=document.createElement('button');report.type='button';report.className='studio-button';report.setAttribute('aria-label','Reportar problema');report.title='Reportar problema';report.classList.add('feedback-report');report.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4m0 0c5-4 9 4 14 0v10c-5 4-9-4-14 0"/></svg>';
 report.onclick=()=>{
 const dialog=document.createElement('dialog');dialog.className='account-dialog feedback-dialog';dialog.setAttribute('aria-labelledby','feedback-title');
 dialog.innerHTML='<button type="button" class="studio-button" data-close>Fechar</button><h2 id="feedback-title">Reportar problema</h2><label>O que aconteceu?<select><option>Resposta incorreta</option><option>Resposta demorada</option><option>Link ou imagem com problema</option><option>Conteúdo inadequado</option><option>Outro problema</option></select></label><label>Descreva o problema<textarea maxlength="1200" rows="4" placeholder="Conte o que precisa ser corrigido. Não inclua senhas ou dados sensíveis."></textarea></label><label class="feedback-include"><input type="checkbox"> Incluir trecho desta resposta (até 1.000 caracteres)</label><p>Seu aplicativo de e-mail será aberto. Revise e envie a mensagem para support@itksgirl.com. Nada é enviado automaticamente.</p><a class="studio-button" data-email>Abrir e-mail para enviar</a><p role="status" data-status></p>';
 const email=dialog.querySelector('[data-email]'),description=dialog.querySelector('textarea'),category=dialog.querySelector('select'),include=dialog.querySelector('input');
 function update(){const body='Problema: '+category.value+'\n\n'+description.value+(include.checked?'\n\nTrecho da resposta:\n'+text.slice(0,1000):'');email.href='mailto:support@itksgirl.com?subject='+encodeURIComponent('ITKs AI — '+category.value)+'&body='+encodeURIComponent(body);}
 dialog.addEventListener('input',update);email.onclick=()=>{dialog.querySelector('[data-status]').textContent='Se o e-mail não abrir, escreva diretamente para support@itksgirl.com.';};
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();report.focus();},{once:true});document.body.append(dialog);update();dialog.showModal();
 };row.append(report,status);return row;
}
