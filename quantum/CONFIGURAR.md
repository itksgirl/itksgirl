# Integração real no chat — preparação local, ainda não ativada

O chat preserva seu visual. `/quantico` explica a ferramenta; `/quantico executar bell`
solicita um circuito fixo no hardware IBM; `/quantico resultado UUID` consulta o job.
Perguntas comuns continuam no modelo existente. A ferramenta não converte o modelo
de linguagem em um modelo quântico. Não executa Python ou QASM enviados pelo usuário.

## Ativação acompanhada

1. Criar conta em https://quantum.cloud.ibm.com/ e uma instância de acesso.
   Conferir o plano, cobrança e orçamento da conta antes de habilitar envios.
2. Executar `supabase/06-quantum-jobs.sql` no SQL Editor do projeto existente.
   Não alterar as políticas das tabelas do chat. A tabela nova só tem acesso servidor.
3. Escolher um backend real disponível na instância. Preparar o circuito com
   `tools/prepare-quantum.py`, em um ambiente Python separado. Instalar `qiskit` e
   `qiskit-ibm-runtime` em um venv e registrar versões com `pip freeze` após validar.
   O script lê as variáveis do ambiente e não salva a chave; apenas transpila o
   circuito Bell para o dispositivo escolhido. Não envia job e não salva credencial
   no SDK. Não rodar um script recebido de terceiros contendo suas chaves.
4. Cadastrar no ambiente **servidor** da Vercel (sem prefixo público):

   - `IBM_QUANTUM_API_KEY`: chave IBM Cloud com acesso à instância.
   - `IBM_QUANTUM_INSTANCE_CRN`: CRN da mesma instância.
   - `IBM_QUANTUM_REGION`: `us-east` ou `eu-de`, conforme a instância.
   - `IBM_QUANTUM_BELL_CIRCUIT`: JSON integral gerado pelo script (backend + ISA QASM).
   - `SUPABASE_SERVICE_ROLE_KEY`: segredo servidor do projeto; nunca chave publishable.
   - `QUANTUM_ALLOWED_USER_IDS`: UUID da conta autenticada da proprietária para o piloto.
   - `QUANTUM_ENABLED`: manter `false` até concluir os passos e revisar o plano;
     usar `true` somente para o teste real acompanhado.

Não colocar chaves no Git, HTML, JavaScript da pasta IA, mensagens ou screenshots.
Após configurar as variáveis, publicar/reimplantar o código para aplicá-las.

## Primeiro teste real (pendente)

Entrar com a conta autorizada, enviar `/quantico`, depois `/quantico executar bell`.
Conferir o job no painel IBM. Copiar o código devolvido e consultar pelo chat até
concluir. Conferir que as 256 medições correspondem ao painel. Testar que outra
conta não consegue ler o resultado. Nenhuma execução real foi feita no desenvolvimento.
O JSON de resultados REST precisa ser conferido nesse teste; formatos inesperados
são recusados, nunca substituídos por valores simulados.

## Limites e falhas

- Reserva atômica no banco antes de cada envio; até 5 reservas/dia UTC no site,
  1/conta/dia e no máximo 1 job pendente por conta. Também vale a cota normal do chat.
- 256 shots; `max_execution_time` de 60 segundos por job. Esses controles **não são
  um teto financeiro garantido**. Configurar orçamento/limites do plano no provedor.
- Não há retry automático do POST pago. Se uma resposta falhar após a reserva,
  bloquear novos envios no site até conferir a etiqueta `itks-UUID` no painel IBM.
- Para reconciliar: com acesso administrativo, encontrar a linha pelo UUID e ligar
  `provider_id` ao job encontrado, `backend` ao backend e `status` a `submitted`.
  Se o painel confirmar que nenhum job foi criado, marcar `failed`. Não apagar a
  reserva para recuperar a cota; tentativas com erro continuam contando no dia.
- Consultar resultados não cria outro circuito. Usa autenticação e filtro de dono.
  O piloto não é aberto a visitantes anônimos. Os menus e o chat continuam como antes.
- Recompilar o circuito se trocar de backend ou se a ISA do dispositivo mudar.
- Para interromper novos acessos à integração: `QUANTUM_ENABLED=false` e redeploy.
  Isso não cancela jobs já enviados; gerenciá-los pelo painel IBM.

## Referências

- https://quantum.cloud.ibm.com/docs/en/guides/sampler-rest-api
- https://quantum.cloud.ibm.com/docs/en/api/qiskit-runtime-rest
- https://quantum.cloud.ibm.com/docs/en/api/qiskit-ibm-runtime/qiskit-runtime-service

Sem conta, SQL aplicado, circuito compilado, variáveis e publicação, a integração
continua desativada. O laboratório `/quantum/` anterior é apenas simulação educativa.
