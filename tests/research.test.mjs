import test from 'node:test';
import assert from 'node:assert/strict';
import {needsResearch, safeURL, citedText, findVisuals, researchAnswer, extractMedia} from '../lib/research.js';
import handler from '../api/chat.js';
const json=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
const message=text=>({type:'message',role:'assistant',content:[{type:'output_text',text,annotations:[]}]});
test('book followups and history research; normal coding remains in chat',()=>{
  assert.ok(needsResearch('me manda o PDF'));
  assert.ok(needsResearch('fale sobre os egípcios'));
  assert.ok(needsResearch('manda o primeiro',[{role:'assistant',content:'Livros: Eloquent JavaScript'}]));
  assert.equal(needsResearch('Crie uma função que soma dois números'),false);
});
test('citations become inline clickable links; unsafe citation URLs are ignored',()=>{
  const text=citedText({output:[{type:'message',content:[{type:'output_text',text:'Texto REF',annotations:[{type:'url_citation',start_index:6,end_index:9,title:'Autor',url:'https://example.org/book'}]}]}]});
  assert.equal(text,'Texto  [Autor](https://example.org/book)');
  assert.equal(safeURL('javascript:alert(1)'),null);
  assert.equal(safeURL('https://user:secret@example.org'),null);
});
test('catalog supplies real IDs, not model-created image URLs or free PDF claims',async()=>{
  const result=await findVisuals('book','Python Crash Course',{fetcher:async url=>{
    assert.equal(url.hostname,'openlibrary.org');
    return json({docs:[{key:'/works/OL123W',title:'Python Crash Course',cover_i:123},{key:'https://evil.test',title:'Bad',cover_i:1}]});
  }});
  assert.equal(result.length,1);assert.match(result[0].image,/covers.openlibrary.org\/b\/id\/123-M.jpg/);
  assert.match(result[0].note,/não confirma PDF/);
});
test('history images require allowed host, raster type and licensing credit',async()=>{
  const base={mime:'image/jpeg',thumburl:'https://upload.wikimedia.org/wikipedia/commons/a/aa/photo.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Photo.jpg',extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'},Artist:{value:'<a>Photographer</a>'}}};
  const result=await findVisuals('history','Egypt',{fetcher:async()=>json({query:{pages:{1:{title:'File:Photo.jpg',imageinfo:[base]},2:{title:'File:Wrong.jpg',imageinfo:[{...base,thumburl:'https://evil.test/a.jpg'}]}}}})});
  assert.equal(result.length,1);assert.match(result[0].credit,/Photographer/);assert.doesNotMatch(result[0].credit,/<a>/);
});
test('book recommendation fetches cover automatically with one model call',async()=>{
  let rounds=0;
  const fetcher=async(url,opts)=>{
    const body=JSON.parse(opts.body);assert.equal(body.store,false);assert.equal(body.max_tool_calls,2);assert.equal(body.reasoning.effort,'none');
    rounds++;assert.equal(body.tool_choice.type,'web_search');
    return json({status:'completed',output:[{type:'web_search_call'},message('[Ler gratuitamente](https://eloquentjavascript.net/)\n<!--ITKS_MEDIA [{"kind":"book","query":"Eloquent JavaScript","url":"https://eloquentjavascript.net/"}] -->')]});
  };
  const text=await researchAnswer({question:'Qual livro de JavaScript?',instructions:''},{fetcher,env:{OPENAI_API_KEY:'test'}});
  assert.equal(rounds,1);assert.match(text,/!\[Eloquent JavaScript\]/);assert.ok(text.indexOf('Fonte da capa')>text.indexOf('!['));assert.doesNotMatch(text,/ITKS_MEDIA|imagem adequada/);
});
test('public metadata stripped even when malformed; only bounded typed requests accepted',()=>{
  const parsed=extractMedia('Resposta<!--ITKS_MEDIA [{"kind":"book","query":"Python"},{"kind":"other","query":"x"}] -->');
  assert.equal(parsed.answer,'Resposta');assert.equal(parsed.media.length,1);
  assert.equal(extractMedia('Resposta<!--ITKS_MEDIA broken -->').answer,'Resposta');
  assert.equal(extractMedia('Resposta<!--ITKS_MEDIA unfinished').answer,'Resposta');
});
test('text is delivered before slow cover catalog and catalog failure keeps answer',async()=>{
  let release;let delivered=false;
  const fetcher=async(url)=>{
    if(String(url).includes('openlibrary.org'))return new Promise((resolve,reject)=>{release=()=>reject(new Error('Catalog failed'));});
    return json({status:'completed',output:[{type:'web_search_call'},message('Resposta útil.<!--ITKS_MEDIA [{"kind":"book","query":"Uncached Book Test"}] -->')]});
  };
  const text=await researchAnswer({question:'Indique um livro',instructions:'',onAnswer:async answer=>{assert.equal(answer,'Resposta útil.');delivered=true;release();}},{fetcher,env:{OPENAI_API_KEY:'test'}});
  assert.ok(delivered);assert.equal(text,'Resposta útil.');
});
test('cover search rejects unrelated title and can use verified edition identifier',async()=>{
  const found=await findVisuals('book','Python Crash Course',{fetcher:async()=>json({docs:[{key:'/works/OL99W',title:'Gardening',cover_i:1},{key:'/works/OL123W',title:'Python Crash Course',cover_edition_key:'OL123M'}]})});
  assert.equal(found.length,1);assert.match(found[0].image,/olid\/OL123M/);
});
test('upstream error is generic and does not leak provider credentials',async()=>{
  await assert.rejects(researchAnswer({question:'PDF',instructions:''},{env:{OPENAI_API_KEY:'test-secret'},fetcher:async()=>new Response('test-secret',{status:403})}),/pesquisa está indisponível/);
});
test('chat auth, quota and moderation still precede research; quantum remains off',async()=>{
  const oldFetch=globalThis.fetch, oldKey=process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY='test';let researchCalls=0;
  globalThis.fetch=async url=>{
    if(String(url).endsWith('/auth/v1/user'))return json({id:'11111111-1111-4111-8111-111111111111',is_anonymous:false});
    if(String(url).endsWith('/rpc/chat_quota'))return json({allowed:true,remaining:20,anonymous:false});
    if(String(url).endsWith('/moderations'))return json({results:[{categories:{sexual:false}}]});
    if(String(url).endsWith('/responses')){researchCalls++;return json({status:'completed',output:[{type:'web_search_call'},message('[PDF autorizado](https://example.org/book.pdf)')]});}
    throw new Error('Unexpected network call');
  };
  try {
    for(const question of ['PDF de programação','/quantico executar bell']){
      let output='';const res={setHeader(){},status(){return this;},json(v){output=JSON.stringify(v);},write(v){output+=v;},end(){},on(){},off(){}};
      await handler({method:'POST',headers:{'content-type':'application/json',authorization:'Bearer test.token'},body:{pergunta:question,stream:true}},res);
      const events=output.trim().split('\n').map(JSON.parse);assert.equal(events.at(-1).type,'done');
      assert.match(events.at(-1).text,question.startsWith('/')?/desativado/:/PDF autorizado/);
    }
    assert.equal(researchCalls,1);
  } finally {globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldKey;}
});
