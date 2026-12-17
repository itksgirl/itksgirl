const trigger = document.querySelector('[data-site-account]');
const returnTo = location.pathname + location.hash;
trigger.href = '/IA/?login=1&returnTo=' + encodeURIComponent(returnTo);
const dialog = document.createElement('dialog');
dialog.className = 'site-account-dialog';
dialog.setAttribute('aria-labelledby', 'site-account-title');
dialog.innerHTML = `<button type="button" data-close aria-label="Fechar minha conta">Fechar</button><h2 id="site-account-title">Minha conta</h2><p data-identity></p><p>Uma conta para IT KS GIRL, ITKs AI e King of Scrawl.</p><a href="/IA/">Abrir ITKs AI</a><a href="mailto:support@itksgirl.com">Suporte</a><button type="button" data-logout>Sair da conta</button><p data-status role="status"></p>`;
document.body.append(dialog);
dialog.querySelector('[data-close]').onclick = () => dialog.close();
dialog.addEventListener('click', event => { if (event.target === dialog) {const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();} });
let user = null;
function update(next) {
 user = next && !next.is_anonymous ? next : null;
 trigger.setAttribute('aria-label', user ? 'Minha conta — conectado' : 'Entrar ou criar conta');
 trigger.classList.toggle('is-connected', Boolean(user));
 dialog.querySelector('[data-identity]').textContent = user?.email || '';
 if (!user && dialog.open) dialog.close();
}
trigger.addEventListener('click', event => {
 if (!user) { trigger.href = '/IA/?login=1&returnTo=' + encodeURIComponent(location.pathname + location.hash); return; }
 event.preventDefault();
 document.querySelectorAll('dialog[open]').forEach(item => item.close());
 dialog.querySelector('[data-status]').textContent = '';
 dialog.showModal();
});
try {
 const {supabase} = await import('./IA/supabase-config.js');
 supabase.auth.onAuthStateChange((_event, session) => update(session?.user));
 const {data, error} = await supabase.auth.getSession();
 if (!error) update(data?.session?.user);
 dialog.querySelector('[data-logout]').onclick = async event => {
  const button = event.currentTarget; button.disabled = true;
  try { const {error} = await supabase.auth.signOut(); if(error) throw error; update(null); }
  catch { dialog.querySelector('[data-status]').textContent = 'Não foi possível sair. Tente novamente.'; }
  finally { button.disabled = false; }
 };
} catch { /* The login link remains available if the auth service cannot load. */ }
