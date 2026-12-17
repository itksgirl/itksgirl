import { randomUUID } from 'node:crypto';

const DATABASE = 'https://klxriiatgxxhmbmmctbw.supabase.co/rest/v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHOTS = 256;
const HELP = `**Computação quântica no chat**

Esta primeira integração permite enviar um circuito de Bell (dois qubits, ${SHOTS} medições) para um processador IBM Quantum e consultar o resultado aqui.

- Para solicitar uma execução real: envie exatamente **/quantico executar bell**.
- Para consultar: envie **/quantico resultado SEU-CÓDIGO**.

A execução pode entrar em uma fila e usa a cota do provedor, podendo ter custo conforme o plano. Cada mensagem também usa o limite normal do chat. O envio só é permitido quando a conexão e o acesso da sua conta estiverem habilitados. Nenhum experimento é enviado só por abrir esta conversa.

O modelo de linguagem continua responsável pelo chat. O processador quântico executa o circuito; ele não acelera automaticamente as demais respostas.`;

export function parseQuantumCommand(question) {
  const q = question.trim();
  if (!/^\/qu[aâ]ntico(?:\s|$)/i.test(q)) return null;
  if (/^\/qu[aâ]ntico\s+executar\s+bell$/i.test(q)) return { action: 'submit' };
  const match = q.match(/^\/qu[aâ]ntico\s+resultado\s+([a-f0-9-]+)$/i);
  if (match && UUID.test(match[1])) return { action: 'result', id: match[1] };
  return { action: 'help' };
}

function configuration(env) {
  if (env.QUANTUM_ENABLED !== 'true') return null;
  try {
    const circuit = JSON.parse(env.IBM_QUANTUM_BELL_CIRCUIT || '{}');
    if (!env.IBM_QUANTUM_API_KEY || !env.SUPABASE_SERVICE_ROLE_KEY ||
        !env.IBM_QUANTUM_INSTANCE_CRN?.startsWith('crn:') ||
        !['us-east','eu-de'].includes(env.IBM_QUANTUM_REGION) ||
        !/^ibm_[a-z0-9_]+$/.test(circuit.backend) ||
        typeof circuit.qasm !== 'string' || circuit.qasm.length > 50000 ||
        !circuit.qasm.startsWith('OPENQASM 3') || circuit.register !== 'c' || circuit.bits !== 2) return null;
    return { circuit, base: env.IBM_QUANTUM_REGION === 'eu-de' ? 'https://eu-de.quantum.cloud.ibm.com/api/v1' : 'https://quantum.cloud.ibm.com/api/v1' };
  } catch { return null; }
}

export function decodeSamples(payload) {
  const samples = payload?.results?.[0]?.data?.c?.samples;
  if (!Array.isArray(samples) || samples.length !== SHOTS) throw new Error('Invalid quantum result');
  const counts = {'00':0,'01':0,'10':0,'11':0};
  for (const sample of samples) {
    if (typeof sample !== 'string' || !/^0x[0-3]$/i.test(sample)) throw new Error('Invalid sample');
    counts[parseInt(sample,16).toString(2).padStart(2,'0')]++;
  }
  return counts;
}

// Only literal commands in the CURRENT user message reach this code.
// Neither model output, history, attachments nor arbitrary QASM authorize a job.
export async function runQuantumCommand(command, identity, {env=process.env, fetcher=fetch, signal}={}) {
  const config=configuration(env);
  if(command.action==='help') return HELP + (config ? '\n\nA conexão está configurada; a disponibilidade é verificada no envio.' : '\n\n**Hardware real ainda não ativado neste site.** Falta concluir a configuração da conta IBM. Não foi enviado nenhum experimento.');
  if(!config) return '**A execução em hardware real ainda não está ativada.** Falta concluir a configuração IBM Quantum no servidor. Não executei uma simulação no lugar e nenhum experimento foi enviado.';
  const allowed=(env.QUANTUM_ALLOWED_USER_IDS||'').split(',').map(x=>x.trim());
  if(identity.anonymous || !UUID.test(identity.id) || !allowed.includes(identity.id)) return 'A execução quântica real está em teste com contas autorizadas. Seu acesso ao restante do chat continua normal. Nenhum experimento foi enviado.';
  const timeout=()=>signal ? AbortSignal.any([signal,AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000);
  const dbHeaders={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,'Content-Type':'application/json'};
  async function db(path,body,method='POST') {
    const r=await fetcher(DATABASE+path,{method,headers:dbHeaders,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:timeout(),redirect:'error'});
    if(!r.ok)throw new Error('Database unavailable');
    return r.status===204 ? null : r.json();
  }
  async function token() {
    const r=await fetcher('https://iam.cloud.ibm.com/identity/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ibm:params:oauth:grant-type:apikey',apikey:env.IBM_QUANTUM_API_KEY}).toString(),signal:timeout(),redirect:'error'});
    if(!r.ok)throw new Error('IBM authentication unavailable');
    const t=await r.json();if(typeof t.access_token!=='string'||!t.access_token)throw new Error('Invalid token');return t.access_token;
  }
  function headers(t){return {Authorization:`Bearer ${t}`,'Service-CRN':env.IBM_QUANTUM_INSTANCE_CRN,'IBM-API-Version':'2026-04-15','Content-Type':'application/json'};}
  const receipt=id=>`\n\nCódigo de acompanhamento: **${id}**.\nPara consultar, envie: **/quantico resultado ${id}**`;
  let reserved=null;
  try {
    if(command.action==='submit') {
      // Authenticate before reserving. Never retry the paid POST automatically.
      const t=await token();const id=randomUUID();
      const reservation=await db('/rpc/quantum_reserve',{p_id:id,p_user:identity.id});
      if(reservation?.allowed!==true) return 'O limite de experimentos foi atingido ou há um envio pendente de conferência. Nenhum novo experimento foi enviado. O piloto permite até 5 solicitações por dia no site e 1 por conta (dia UTC).';
      reserved=id;
      const r=await fetcher(config.base+'/jobs',{method:'POST',headers:headers(t),body:JSON.stringify({program_id:'sampler',backend:config.circuit.backend,cost:60,params:{version:2,pubs:[[config.circuit.qasm,null,SHOTS]]},tags:['itks-'+id]}),signal:timeout(),redirect:'error'});
      if(!r.ok)throw new Error('Submission uncertain');
      const job=await r.json();if(typeof job.id!=='string'||! /^[a-zA-Z0-9_-]{8,100}$/.test(job.id))throw new Error('Invalid job ID');
      await db('/quantum_jobs?id=eq.'+id+'&user_id=eq.'+identity.id,{provider_id:job.id,status:'submitted',backend:config.circuit.backend},'PATCH');
      return `**Experimento enviado à IBM Quantum — hardware real.**\n\nCircuito de Bell, 2 qubits, ${SHOTS} medições, processador **${config.circuit.backend}**. A execução pode estar na fila; ainda não há resultado. Não foi usada simulação.`+receipt(id);
    }
    if(command.action!=='result'||!UUID.test(command.id))return HELP;
    const rows=await db('/quantum_jobs?id=eq.'+command.id+'&user_id=eq.'+identity.id+'&select=id,provider_id,status,backend',undefined,'GET');
    const row=rows?.[0];if(!row)return 'Não encontrei esse experimento na sua conta.';
    if(!row.provider_id)return 'O envio ainda não foi confirmado. Não reenvie: a administração precisa conferir o painel IBM pela etiqueta itks-'+command.id+'. A reserva foi mantida para evitar uma execução duplicada.'+receipt(command.id);
    if(!/^[a-zA-Z0-9_-]{8,100}$/.test(row.provider_id))throw new Error('Invalid stored job ID');
    const t=await token(),url=config.base+'/jobs/'+row.provider_id;
    const r=await fetcher(url,{headers:headers(t),signal:timeout(),redirect:'error'});if(!r.ok)throw new Error('Status unavailable');
    const job=await r.json();const status=String(job.state?.status||job.status||'').toUpperCase();
    if(['FAILED','ERROR','CANCELLED','CANCELED'].includes(status)) {await db('/quantum_jobs?id=eq.'+row.id+'&user_id=eq.'+identity.id,{status:'failed'},'PATCH');return 'A IBM informou que a execução falhou ou foi cancelada. Não há resultado para apresentar e nenhum reenvio foi feito.'+receipt(row.id);}
    if(!['COMPLETED','DONE'].includes(status))return 'A IBM ainda não disponibilizou um resultado concluído. O experimento pode estar na fila ou em execução. Consulte novamente mais tarde; esta consulta não envia outro circuito.'+receipt(row.id);
    const rr=await fetcher(url+'/results',{headers:headers(t),signal:timeout(),redirect:'error'});if(!rr.ok)throw new Error('Results unavailable');
    const counts=decodeSamples(await rr.json());
    await db('/quantum_jobs?id=eq.'+row.id+'&user_id=eq.'+identity.id,{status:'completed'},'PATCH');
    return '**Resultado recebido do hardware IBM Quantum**\n\nExperimento de Bell · 256 medições.\n\n| Estado | Contagem | Frequência |\n|---|---:|---:|\n'+Object.entries(counts).map(([state,n])=>`| ${state} | ${n} | ${(100*n/SHOTS).toFixed(1)}% |`).join('\n')+'\n\nNo circuito ideal, esperamos 00 e 11 com cerca de 50% cada. Hardware real tem ruído e a amostragem varia. Essas contagens, sozinhas, não certificam emaranhamento nem vantagem quântica. Você pode pedir uma explicação dos resultados aqui no chat.'+receipt(row.id);
  } catch {
    if(reserved)return '**Não consegui confirmar o envio à IBM.** Ele pode ter sido recebido. Não vou reenviar automaticamente. A reserva foi mantida; confira o painel IBM pela etiqueta itks-'+reserved+' antes de tentar de novo.'+receipt(reserved);
    return 'Não foi possível consultar o serviço quântico com segurança agora. Não fiz um novo envio nem substituí o resultado por simulação. Tente a consulta novamente mais tarde.';
  }
}
