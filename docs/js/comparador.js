// Comparador (rumo de 01/12/2026; revisado pela revisão de UI/UX do mesmo dia): o seu time contra o time de um jogador do
// top 100, no tabuleiro do Ranqueado. Arraste os Pokémon para as casas (ou use "Posição automática"; desde 07/12/2026
// clicar no Pokémon e depois na casa não muda mais de casa). Clicar num Pokémon abre a ficha no painel da esquerda: a do seu lado é editável (tudo menos
// evoluir para trás) e pode ser trocada por uma ficha colada; a do adversário é só para ler, com "Trocar Pokémon". Uma casa
// do seu lado pode ter vários Candidatos, em várias casas ao mesmo tempo (05/12/2026): todo Candidato é um Pokémon do
// banco, e o Simular joga todas as combinações. As lutas rodam num processo à parte (js/luta-worker.js, motor em js/motor.js), e o
// confronto inteiro fica no endereço da página.
(function(){
 'use strict';
 const SPRITES='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
 const ORDEM=['hp','atk','def','spAtk','spDef','speed'],ROTULOS=['HP','ATK','DEF','SP.ATK','SP.DEF','SPD'];
 // No tabuleiro cabem 5 de cada lado. O seu lado tem um banco de 25 (30 Pokémon no total, 05/12/2026), de onde saem os
 // Candidatos; o adversário, 10 no total.
 // Lutas por adversário pela chave de precisão (03/12/2026): Rápida 500, Normal 1.000, Precisa 10.000, igual nos dois modos.
 let LUTAS=1000,LUTAS_TOP=1000;const MAX_TIME=5,MAX_SEU=30,MAX_ADV=10;
 // Nível acima de 9.999 existe no jogo (11/12/2026: 7 do top 100, até Nv 12.176); teto de 200.000 em todas as ferramentas.
 const NIVEL_MAX=200000;
 // Faixa do ranking (03/12/2026): de/até pela posição no ranking do mês; o nome curto (rot) e a frase vêm de rotuloFaixa.
 // Até o 2.500º (05/12/2026): até o 100º os times são os da leitura de hora em hora (adversarios.json); do 101º em
 // diante vêm dos arquivos de treinadores (a leitura inteira, de 6 em 6 horas), baixados só quando a faixa passa do
 // 100º. A simulação contra a faixa joga no máximo contra 100 adversários.
 const MAX_POS=2500,MAX_FAIXA=100;
 let ranking=null,todosCache=null; // ranking: null | 'carregando' | 'erro' | {lidoEm, jogadores (com posicao, em ordem)}
 // A lista inteira: o top 100 da hora e, se já baixado, o resto do ranking (sem repetir quem está no top 100).
 function todos(){
  const top=adversarios?.jogadores||[];if(!ranking?.jogadores)return top;
  if(todosCache?.a!==adversarios||todosCache.r!==ranking){const tem=new Set(top.map(j=>j.nick.toLowerCase()));todosCache={a:adversarios,r:ranking,l:top.concat(ranking.jogadores.filter(j=>j.posicao>100&&!tem.has(j.nick.toLowerCase())))};}
  return todosCache.l;
 }
 const faixaPronta=()=>faixa.ate<=100||!!ranking?.jogadores;
 let faixa={de:1,ate:100,rot:'Top 100',frase:'o Top 100',de2:'do top 100'},faixaUrl=null;
 function rotuloFaixa(a,b){if(a===1&&(b===10||b===100))return {rot:`Top ${b}`,frase:`o Top ${b}`,de2:`do top ${b}`};if(a===b)return {rot:`${a}º`,frase:`o ${a}º`,de2:`do ${a}º`};return {rot:`${a}º ao ${b}º`,frase:`os times do ${a}º ao ${b}º`,de2:`do ${a}º ao ${b}º`};}
 // Os jogadores da faixa, com o índice (a) na lista inteira.
 // Você fora da faixa (04/12/2026): o seu próprio time não entra na simulação contra a faixa. O Simulador reconhece você
 // pelo nick (quando o time foi puxado pelo nick) ou por um Pokémon idêntico ao de alguém da faixa (espécie, IVs,
 // qualidade e shiny), que é o caso de quem cola as fichas.
 const assinatura=pk=>`${pk.especie}|${pk.ivs.join('_')}|${pk.qualidade}|${pk.shiny?1:0}`;
 let euCache=null;
 function euNaLista(){
  if(!adversarios&&!ranking?.jogadores)return new Set();
  const meus=lados[0].pecas.map(p=>assinatura(p.pk)),nick=String(lados[0].jogador||'').toLowerCase(),k=meus.join(';')+'|'+nick+'|'+(adversarios?.lidoEm||'')+'|'+(ranking?.lidoEm||'');
  if(euCache?.k!==k){const tenho=new Set(meus);euCache={k,nicks:new Set(todos().filter(j=>nick&&j.nick.toLowerCase()===nick||j.time.some(pk=>tenho.has(assinatura(pk)))).map(j=>j.nick))};}
  return euCache.nicks;
 }
 // Quem saiu da faixa por ser o seu time (para a nota do resultado).
 const foraDaFaixa=()=>!faixaPronta()?[]:todos().filter(j=>j.posicao>=faixa.de&&j.posicao<=faixa.ate&&euNaLista().has(j.nick));
 const naFaixa=()=>{if(!faixaPronta())return [];const eu=euNaLista();return todos().map((j,a)=>({j,a})).filter(x=>x.j.posicao>=faixa.de&&x.j.posicao<=faixa.ate&&!eu.has(x.j.nick)).slice(0,MAX_FAIXA);};
 // Contra quem o modo 'top' joga: a faixa do ranking (rot, frase, de2 e a chave k).
 function alvo(){const fora=foraDaFaixa();return {...faixa,k:`${faixa.de}-${faixa.ate}`+(faixa.ate>100?'@'+(ranking?.lidoEm||''):'')+(fora.length?'-sem-'+fora.map(j=>j.nick).join(','):'')};}
 // Modo da simulação: 'adv' (o adversário do tabuleiro) ou 'top' (cada um dos times do top 100).
 let modoSim='adv',ultimoTop=null,topVersao=0,topMais=false;
 const noCampo=lado=>lados[lado].pecas.filter(p=>p.casa!=null),maxLado=lado=>lado?MAX_ADV:MAX_SEU; // os dois lados: 5 no tabuleiro e o resto no banco (o adversário também, desde 04/12/2026)
 const $=id=>document.getElementById(id);
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const inteiro=new Intl.NumberFormat('pt-BR'),pct=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}),compacto=new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1}),decimal=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1});
 const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
 const T=window.PokeIdleTabuleiro,F=window.PokeIdleFraquezas;
 const TIPO_PT={NORMAL:'NORMAL',FIRE:'FOGO',WATER:'ÁGUA',ELECTRIC:'ELÉTRICO',GRASS:'PLANTA',ICE:'GELO',FIGHTING:'LUTADOR',POISON:'VENENO',GROUND:'TERRA',FLYING:'VOADOR',PSYCHIC:'PSÍQUICO',BUG:'INSETO',ROCK:'PEDRA',GHOST:'FANTASMA',DRAGON:'DRAGÃO',DARK:'SOMBRIO',STEEL:'AÇO',FAIRY:'FADA'};
 const tipoPt=t=>TIPO_PT[t]||t,golpePt=n=>String(n).replace(/^(Z-Move|TM) ([A-Z]+)$/,(m,k,t)=>k+' '+tipoPt(t));
 let central=null,adversarios=null,worker=null,simId=0;
 // Estado. lados[0] = o seu (embaixo), lados[1] = o adversário (em cima). Cada peça: {id, pk, casa, cands}.
 // Um pk: {especie, nivel, potencia, qualidade, shiny, ivs[6], refino[6], zmove, fisico, zInicial, dono}. zInicial: o
 // Z-Move é o TM do inicial (300.000 abates, metade do dano), só quando o jogo marca (zmoveInicial); nunca deduzido.
 // desmoralizado: true só quando o perfil lido traz a marca (nos outros o campo não existe).
 // cands (só no seu lado, só em quem está no tabuleiro): os ids das peças do banco que são Candidatos daquela casa.
 const lados=[{pecas:[],jogador:null},{pecas:[],jogador:null}];
 let seqPeca=0;
 const nova=(pk,casa=null)=>({id:++seqPeca,pk,casa,cands:[]});
 const pecaDe=id=>lados[0].pecas.find(p=>p.id===id);
 const candsDe=p=>(p.cands||[]).map(pecaDe).filter(c=>c&&c!==p);
 const opcoesDe=p=>[p,...candsDe(p)];
 // Em quantas casas a peça é Candidato.
 const casasDoCand=p=>lados[0].pecas.filter(x=>x.casa!=null&&(x.cands||[]).includes(p.id)).length;
 // Só quem está no tabuleiro tem Candidatos, e só os que ainda existem. O adversário não tem.
 function normalizar(){
  const ids=new Set(lados[0].pecas.map(p=>p.id));
  for(const p of lados[0].pecas)p.cands=p.casa==null?[]:[...new Set(p.cands||[])].filter(id=>ids.has(id)&&id!==p.id);
  for(const p of lados[1].pecas)p.cands=[];
 }
 // Os times que o Simular joga: todas as combinações do titular e dos Candidatos de cada casa, menos as que repetem o
 // mesmo Pokémon do banco. O primeiro é sempre o time titular.
 function versoesDoTime(){
  const campo=noCampo(0),ops=campo.map(opcoesDe),lista=[],usados=new Set(),ps=[];
  const ir=i=>{if(i===campo.length){lista.push(ps.slice());return;}for(const o of ops[i]){if(usados.has(o.id))continue;usados.add(o.id);ps.push(o);ir(i+1);ps.pop();usados.delete(o.id);}};
  ir(0);return {casas:campo.map(p=>p.casa),lista};
 }
 // Quantos times são, sem montar a lista (só os Pokémon que aparecem em mais de uma casa precisam ser seguidos).
 function contarTimes(){
  const ops=noCampo(0).map(p=>opcoesDe(p).map(o=>o.id)),vezes=new Map();for(const l of ops)for(const id of l)vezes.set(id,(vezes.get(id)||0)+1);
  const livres=ops.map(l=>l.filter(id=>vezes.get(id)===1).length),comuns=ops.map(l=>l.filter(id=>vezes.get(id)>1)),usados=new Set();
  const ir=i=>{if(i===ops.length)return 1;let n=livres[i]?livres[i]*ir(i+1):0;for(const id of comuns[i]){if(usados.has(id))continue;usados.add(id);n+=ir(i+1);usados.delete(id);}return n;};
  return ops.length?ir(0):0;
 }
 // Tornar titular: o Candidato vai para a casa e o titular de antes vira Candidato dela (e vai para o banco, ou para a
 // casa de onde o outro saiu).
 function tornarTitular(t,c){
  if(!t||!c||t===c||t.casa==null)return;
  const daCasa=[...t.cands.filter(id=>id!==c.id),t.id],doOutro=(c.cands||[]).filter(id=>id!==t.id),casa=t.casa;
  t.casa=c.casa;c.casa=casa;c.cands=daCasa;t.cands=doOutro;
 }
 // Tirar do time: sai também das casas em que era Candidato (o texto do Desfazer diz de quantas).
 function tirarDoTime(lado,i){
  const ps=lados[lado].pecas,p=ps[i];if(!p)return;const n=lado===0?casasDoCand(p):0;
  guardarDesfazer(`${nomeDe(p.pk)} tirado do time${n?` (era Candidato em ${n} ${n===1?'casa':'casas'})`:''}.`);
  ps.splice(i,1);if(lado===1)lados[1].jogador=null;
 }
 let dlgAlvo=null,dlgModo='lista',ultimo=null,origem=null,focoCasa='0:2';

 // ---- foco: a tela é redesenhada a cada mudança; o foco volta para o mesmo controle pela chave dele.
 const chaveDe=e=>!e||e===document.body?null:e.dataset?.casa!=null?`c${e.dataset.lado}:${e.dataset.casa}`:e.id||e.getAttribute('aria-label')||e.textContent;
 const guardarFoco=()=>chaveDe(document.activeElement);
 function voltarFoco(k){if(!k||document.activeElement&&document.activeElement!==document.body&&document.contains(document.activeElement))return;
  const alvo=[...document.querySelectorAll('button,input,select,textarea,summary,[tabindex]')].find(e=>chaveDe(e)===k);alvo?.focus({preventScroll:true});}

 // ---- Pokémon
 const especie=pk=>central.species.get(pk.especie);
 const INICIAIS=new Set([1,2,3,4,5,6,7,8,9,3003,3006,9006,3009]); // as espécies que podem ter o TM do inicial
 const nomeDe=pk=>especie(pk)?.n||'?';
 const copia=pk=>({...pk,ivs:[...pk.ivs],refino:[...pk.refino]});
 function doTop(pk,dono){return {especie:pk.especie,nivel:pk.nivel,potencia:pk.potencia,qualidade:pk.qualidade,shiny:pk.shiny,ivs:[...pk.ivs],refino:[...pk.refino],zmove:pk.zmove||null,fisico:pk.fisico===true,zInicial:!!pk.zmove&&pk.zInicial===true,...(pk.desmoralizado===true?{desmoralizado:true}:{}),dono};}
 function daFicha(texto){
  const s=PokeIdleFicha.parse(texto);
  if(!s.nome)return {erro:'Não achei a espécie no texto. Copie de novo pelo botão Copiar p/ ChatGPT.'};
  const e=[...central.species.values()].find(x=>norm(x.n)===norm(s.nome));
  if(!e)return {erro:`Espécie desconhecida: ${s.nome}.`};
  if(!ORDEM.every(k=>Number.isInteger(s.ivs[k]))||!s.level||!s.potencia||!s.quality)return {erro:'Faltam números na ficha (nível, potência, qualidade ou algum IV). Copie o texto inteiro.'};
  const z=String(texto).match(/Z-Move:\s*Z-Move\s+([A-Z]+)/i);
  const pk={especie:e.id,nivel:s.level,potencia:s.potencia,qualidade:s.quality,shiny:s.shiny,ivs:ORDEM.map(k=>s.ivs[k]),refino:ORDEM.map(k=>s.refinoActual?.[k]||0),
   zmove:z?z[1].toUpperCase():null,fisico:/Categoria:\s*F[ií]sico/i.test(texto),zInicial:!!z&&/TM do Inicial|Starter TM|TM del Inicial/i.test(texto),dono:null};
  if(!pkValido(pk))return {erro:'Algum número da ficha está fora do que o jogo permite (nível de 1 a 200.000, potência P1 a P5, qualidade de 0,8 a 1,8, IV de 1 a 32). Copie a ficha de novo.'};
  return {pk};
 }
 // Stats pela regra da ficha; na luta, no nível do PvP (150 × (nível ÷ 150)^0,45, conferido nas fitas).
 const nivelPvp=n=>n<=150?n:Math.round(150*Math.pow(n/150,.45));
 function statsDe(pk,nivel=pk.nivel){const r=PokeIdlePvePower.calcular({level:nivel,potencia:pk.potencia,quality:pk.qualidade,shiny:pk.shiny,ivs:Object.fromEntries(ORDEM.map((k,i)=>[k,pk.ivs[i]])),refino:Object.fromEntries(ORDEM.map((k,i)=>[k,pk.refino[i]]))},especie(pk));return r?r.stats:null;}
 const alcanceDe=pk=>T.alcance(especie(pk));
 // Pokémon que o motor consegue lutar: espécie do catálogo e números inteiros no tamanho real (revisão de 02/12/2026).
 const inteiroEntre=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
 function pkValido(pk){
  return !!pk&&central.species.has(pk.especie)&&inteiroEntre(pk.nivel,1,NIVEL_MAX)&&inteiroEntre(pk.potencia,1,5)&&pk.qualidade>=.8&&pk.qualidade<=1.8
   &&Array.isArray(pk.ivs)&&pk.ivs.length===6&&pk.ivs.every(v=>inteiroEntre(v,1,32))&&Array.isArray(pk.refino)&&pk.refino.length===6&&pk.refino.every(v=>inteiroEntre(v,0,9999))&&!!statsDe(pk,nivelPvp(pk.nivel));
 }
 // A espécie e as que vêm depois dela (evoluções e Megas); evoluir para trás não vale.
 function evolucoes(id){
  const lista=[],visto=new Set(),ir=x=>{if(visto.has(x)||!central.species.has(x))return;visto.add(x);lista.push(x);for(const f of central.species.get(x).evo||[])ir(f);for(const m of central.megas.get(x)||[])ir(m);};
  ir(id);return lista;
 }
 const codPk=pk=>[pk.especie,pk.nivel,pk.potencia,pk.qualidade,pk.shiny?1:0,pk.ivs.join('_'),pk.refino.join('_'),(pk.zmove?(pk.zInicial?'TM':'')+pk.zmove:''),pk.fisico?1:0,pk.dono||''].join('-')+(pk.desmoralizado===true?'-desmoralizado':''); // TM do inicial: "TM" + tipo

 // ---- sprite, etiquetas e avisos
 function sprite(pk,cls='sprite small'){
  // A arte do próprio jogo primeiro (03/12/2026: o shiny do jogo é outro, como o Mega Blaziken azul); sem ela, o PokeAPI.
  const id=central.spriteId(pk.especie),look=window.PI_SPRITES?.[pk.especie]?.[pk.shiny?1:0],img=el('img',cls);img.alt='';img.loading=/peca|fantasma/.test(cls)?'eager':'lazy';img.draggable=false;
  const pokeapi=id?`${SPRITES}${pk.shiny?'shiny/':''}${id}.png`:null;
  img.onerror=()=>{if(look&&pokeapi&&img.src!==pokeapi)img.src=pokeapi;else img.replaceWith(el('span','nosprite small','?'));};
  if(look)img.src=`../sprites/${look}.webp`;else if(pokeapi)img.src=pokeapi;else queueMicrotask(img.onerror);
  return img;
 }
 const tipoTag=t=>el('span',`type type-${t}`,tipoPt(t));
 function tipos(list){const box=el('div','types');for(const t of list||[])box.append(tipoTag(String(t).toUpperCase()));return box;}
 const resumo=pk=>`${nomeDe(pk)} · Nv ${inteiro.format(pk.nivel)}${pk.shiny?' · shiny':''}${pk.zmove?` · ${pk.zInicial?'TM do inicial':'Z-Move'} ${tipoPt(pk.zmove)}`:''}${pk.desmoralizado===true?' · Desmoralizado, causa 10% menos dano':''}${pk.dono?` · do ${pk.dono}`:''}`;
 // Desmoralizado (no jogo a marca é permanente), do jeito do jogo: "▼" pequeno no canto da casa, do banco e na fileira da
 // ficha; na ficha, a etiqueta com o que é.
 function marcar(box,pk){if(pk.desmoralizado!==true)return;const m=el('span','desmotag','▼');m.setAttribute('aria-hidden','true');box.append(m);box.classList.add('temmenos');}
 // Avisos de montar o time aparecem no painel da esquerda, perto da ação; os da simulação, na coluna da direita.
 let avisoTimer=null;
 function aviso(texto){const a=$('cmp-aviso');a.textContent=texto;clearTimeout(avisoTimer);if(texto)avisoTimer=setTimeout(()=>{a.textContent='';},6000);}
 function avisoSim(texto){$('simstatus').textContent=texto;}
 // Desfazer: a última remoção ou troca.
 let desfazerEstado=null,desfazerTimer=null;
 function guardarDesfazer(texto){desfazerEstado=JSON.stringify(lados);$('desfazer-texto').textContent=texto;$('desfazer').hidden=false;clearTimeout(desfazerTimer);desfazerTimer=setTimeout(()=>{$('desfazer').hidden=true;desfazerEstado=null;},20000);}

 // ---- tabuleiro e bancos
 function rotuloCasa(lado,casa,quem){
  const c=T.CASAS[casa],mesmas=T.CASAS.filter(x=>x.fileira===c.fileira).map(x=>T.noMapa(x.casa,lado).cx).sort((a,b)=>a-b),col=mesmas.indexOf(T.noMapa(casa,lado).cx)+1;
  const onde=`${lado?'Casa do adversário':'Sua casa'}, fileira ${c.fileira+1}${c.fileira===0?' (frente)':''}, ${col}ª da esquerda`;
  if(!quem)return `${onde}, vazia`;const p=lados[quem.lado].pecas[quem.i];const cs=quem.lado===0?candsDe(p):[];
  return `${onde}: ${resumo(p.pk)}${cs.length?`, com ${cs.length} ${cs.length===1?'Candidato':'Candidatos'}: ${cs.map(c=>nomeDe(c.pk)).join(', ')}`:''}`;
 }
 const BANCO={1:['11,8','12,8','11,9','12,9','17,8','18,8','17,9','18,9'],0:['11,16','12,16','11,17','12,17','17,16','18,16','17,17','18,17','11,13','18,13']};
 function desenhar(){
  const k=guardarFoco(),tab=$('tabuleiro');tab.replaceChildren();
  const ocupada=new Map();
  lados.forEach((l,lado)=>l.pecas.forEach((p,i)=>{if(p.casa!=null){const m=T.noMapa(p.casa,lado);ocupada.set(`${m.cx},${m.cy}`,{lado,i});}}));
  // Bancos nos cantos vazios do tabuleiro (02/12/2026): o do adversário nos de cima, o seu nos de baixo e, da 9ª reserva
  // em diante, nas pontas vazias da sua frente.
  const reservas=lados.map(l=>l.pecas.filter(p=>p.casa==null).length),vagas={0:[],1:[]};
  for(let cy=T.linhas[0];cy<=T.linhas[1];cy++)for(let cx=T.colunas[0];cx<=T.colunas[1];cx++){
   const lado=cy>=13?0:1,casa=T.casaDaTile(cx,cy,lado);
   if(casa==null){const k=BANCO[lado].indexOf(`${cx},${cy}`);
    if(k<0||(k>=8&&reservas[lado]<=8)){tab.append(el('div','tile vazio'));continue;}
    const v=el('div',`tile bancocasa lado${lado}`);v.dataset.banco=String(lado);v.dataset.ordem=String(k);v.setAttribute('role','group');v.setAttribute('aria-label',lado?'Banco do adversário':'Seu banco');vagas[lado].push(v);tab.append(v);continue;}
   const b=el('button',`tile casa lado${lado}${cy===13?' frente':''}`);b.type='button';b.dataset.lado=String(lado);b.dataset.casa=String(casa);b.dataset.cx=String(cx);b.dataset.cy=String(cy);
   b.tabIndex=focoCasa===`${lado}:${casa}`?0:-1;
   const quem=ocupada.get(`${cx},${cy}`);
   b.setAttribute('aria-label',rotuloCasa(lado,casa,quem));
   if(quem){const p=lados[quem.lado].pecas[quem.i];b.append(sprite(p.pk,'sprite peca'));marcar(b,p.pk);
    // Casa com Candidatos: o titular e, no canto, quantos Candidatos ela testa.
    {const n=quem.lado===0?candsDe(p).length:0;if(n){const m=el('span','maiscand',`+${n}`);m.setAttribute('aria-hidden','true');b.append(m);b.classList.add('temcand');}}
    if(fichaAberta()&&ficha.lado===quem.lado&&(ficha.i===quem.i||quem.lado===0&&ficha.vaga===p.id))b.classList.add('selecionada');b.classList.add('tempeca');arrastavel(b,quem.lado,quem.i);}
   b.addEventListener('click',()=>{if(Date.now()<ignorarCliqueAte)return;focoCasa=`${lado}:${casa}`;clicarCasa(lado,casa,quem,b);});
   b.addEventListener('focus',()=>{focoCasa=`${lado}:${casa}`;});
   tab.append(b);
  }
  for(const lado of [0,1]){
   const cantos=vagas[lado].sort((a,b)=>a.dataset.ordem-b.dataset.ordem);let n0=0;
   // Do 11º do seu banco em diante, a fileira de baixo do tabuleiro (05/12/2026: o banco vai até 25).
   const extra=lado===0?$('bancoextra'):null;if(extra)extra.replaceChildren();
   lados[lado].pecas.forEach((p,i)=>{if(p.casa!=null)return;const banco=cantos[n0++]||extra;if(!banco)return;// Só o sprite, para o banco caber numa linha mesmo com reservas (02/12/2026); o nome fica no title e no rótulo.
    const nc=lado===0?casasDoCand(p):0,emCasas=nc?`Candidato em ${nc} ${nc===1?'casa':'casas'}`:'';
    const b=el('button','pecabanco'+(nc?' ecand':''));b.type='button';b.title=nomeDe(p.pk)+(nc?` · ${emCasas}`:'');b.append(sprite(p.pk));marcar(b,p.pk);
    if(fichaAberta()&&ficha.lado===lado&&ficha.i===i)b.classList.add('selecionada');
    b.setAttribute('aria-label',`${resumo(p.pk)}, no banco${nc?`, ${emCasas}`:''}. Abrir a ficha; arraste para uma casa para posicionar`);
    b.addEventListener('click',()=>{if(Date.now()<ignorarCliqueAte)return;if(fichaDe(lado,i))fecharFicha();else abrirFicha(lado,i,null,b);});arrastavel(b,lado,i);banco.append(b);});
   {const n=noCampo(lado).length,res=lados[lado].pecas.length-n;$(lado?'contaB':'contaA').textContent=`${n}/${MAX_TIME}${res?` · +${res}`:''}`;$(lado?'contaB':'contaA').title=res?`${res} no banco${lado?', de reserva: não entram na simulação':': só entra na simulação quem for Candidato de uma casa'}`:'';}
   if(extra)extra.hidden=!extra.childElementCount;
  }
  if(!$('cmp-painel').hidden)posicionar(false);
  voltarFoco(k);
 }
 // Clique numa casa: a ocupada abre a ficha, e a vazia abre "Adicionar Pokémon". Mudar de casa é só arrastando
 // (07/12/2026: saiu o clicar no Pokémon e depois na casa).
 // Clicar de novo no Pokémon da ficha aberta fecha a ficha (03/12/2026).
 const fichaDe=(lado,i)=>fichaAberta()&&ficha.lado===lado&&ficha.i===i;
 function fecharFicha(){ficha=null;mostrar('p-vazio');}
 // Uma peça vai para a casa de outra (arrasto). Duas do tabuleiro trocam de casa e cada uma leva os seus
 // Candidatos; quem vem do banco assume a casa com os Candidatos dela, e quem estava lá vai para o banco.
 // Voltar ao banco: a casa fica vazia e os Candidatos dela se soltam (com Desfazer, quando havia algum).
 function paraOBanco(p){
  if(p.casa==null)return;const n=(p.cands||[]).length;
  if(n)guardarDesfazer(`${nomeDe(p.pk)} voltou ao banco e a casa ficou sem ${n===1?'o Candidato':`os ${n} Candidatos`}.`);
  p.casa=null;p.cands=[];
 }
 function moverPara(p,casa,outra){
  if(outra){if(p.casa==null){p.cands=(outra.cands||[]).filter(id=>id!==p.id);outra.cands=[];}outra.casa=p.casa;}
  p.casa=casa;
 }
 function clicarCasa(lado,casa,quem,origemEl){
  if(quem&&fichaDe(quem.lado,quem.i)){fecharFicha();return;}
  // Com a ficha de um Candidato aberta, clicar na casa dele fecha a ficha (não troca o titular: isso é o "Tornar titular").
  if(quem&&fichaAberta()&&ficha.lado===0&&lado===0&&ficha.vaga===lados[0].pecas[quem.i].id){fecharFicha();return;}
  if(quem){abrirFicha(quem.lado,quem.i,null,origemEl);return;}
  // Casa vazia do adversário (04/12/2026): abre o Adicionar também, para montar com fichas coladas o time de quem não
  // está no top 100. Com 5 no tabuleiro, o novo vai para o banco do adversário (reserva que não luta: serve para trocar
  // quem entra). Só no modo de um adversário; contra a faixa o tabuleiro de cima não é editado.
  if(lado===1){if(modoSim==='top')return;if(lados[1].pecas.length>=MAX_ADV)aviso(`O adversário já tem ${MAX_ADV} Pokémon. Tire um para adicionar outro.`);else abrirDialogo({tipo:'novo',lado:1,casa:noCampo(1).length<MAX_TIME?casa:null},origemEl);return;}
  if(lados[0].pecas.length>=MAX_SEU)aviso(`Já são ${MAX_SEU} Pokémon (5 no tabuleiro e 25 no banco). Tire um para adicionar outro.`);else abrirDialogo({tipo:'novo',lado:0,casa:noCampo(0).length<MAX_TIME?casa:null},origemEl);
 }
 // Setas: andam pelas casas do tabuleiro (uma só casa entra no Tab).
 function teclasTabuleiro(e){
  const at=e.target.closest?.('.tile.casa');if(!at)return;
  const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];if(!d)return;e.preventDefault();
  let x=Number(at.dataset.cx),y=Number(at.dataset.cy);
  for(let n=0;n<10;n++){x+=d[0];y+=d[1];const prox=$('tabuleiro').querySelector(`.tile.casa[data-cx="${x}"][data-cy="${y}"]`);if(prox){at.tabIndex=-1;prox.tabIndex=0;prox.focus();return;}}
 }
 // Posição padrão (30/12/2026): a automática do jogo. Na ordem do time, cada um na primeira casa livre do seu alcance.
 const posicaoDoJogo=pks=>T.automaticas(pks.map(()=>null),pks.map(alcanceDe));
 function automatica(lado){
  const ps=lados[lado].pecas,reservas=ps.filter(p=>p.casa==null).slice(0,Math.max(0,MAX_TIME-noCampo(lado).length)),entram=ps.filter(p=>p.casa!=null||reservas.includes(p));
  const casas=posicaoDoJogo(entram.map(p=>p.pk));
  entram.forEach((p,i)=>p.casa=casas[i]);atualizar();
 }

 // ---- arrastar (mouse ou dedo): do banco para uma casa, de casa para casa (troca com quem estiver lá) e de volta ao
 // banco, sempre no mesmo lado. Sem arrastar, o clique abre a ficha. Um dedo por vez.
 let arrasto=null,ignorarCliqueAte=0;
 function arrastavel(node,lado,i){node.addEventListener('pointerdown',e=>{if(e.button!==0||arrasto)return;arrasto={lado,i,x:e.clientX,y:e.clientY,id:e.pointerId,node,ativo:false,fantasma:null,alvo:null};});}
 // A casa ou o banco do mesmo lado embaixo do ponto (o lado vem do arrasto, que já pode ter terminado).
 function alvoDoPonto(x,y,ladoArrasto){const t=document.elementFromPoint(x,y)?.closest('[data-casa],[data-banco],[data-lixeira]');if(!t)return null;if(t.dataset.lixeira!=null)return t;const lado=Number(t.dataset.lado??t.dataset.banco);return lado===ladoArrasto?t:null;}
 function lixeira(mostrar){const l=$('lixeira');if(mostrar===!l.hidden)return;if(mostrar){l.hidden=false;l.animate?.([{opacity:0,transform:`translate(-50%,${celular()?-12:12}px)`},{opacity:1,transform:'translate(-50%,0)'}],{duration:180,easing:EASE});}else l.hidden=true;}
 const moverFantasma=(f,x,y)=>{f.style.transform=`translate3d(${x-28}px,${y-64}px,0)`;};
 const soltaveis=lado=>document.querySelectorAll(`[data-banco="${lado}"]`);
 function limparArrasto(a){a.node.classList.remove('arrastando');document.body.classList.remove('arrastando-agora');for(const e of soltaveis(a.lado))e.classList.remove('soltavel');lixeira(false);a.alvo?.classList.remove('alvo');try{a.node.releasePointerCapture?.(a.id);}catch{}}
 document.addEventListener('pointermove',e=>{
  const a=arrasto;if(!a||e.pointerId!==a.id)return;
  if(!a.ativo){if(Math.hypot(e.clientX-a.x,e.clientY-a.y)<6)return;a.ativo=true;a.fantasma=sprite(lados[a.lado].pecas[a.i].pk,'fantasma');document.body.append(a.fantasma);
   a.node.classList.add('arrastando');document.body.classList.add('arrastando-agora');for(const e of soltaveis(a.lado))e.classList.add('soltavel');lixeira(true);try{a.node.setPointerCapture?.(a.id);}catch{}}
  e.preventDefault();moverFantasma(a.fantasma,e.clientX,e.clientY);
  const alvo=alvoDoPonto(e.clientX,e.clientY,a.lado);if(alvo!==a.alvo){a.alvo?.classList.remove('alvo');alvo?.classList.add('alvo');a.alvo=alvo;}
 },{passive:false});
 document.addEventListener('pointerup',e=>{
  const a=arrasto;if(!a||e.pointerId!==a.id)return;arrasto=null;if(!a.ativo)return;
  // O alvo antes de limpar: limpar esconde a área de tirar, que deixaria de estar embaixo do ponteiro.
  const alvo=alvoDoPonto(e.clientX,e.clientY,a.lado);
  limparArrasto(a);ignorarCliqueAte=Date.now()+350;
  if(!alvo){
   // Soltou fora: a figura volta para onde saiu e some.
   const r=a.node.getBoundingClientRect(),f=a.fantasma;f.classList.add('volta');moverFantasma(f,r.left+r.width/2,r.top+r.height/2);
   const fim=()=>f.remove();f.addEventListener('transitionend',fim,{once:true});setTimeout(fim,260);return;
  }
  a.fantasma.remove();
  const ps=lados[a.lado].pecas,p=ps[a.i];
  aviso('');
  if(alvo.dataset.lixeira!=null){tirarDoTime(a.lado,a.i);if(fichaAberta()&&ficha.lado===a.lado){ficha=null;mostrar('p-vazio');}fecharDialogo();atualizar();return;}
  // A peça mudou de lugar: a ficha e o diálogo abertos nesse lado apontavam para a posição de antes.
  if(fichaAberta()&&ficha.lado===a.lado&&ficha.vaga){ficha=null;mostrar('p-vazio');}if(dlgAlvo?.tipo==='cand')fecharDialogo();
  if(alvo.dataset.casa==null)paraOBanco(p);
  else{const casa=Number(alvo.dataset.casa),outra=ps.find(x=>x!==p&&x.casa===casa);
   if(!outra&&p.casa==null&&noCampo(a.lado).length>=MAX_TIME){aviso('O tabuleiro já tem 5: solte em cima de um para trocar, ou devolva um ao banco.');return;}
   moverPara(p,casa,outra);focoCasa=`${a.lado}:${casa}`;}
  atualizar();
 });
 // O arrastar nativo das imagens cancelaria o nosso.
 document.addEventListener('dragstart',e=>{if(e.target.closest?.('.tabuleiro,.banco'))e.preventDefault();});
 function cancelarArrasto(){const a=arrasto;arrasto=null;if(a){limparArrasto(a);a.fantasma?.remove();}}
 document.addEventListener('pointercancel',cancelarArrasto);

 // ---- transições (02/12/2026), as mesmas do Precificador (app.js, transicao): a troca acontece na hora e cada bloco anima a
 // partir de onde estava. O que aparece entra com fade; o que muda de tamanho cresce até o novo e o conteúdo surge por cima;
 // o que muda de lugar desliza. Curto, só posição, tamanho e opacidade, sem depender do ajuste de animações do sistema.
 const EASE='cubic-bezier(.2,0,0,1)',blocos=()=>[document.querySelector('.arenaboard'),document.querySelector('.arenasim')];
 const visivel=e=>e&&!e.hidden&&e.getClientRects().length>0;
 function transicao(fn){
  const bs=blocos(),antes=new Map(bs.map(e=>[e,visivel(e)?e.getBoundingClientRect():null]));
  if(Element.prototype.getAnimations)for(const e of bs)for(const x of [e,...e.children])for(const an of x.getAnimations())an.cancel();
  fn();
  if(!Element.prototype.animate)return;
  for(const e of bs){
   const a=antes.get(e);if(!visivel(e))continue;const b=e.getBoundingClientRect();
   if(!a){e.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:280,easing:EASE});continue;}
   const dx=a.left-b.left,dy=a.top-b.top,mudou=Math.abs(a.width-b.width)>2||Math.abs(a.height-b.height)>2;
   if(mudou)e.animate([{width:a.width+'px',height:a.height+'px',overflow:'hidden'},{width:b.width+'px',height:b.height+'px',overflow:'hidden'}],{duration:320,easing:EASE});
   if(Math.abs(dx)>1||Math.abs(dy)>1)e.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:320,easing:EASE,composite:'add'});
   if(mudou)for(const c of e.children)c.animate([{opacity:0},{opacity:1}],{duration:200,delay:60,easing:EASE,fill:'backwards'});
  }
 }
 // ---- painel flutuante (02/12/2026): a ficha e o "Adicionar" abrem por cima do tabuleiro, colados na peça (ou em quem
 // abriu); no celular sobem de baixo (tela de baixo), com um véu atrás. Fecha no ✕, com Esc, clicando fora ou, no
 // celular, arrastando para baixo. O foco volta para quem abriu.
 const celular=()=>innerWidth<821;
 const FORA=['header.top','.pagehead','.arenaboard','.arenasim','footer'];
 // Com o tutorial aberto, quem trava e solta a página é ele: a ficha não mexe nisso nem fecha por clique fora.
 const emTour=()=>!!document.querySelector('.tour');
 function ancora(){
  if(fichaAberta()){const p=lados[ficha.lado].pecas[ficha.i];
   if(p&&p.casa!=null){const t=$('tabuleiro').querySelector(`.tile.casa[data-lado="${ficha.lado}"][data-casa="${p.casa}"]`);if(t)return t;}
   // A ficha de um Candidato aberta pela casa fica colada na casa.
   const t=ficha.lado===0&&ficha.vaga?pecaDe(ficha.vaga):null;
   if(t&&t.casa!=null){const e=$('tabuleiro').querySelector(`.tile.casa[data-lado="0"][data-casa="${t.casa}"]`);if(e)return e;}
   const b=document.querySelector(`[data-banco="${ficha.lado}"] .pecabanco.selecionada`);if(b)return b;}
  if(origem){const e=[...document.querySelectorAll('button')].find(b=>chaveDe(b)===origem);if(e)return e;}
  return $('tabuleiro');
 }
 // Enquanto o painel fecha (a animação), redesenhar o tabuleiro não pode travar a página de novo: o foco volta para ela.
 let fechando=false;
 function posicionar(entrar){
  if(fechando)return;
  const pn=$('cmp-painel'),veu=$('cmp-veu'),folha=celular();
  if(!emTour())for(const q of FORA)for(const e of document.querySelectorAll(q))e.inert=folha;
  pn.classList.toggle('folha',folha);veu.hidden=!folha;
  if(folha){pn.style.left='';pn.style.top='';
   if(entrar&&pn.animate){pn.animate([{transform:'translateY(100%)'},{transform:'none'}],{duration:280,easing:EASE});veu.animate([{opacity:0},{opacity:1}],{duration:200,easing:EASE});}
   return;}
  const a=ancora().getBoundingClientRect(),w=pn.offsetWidth,vw=document.documentElement.clientWidth;
  let x=a.right+10,origemX='left';
  if(x+w>vw-16){x=a.left-10-w;origemX='right';if(x<16){x=Math.max(16,vw-16-w);origemX='center';}}
  const y=Math.max(8,Math.min(a.top-8,innerHeight-pn.offsetHeight-8)),antes=entrar?null:pn.getBoundingClientRect();
  pn.style.left=`${Math.round(x+scrollX)}px`;pn.style.top=`${Math.round(y+scrollY)}px`;
  if(!pn.animate)return;
  if(entrar){pn.style.transformOrigin=`${origemX} top`;pn.animate([{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none'}],{duration:180,easing:EASE});}
  else if(antes){const dx=antes.left-x,dy=antes.top-y;if(Math.abs(dx)>1||Math.abs(dy)>1)pn.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:220,easing:EASE});}
 }
 function fecharPainel(desde=0){
  const pn=$('cmp-painel'),veu=$('cmp-veu');
  const fim=()=>{fechando=false;pn.hidden=true;veu.hidden=true;pn.style.transform='';if(!emTour())for(const q of FORA)for(const e of document.querySelectorAll(q))e.inert=false;};
  if(!pn.animate){fim();return;}
  fechando=true;for(const an of pn.getAnimations())an.cancel();
  const an=pn.classList.contains('folha')?pn.animate([{transform:`translateY(${desde}px)`},{transform:'translateY(100%)'}],{duration:200,easing:'cubic-bezier(.4,0,1,1)'})
   :pn.animate([{opacity:1},{opacity:0,transform:'scale(.98)'}],{duration:120,easing:'ease-out'});
  if(!veu.hidden)veu.animate([{opacity:1},{opacity:0}],{duration:200});
  an.onfinish=fim;
  // Fora da tela o painel já não conta para o foco nem para o leitor de tela.
  for(const q of FORA)for(const e of document.querySelectorAll(q))e.inert=false;
 }
 function mostrar(id,origemEl,desde=0){
  const pn=$('cmp-painel'),estava=!pn.hidden;
  if(id==='p-vazio'){if(estava)fecharPainel(desde);const k=origem;origem=null;desenhar();if(k)setTimeout(()=>{const e=[...document.querySelectorAll('button')].find(b=>chaveDe(b)===k);e?.focus({preventScroll:true});},0);return;}
  for(const an of pn.getAnimations?.()||[])an.cancel();
  for(const x of ['dlg','ficha'])$(x).hidden=x!==id;
  if(origemEl)origem=chaveDe(origemEl);
  fechando=false;pn.hidden=false;posicionar(!estava);
  $(id==='dlg'?'dlg-titulo':'ficha-titulo').focus({preventScroll:true});
 }
 const fichaAberta=()=>ficha&&!$('ficha').hidden;

 // ---- a ficha: a do seu lado se edita (rascunho, aplicado em "Aplicar"); a do adversário é só para ler.
 // base: a espécie de quando a ficha abriu (ou da ficha colada), de onde partem as evoluções permitidas.
 // vaga: o id do titular da casa pela qual a ficha foi aberta (a dele mesmo, ou a de um Candidato dele); null na ficha
 // aberta pelo banco.
 let ficha=null; // {lado, i, vaga, rascunho, base}
 function abrirFicha(lado,i,vaga=null,origemEl=null){
  const p=lados[lado].pecas[i];if(!p)return;const pk=p.pk;
  if(lado!==0)vaga=null;else if(p.casa!=null)vaga=p.id;else{const t=vaga!=null?pecaDe(vaga):null;vaga=t&&t.casa!=null&&t.cands.includes(p.id)?t.id:null;}
  ficha={lado,i,vaga,rascunho:copia(pk),base:pk.especie};$('f-erro').hidden=true;$('f-texto').value='';$('f-colar').open=false;
  $('ficha-titulo').textContent=lado?(lados[1].jogador?`Time do ${lados[1].jogador}`:'Adversário'):'Seu time';
  $('f-colar').hidden=lado!==0;
  preencherFicha();mostrar('ficha',origemEl);desenhar();
 }
 let notas=null;
 const notaDe=pk=>{if(!window.PokeIdleNota)return null;notas??=PokeIdleNota.create(central.species);const o=a=>Object.fromEntries(ORDEM.map((k,i)=>[k,a[i]]));return notas.nota(pk.especie,{ivs:o(pk.ivs),refino:o(pk.refino),quality:pk.qualidade,potencia:pk.potencia,shiny:pk.shiny});};
 const mudou=()=>{const p=lados[ficha.lado].pecas[ficha.i];return p&&codPk({...ficha.rascunho,dono:null})!==codPk({...p.pk,dono:null});};
 // A fileira da casa na ficha: o titular e cada Candidato; clicar abre a ficha dele.
 function fileiraDaVaga(){
  const box=$('ficha-vaga');box.replaceChildren();const t=ficha.lado===0&&ficha.vaga!=null?pecaDe(ficha.vaga):null,cs=t?candsDe(t):[];
  box.hidden=!cs.length;if(!cs.length)return;
  box.append(el('span','vagarot','Nesta casa'));
  const ps=lados[0].pecas,atual=ps[ficha.i];
  for(const o of [t,...cs]){
   const b=el('button','vagaop');b.type='button';b.setAttribute('aria-pressed',String(o===atual));b.title=resumo(o.pk);
   b.append(sprite(o.pk),el('span','vaganome',nomeDe(o.pk)));marcar(b,o.pk);if(o===t)b.append(el('small',null,'titular'));
   b.setAttribute('aria-label',`${nomeDe(o.pk)}, ${o===t?'titular':'Candidato'} desta casa`);
   b.addEventListener('click',()=>{if(o!==atual)abrirFicha(0,ps.indexOf(o),t.id);});box.append(b);
  }
 }
 function preencherFicha(){
  const k=guardarFoco(),r=ficha.rascunho,e=especie(r),so=ficha.lado!==0,p=lados[ficha.lado].pecas[ficha.i];
  // Topo: nome, nível, tipos e de quem é; embaixo, a fileira da casa (titular e Candidatos) quando há Candidatos.
  const topo=$('ficha-topo');topo.replaceChildren();const nome=el('div','fnome');
  const titular=ficha.lado===0&&ficha.vaga!=null?pecaDe(ficha.vaga):null,eCand=!!titular&&!!p&&titular!==p;
  nome.append(el('b',null,`${r.shiny?'✨ ':''}${e.n}`));if(eCand)nome.append(el('span','tagcand','Candidato'));
  const linha=el('div','flinha');linha.append(el('span','fnv',`Nv ${inteiro.format(r.nivel)}`),tipos(e.t));
  topo.append(nome,linha,el('span','muted small',r.dono?`do ${r.dono}`:'ficha montada aqui'));if(r.desmoralizado===true){const d=el('span','desmolinha');d.append(el('span','desmoselo','▼ Desmoralizado'),'10% menos dano');topo.append(d);}
  fileiraDaVaga();
  // Candidato: a comparação stat a stat com o titular da casa (o rascunho, com o que já foi mexido).
  {const cmp=$('f-comparar');cmp.replaceChildren();cmp.hidden=!eCand;
   if(eCand){const d=el('details','sub'),aberto=ficha.comparar===true;d.open=aberto;d.append(el('summary',null,`Comparar com o titular (${nomeDe(titular.pk)})`),el('p','muted small',`Os dois no nível ${inteiro.format(Math.max(titular.pk.nivel,r.nivel))}, o do mais alto.`),tabelaStats(titular.pk,r,true));
    d.addEventListener('toggle',()=>{ficha.comparar=d.open;if(!$('cmp-painel').hidden)posicionar(false);});cmp.append(d);}}
  // Caixas: as do seu lado se editam; as do adversário ficam só para ler.
  for(const c of $('f-campos').querySelectorAll('input,select'))c.disabled=so;
  const esp=$('f-especie');esp.replaceChildren();for(const id of (so?[r.especie]:evolucoes(ficha.base))){const o=el('option',null,central.species.get(id).n);o.value=String(id);esp.append(o);}esp.value=String(r.especie);
  $('f-nivel').value=String(r.nivel);$('f-qualidade').value=String(r.qualidade);$('f-potencia').value=String(r.potencia);$('f-shiny').checked=r.shiny;$('f-fisico').value=r.fisico?'1':'0';
  const z=$('f-zmove');z.replaceChildren();const nenhum=el('option',null,'Nenhum');nenhum.value='';z.append(nenhum);const tz=tiposDoZ(e);for(const t of tz){const o=el('option',null,tipoPt(t));o.value=t;z.append(o);}
  if(r.zmove&&!tz.includes(r.zmove)){const o=el('option',null,`${tipoPt(r.zmove)} (não sai nesta espécie)`);o.value=r.zmove;z.append(o);}
  // TM do inicial (Bulbasaur, Charmander, Squirtle, as evoluções e as Megas; 300.000 abates): o Z-Move do 1º tipo com metade
  // do dano. É outra opção, separada do Z-Move de disco do mesmo tipo.
  if((INICIAIS.has(e.id)||r.zInicial)&&e.t[0]){const tt=r.zInicial&&r.zmove?r.zmove:e.t[0];const o=el('option',null,`TM do inicial: ${tipoPt(tt)} (metade do dano)`);o.value='TM:'+tt;z.append(o);}
  z.value=r.zmove?(r.zInicial?'TM:':'')+r.zmove:'';
  $('f-fisico').disabled=so||!z.value;
  const soma=r.ivs.reduce((a,b)=>a+b,0),nv=nivelPvp(r.nivel),sl=statsDe(r,nv),al=T.alcance(e);
  $('f-ivsoma').textContent=`${soma}/192`;$('f-nvpvp').textContent=inteiro.format(nv);$('f-hp').textContent=sl?inteiro.format(Math.round(Math.max(24,Math.round(sl.hp*12))*1.5)):'—';
  $('f-alcance').textContent=String(al);$('f-alcance').title=al===1?'Corpo a corpo':'Casas de distância';
  // Nota grande com a imagem, como no jogo.
  const nota=notaDe(r),nb=$('f-nota');nb.replaceChildren();const img=sprite(r,'sprite');img.loading='eager';
  const num=el('div','fnotanum');num.append(el('b',null,nota==null?'—':nota.toLocaleString('pt-BR',{minimumFractionDigits:3,maximumFractionDigits:3})),el('span','de','/ 10'));
  const barra=el('div','fnotabar');for(let n=1;n<=10;n++)barra.append(el('i',nota!=null&&nota>=n-.5?'on':null));
  nb.append(img,num,el('span','muted small','Nota'),barra);
  // Stats atuais em barras, com o IV e o refino na mesma linha.
  const tb=$('f-stats');tb.replaceChildren();const st=statsDe(r),maior=st?Math.max(...ORDEM.map(x=>st[x])):1;
  ORDEM.forEach((key,i)=>{
   const tr=el('tr'),rot=el('td',null,ROTULOS[i]);rot.title=`Base ${e.b[i]}`;
   const bar=el('td','fstat'),trilho=el('span','fbarra'),fill=el('span');fill.style.width=`${st?Math.round(st[key]/maior*100):0}%`;trilho.append(fill);bar.append(trilho);
   tr.append(rot,bar,el('td','num',st?inteiro.format(st[key]):'—'));
   if(so)tr.append(el('td',null,String(r.ivs[i])),el('td',null,r.refino[i]?`+${r.refino[i]}`:'—'));
   else{
    const iv=el('input');iv.type='number';iv.min='1';iv.max='32';iv.step='1';iv.value=String(r.ivs[i]);iv.setAttribute('aria-label',`IV de ${ROTULOS[i]}`);
    iv.addEventListener('change',()=>{r.ivs[i]=Math.max(1,Math.min(32,Math.round(Number(iv.value))||1));preencherFicha();});
    const ref=passo(r.refino[i],key==='speed',`Refino de ${ROTULOS[i]}`,v=>{r.refino[i]=v;preencherFicha();});
    const c1=el('td'),c2=el('td');c1.append(iv);c2.append(ref);tr.append(c1,c2);
   }
   tb.append(tr);
  });
  acoesFicha();voltarFoco(k);
 }
 // Refino: só por setas (▲ ▼) ou pela rodinha do mouse com o foco nele, de 0 a 9.999.
 function passo(valor,travado,rotulo,muda){
  const box=el('span','passo'),menos=el('button',null,'▼'),mais=el('button',null,'▲'),v=el('span','passoval',String(valor));
  for(const [b,d,t] of [[menos,-1,'Diminuir'],[mais,1,'Aumentar']]){b.type='button';b.disabled=travado||(d<0?valor<=0:valor>=9999);b.setAttribute('aria-label',`${t} ${rotulo}`);b.title=`${t} ${rotulo} (agora ${valor})`;b.addEventListener('click',()=>muda(Math.max(0,Math.min(9999,valor+d))));}
  box.classList.toggle('travado',travado);
  if(!travado)box.addEventListener('wheel',e=>{if(!box.contains(document.activeElement))return;e.preventDefault();muda(Math.max(0,Math.min(9999,valor+(e.deltaY<0?1:-1))));},{passive:false});
  box.append(menos,v,mais);return box;
 }
 function acoesFicha(){
  const box=$('ficha-acoes');box.replaceChildren();const p=lados[ficha.lado].pecas[ficha.i];
  const botao=(texto,fn,cls)=>{const b=el('button',cls||null,texto);b.type='button';b.addEventListener('click',fn);box.append(b);return b;};
  if(ficha.lado===0){
   // Mexeu na ficha: já não é o Pokémon de verdade de ninguém, então perde o dono.
   const ap=botao('Aplicar',()=>{const novo=copia(ficha.rascunho);novo.dono=null;p.pk=novo;atualizar();abrirFicha(ficha.lado,ficha.i,ficha.vaga);},'principal');
   ap.disabled=!mudou();if(mudou())box.append(el('span','pendente','Alterações não aplicadas'));
   const t=ficha.vaga!=null?pecaDe(ficha.vaga):null,ps=lados[0].pecas;
   // No titular: mais um Candidato para a casa. No Candidato: virar o titular, ou sair desta casa (continua no banco).
   if(t===p)botao('Adicionar Candidato',()=>abrirDialogo({tipo:'cand',lado:0,i:ficha.i}));
   else if(t){
    botao('Tornar titular',()=>{guardarDesfazer(`${nomeDe(p.pk)} virou o titular; ${nomeDe(t.pk)} ficou de Candidato.`);tornarTitular(t,p);atualizar();abrirFicha(0,ficha.i);});
    botao('Tirar desta casa',()=>{guardarDesfazer(`${nomeDe(p.pk)} deixou de ser Candidato desta casa.`);t.cands=t.cands.filter(id=>id!==p.id);atualizar();abrirFicha(0,ps.indexOf(t));});
   }
  }else botao('Trocar Pokémon',()=>abrirDialogo({tipo:'trocar',lado:1,i:ficha.i}));
  if(p.casa!=null)botao('Voltar ao banco',()=>{paraOBanco(p);atualizar();abrirFicha(ficha.lado,ficha.i);});
  botao('Tirar do time',()=>{tirarDoTime(ficha.lado,ficha.i);ficha=null;mostrar('p-vazio');atualizar();},'perigo');
 }
 function lerCamposFicha(){
  const r=ficha.rascunho;if(ficha.lado!==0)return;
  const n=Math.round(Number($('f-nivel').value)),q=Number($('f-qualidade').value);
  const especieAntes=r.especie;r.especie=Number($('f-especie').value);r.nivel=n>=1&&n<=NIVEL_MAX?n:r.nivel;r.qualidade=q>=.8&&q<=1.8?Math.round(q*1000)/1000:r.qualidade;
  r.potencia=Number($('f-potencia').value);r.shiny=$('f-shiny').checked;{const zv=$('f-zmove').value||'';r.zInicial=zv.startsWith('TM:');r.zmove=(r.zInicial?zv.slice(3):zv)||null;if(r.zInicial&&r.especie!==especieAntes&&!INICIAIS.has(r.especie)){r.zInicial=false;r.zmove=null;}}r.fisico=$('f-fisico').value==='1';
  preencherFicha();
 }

 // ---- adicionar ou trocar (do top 100 ou ficha colada)
 function abrirDialogo(alvo,origemEl=null){
  dlgAlvo=alvo;$('dlg-erro').hidden=true;$('dlg-texto').value='';$('dlg-busca').value='';
  $('dlg-titulo').textContent=alvo.tipo==='cand'?'Adicionar Candidato':alvo.tipo==='trocar'?'Trocar Pokémon':'Adicionar Pokémon';
  $('dlg-ok').textContent=alvo.tipo==='trocar'?'Trocar':'Adicionar';
  // A lista do top 100 só para o lado do adversário; o seu lado vem pelas fichas coladas (02/12/2026). Ao adicionar numa
  // casa vazia do adversário, o diálogo abre na ficha colada (04/12/2026); a lista continua no seletor.
  // Candidato (05/12/2026): do banco (um ou vários de uma vez) ou de fichas coladas, que entram no banco.
  const comLista=alvo.lado===1&&!!adversarios,doBanco=alvo.tipo==='cand'?bancoPara(lados[0].pecas[alvo.i]):[],comBanco=doBanco.length>0;
  $('dlg-modo-lista').hidden=!comLista;$('dlg-modo-banco').hidden=!comBanco;$('dlg-modo-lista').parentElement.hidden=!comLista&&!comBanco;
  $('dlg-ficha-dica').hidden=alvo.tipo==='trocar';$('dlg-ficha-dica').textContent=alvo.tipo==='cand'?'Dá para colar várias fichas seguidas: cada uma entra no banco e vira Candidato desta casa.':`Dá para colar várias fichas seguidas: cada uma entra no ${alvo.lado===1?'time adversário':'seu time'}.`;
  dlgMarcados=new Set();listarBanco(doBanco);
  modo(comBanco?'banco':comLista&&alvo.tipo!=='novo'?'lista':'ficha');listar();mostrar('dlg',origemEl);
 }
 function modo(m){dlgModo=m;for(const x of ['lista','ficha','banco']){$('dlg-'+x).hidden=m!==x;$('dlg-modo-'+x).setAttribute('aria-pressed',String(m===x));}botaoDoDialogo();}
 function botaoDoDialogo(){const n=dlgMarcados.size;$('dlg-ok').textContent=dlgAlvo?.tipo==='trocar'?'Trocar':dlgModo==='banco'&&n>1?`Adicionar ${n}`:'Adicionar';}
 // Quem do banco pode ser Candidato da casa: quem está no banco e ainda não é Candidato dela.
 let dlgMarcados=new Set();
 const bancoPara=t=>t?lados[0].pecas.filter(p=>p.casa==null&&p!==t&&!t.cands.includes(p.id)):[];
 function listarBanco(ps){
  const box=$('dlg-banco-lista');box.replaceChildren();
  for(const p of ps){
   const b=el('button','bancoop');b.type='button';b.setAttribute('aria-pressed','false');
   const txt=el('span','bancoopt');txt.append(el('b',null,nomeDe(p.pk)),el('span','muted small',`Nv ${inteiro.format(p.pk.nivel)}${p.pk.shiny?' · shiny':''}${p.pk.desmoralizado===true?' · Desmoralizado':''}${p.pk.dono?` · do ${p.pk.dono}`:''}`));
   b.append(sprite(p.pk),txt);
   b.addEventListener('click',()=>{const on=!dlgMarcados.has(p.id);if(on)dlgMarcados.add(p.id);else dlgMarcados.delete(p.id);b.setAttribute('aria-pressed',String(on));$('dlg-erro').hidden=true;botaoDoDialogo();});
   box.append(b);
  }
 }
 function listar(){
  const lista=$('dlg-sel');lista.replaceChildren();if(!adversarios)return;
  const busca=norm($('dlg-busca').value);
  adversarios.jogadores.forEach((j,a)=>{
   const itens=j.time.map((pk,i)=>({pk,i})).filter(x=>!busca||norm(j.nick).includes(busca)||norm(central.species.get(x.pk.especie)?.n).includes(busca));
   if(!itens.length)return;const g=el('optgroup');g.label=`${j.posicao}º ${j.nick}`;
   for(const x of itens){const o=el('option',null,resumo(doTop(x.pk,null)));o.value=`${a}:${x.i}`;g.append(o);}lista.append(g);
  });
 }
 function confirmar(){
  let pk=null;
  if(dlgAlvo?.tipo==='cand')return confirmarCandidatos();
  if(dlgModo==='lista'){const v=$('dlg-sel').value;if(!v){mostrarErro('Escolha um Pokémon da lista.');return;}const [a,i]=v.split(':').map(Number),j=adversarios.jogadores[a];pk=doTop(j.time[i],j.nick);}
  else{
   const fichas=separarFichas($('dlg-texto').value);
   if(fichas.length>1){if(dlgAlvo.tipo!=='novo'){mostrarErro('Aqui vai uma ficha só.');return;}return confirmarVarias(fichas);}
   const r=daFicha($('dlg-texto').value);if(r.erro){mostrarErro(r.erro);return;}pk=r.pk;}
  const alvo=dlgAlvo;if(!alvo)return;const ps=lados[alvo.lado].pecas;
  if(alvo.tipo!=='novo'&&!ps[alvo.i]){mostrarErro('Esse Pokémon não está mais no time. Feche e abra de novo.');return;}
  // 4: a casa clicada só vale se ainda estiver livre (o tabuleiro pode ter mudado com o diálogo aberto).
  if(alvo.tipo==='novo'){if(ps.length>=maxLado(alvo.lado)){mostrarErro(`Já são ${maxLado(alvo.lado)} Pokémon.`);return;}const livre=alvo.casa!=null&&!ps.some(x=>x.casa===alvo.casa)&&noCampo(alvo.lado).length<MAX_TIME;ps.push(nova(pk,livre?alvo.casa:null));lados[alvo.lado].jogador=null;}
  else if(alvo.tipo==='trocar'){guardarDesfazer(`${nomeDe(ps[alvo.i].pk)} trocado por ${nomeDe(pk)}.`);ps[alvo.i].pk=pk;if(alvo.lado===1)lados[1].jogador=null;}
  dlgAlvo=null;mostrar('p-vazio');atualizar();
 }
 // Candidatos da casa: os marcados no banco, ou as fichas coladas (cada uma entra no banco e fica ligada à casa).
 function confirmarCandidatos(){
  const alvo=dlgAlvo,ps=lados[0].pecas,t=ps[alvo.i];
  if(!t||t.casa==null){mostrarErro('Esse Pokémon não está mais no tabuleiro. Feche e abra de novo.');return;}
  if(dlgModo==='banco'){
   const ids=[...dlgMarcados].filter(id=>{const c=pecaDe(id);return c&&c!==t&&c.casa==null&&!t.cands.includes(id);});
   if(!ids.length){mostrarErro('Marque ao menos um Pokémon do banco.');return;}
   t.cands.push(...ids);
  }else{
   const erros=[],novos=[];separarFichas($('dlg-texto').value).forEach((txt,k,todas)=>{const r=daFicha(txt);if(r.erro)erros.push(todas.length>1?`ficha ${k+1}: ${r.erro}`:r.erro);else novos.push(r.pk);});
   if(!novos.length){mostrarErro(erros.join(' '));return;}
   const vagas=MAX_SEU-ps.length;if(vagas<=0){mostrarErro('Banco cheio: tire alguém para adicionar.');return;}
   for(const pk of novos.slice(0,vagas)){const c=nova(pk,null);ps.push(c);t.cands.push(c.id);}
   lados[0].jogador=null;
   const sobra=novos.length-vagas,partes=[];if(sobra>0)partes.push(`${sobra} não ${sobra===1?'coube':'couberam'} (banco cheio)`);if(erros.length)partes.push(`${erros.length} com erro: ${erros.join(' ')}`);
   if(partes.length)aviso(partes.join(' · ')+'.');
  }
  dlgAlvo=null;atualizar();abrirFicha(0,ps.indexOf(t));
 }
 // Várias fichas coladas seguidas (o texto do Copiar p/ ChatGPT de cada uma): separa pela linha "Espécie:" de cada uma.
 function separarFichas(texto){
  const linhas=String(texto||'').split(/\r?\n/),inicios=[];
  linhas.forEach((l,i)=>{if(/^\s*[-*]?\s*(?:esp[ée]cie|species)\s*:/i.test(l))inicios.push(i);});
  if(inicios.length<2)return [String(texto||'')];
  return inicios.map((ini,k)=>linhas.slice(k?ini:0,inicios[k+1]??linhas.length).join('\n'));
 }
 function confirmarVarias(fichas){
  const lado=dlgAlvo?.lado===1?1:0,maximo=maxLado(lado),ps=lados[lado].pecas,vagas=maximo-ps.length,erros=[],novos=[];
  fichas.forEach((t,k)=>{const r=daFicha(t);if(r.erro)erros.push(`ficha ${k+1}: ${r.erro}`);else novos.push(r.pk);});
  if(!novos.length){mostrarErro(erros.join(' '));return;}
  if(vagas<=0){mostrarErro(`Já são ${maximo} Pokémon.`);return;}
  if(ps.length)guardarDesfazer(`${Math.min(novos.length,vagas)} Pokémon adicionados das fichas.`);
  for(const pk of novos.slice(0,vagas))ps.push(nova(pk,null));
  lados[lado].jogador=null;
  const sobra=novos.length-vagas,partes=[`${Math.min(novos.length,vagas)} adicionados`];if(sobra>0)partes.push(`${sobra} não couberam (máximo ${maximo})`);if(erros.length)partes.push(`${erros.length} com erro: ${erros.join(' ')}`);
  mostrar('p-vazio');automatica(lado);aviso(partes.join(' · ')+'.');
 }
 function mostrarErro(t){const e=$('dlg-erro');e.textContent=t;e.hidden=false;}

 // ---- times do top 100
 function carregarTime(lado,indice){usarTime(lado,todos()[indice]);}
 function fecharDialogo(){if(dlgAlvo&&!$('dlg').hidden){dlgAlvo=null;mostrar('p-vazio');}}
 function usarTime(lado,j){
  if(!j)return;fecharDialogo();
  if(lados[lado].pecas.length)guardarDesfazer(`${lado?'Time adversário':'Seu time'} trocado pelo time do ${j.nick}.`);
  lados[lado].pecas=j.time.slice(0,MAX_TIME).map(pk=>nova(doTop(pk,j.nick),null));
  lados[lado].jogador=j.nick;if(fichaAberta()&&ficha.lado===lado){ficha=null;mostrar('p-vazio');}
  // Já entra posicionado (posição automática), para dar para simular em seguida (02/12/2026).
  automatica(lado);
 }

 // ---- endereço: só a faixa depois do "#"
 // Um lado em texto, para as chaves dos resultados guardados: "casa~ficha~Candidatos" de cada Pokémon.
 const codLado=l=>l.pecas.map(p=>[p.casa??'',codPk(p.pk),(p.cands||[]).map(id=>l.pecas.findIndex(x=>x.id===id)).filter(k=>k>=0).join('.')].join('~')).join('!');
 function gravarEndereco(){
  // Desde 20/12/2026 o link guarda só a faixa: os times não vão nem vêm pelo endereço, para nenhum programa de fora
  // montar o time no link e abrir o Simulador sozinho.
  const p=new URLSearchParams();if(modoSim==='top')p.set('f',`${faixa.de}-${faixa.ate}`);
  try{history.replaceState(null,'',location.pathname+location.search+(p.toString()?'#'+p.toString():''));}catch{}
 }
 // Times guardados no navegador (20/12/2026): o seu e o do adversário, com as casas, o banco e os Candidatos, para
 // voltar depois de recarregar a página. Só pela chave simulador-times-v1 e só nas linhas que usam CHAVE_TIMES. Na
 // leitura, cada ficha passa pela mesma conferência da ficha colada; o que não passar fica de fora.
 // posicao:'jogo' (30/12/2026): gravado depois que a posição padrão virou a do jogo. Sem essa marca, o adversário que está
 // exatamente nas casas por papel (o padrão antigo) passa para a do jogo; casa mexida à mão fica, e o seu time também. Vale a conta por papel com os alcances de
 // agora e com os de antes de 30/12/2026 (só pelos status), que é como a maioria foi gravada.
 const CHAVE_TIMES='simulador-times-v1';
 function guardarTimes(){
  const lado=l=>({jogador:l.jogador||null,pecas:l.pecas.map(p=>({pk:doTop(p.pk,p.pk.dono||null),casa:p.casa,cands:(p.cands||[]).map(id=>l.pecas.findIndex(x=>x.id===id)).filter(k=>k>=0)}))});
  try{localStorage.setItem(CHAVE_TIMES,JSON.stringify({v:1,posicao:'jogo',lados:lados.map(lado)}));}catch{}
 }
 function lerTimes(){
  let d=null;try{d=JSON.parse(localStorage.getItem(CHAVE_TIMES));}catch{}
  if(!d||d.v!==1||!Array.isArray(d.lados))return;
  [0,1].forEach(k=>{
   const l=d.lados[k];if(!l||!Array.isArray(l.pecas))return;
   const lidas=l.pecas.slice(0,maxLado(k)).map(x=>{let pk=null;try{if(x&&x.pk&&Array.isArray(x.pk.ivs)&&Array.isArray(x.pk.refino))pk=doTop(x.pk,typeof x.pk.dono==='string'&&x.pk.dono?x.pk.dono.slice(0,40):null);}catch{}if(!pk||!pkValido(pk))return null;
    const casa=Number.isInteger(x.casa)&&x.casa>=0&&x.casa<30?x.casa:null;return {p:nova(pk,casa),cands:Array.isArray(x.cands)?x.cands:[]};});
   const ps=lidas.filter(Boolean).map(x=>x.p);
   // Nunca mais de 5 no tabuleiro nem duas peças na mesma casa.
   const usadas=new Set();for(const p of ps){if(p.casa!=null&&(usadas.has(p.casa)||usadas.size>=MAX_TIME))p.casa=null;if(p.casa!=null)usadas.add(p.casa);}
   if(k===1&&d.posicao!=='jogo'){const c=ps.filter(p=>p.casa!=null),es=c.map(p=>especie(p.pk));if([es,es.map(({b})=>({b}))].some(l=>{const papel=T.posicionar(l.map(()=>null),l);return c.every((p,i)=>p.casa===papel[i]);})){const casas=posicaoDoJogo(c.map(p=>p.pk));c.forEach((p,i)=>{p.casa=casas[i];});}}
   if(k===0)lidas.forEach(x=>{if(x)x.p.cands=x.cands.filter(i=>Number.isInteger(i)).map(i=>lidas[i]?.p?.id).filter(id=>id!=null);});
   lados[k].pecas=ps;lados[k].jogador=typeof l.jogador==='string'&&l.jogador?l.jogador.slice(0,40):null;
  });
  normalizar();
 }
 function lerEndereco(){
  const p=new URLSearchParams(location.hash.slice(1));
  {const m=/^(\d{1,4})-(\d{1,4})$/.exec(p.get('f')||'');if(m){let a=Math.min(MAX_POS,Math.max(1,+m[1])),b=Math.min(MAX_POS,Math.max(1,+m[2]));if(a>b)[a,b]=[b,a];if(b-a>=MAX_FAIXA)b=a+MAX_FAIXA-1;faixaUrl={de:a,ate:b};}}
 }

 // ---- simular
 // O worker e o motor com a versão do conteúdo (as marcações v-worker e v-motor da página, carimbadas pelo versionar),
 // para o navegador não usar um motor antigo guardado depois de uma publicação (02/12/2026).
 // As lutas rodam por js/lutas.js; o luta-worker e o motor vão com a versão de cada um.
 const urlDoWorker=()=>{const v=id=>($(id)?.getAttribute('src')||'').split('?v=')[1]||'',q=new URLSearchParams();for(const [k,id] of [['worker','v-worker'],['motor','v-motor']])if(v(id))q.set(k,v(id));const l=$('v-lutas')?.getAttribute('src')||'../js/lutas.js';return `${l}${l.includes('?')?'&':'?'}${q}`;};
 const prontoAdv=()=>noCampo(0).length>0&&noCampo(1).length>0; // quem está no banco não luta, dos dois lados
 const pronto=()=>modoSim==='top'?noCampo(0).length>0&&naFaixa().length>0:prontoAdv();
 // Passiva de cada espécie (catalogo/passivas.js, do código público do jogo): o motor v6 joga com elas (02/12/2026).
 const PASSIVA=new Map(Object.entries(window.PI_PASSIVAS||{}).flatMap(([p,ids])=>ids.map(id=>[id,p])));
 // Regras do jogo vistas no Treino de 14/12/2026: o número antigo de Hoenn (13000 + n) luta como a espécie atual n.
 // Rain Dance e Recover deixam de fora quem é Mega, quem tem Mega (mesmo com a Mega de BST até 500, como Sableye, Mawile e
 // Beedrill) e a forma da Outland cuja espécie de origem tem Mega (código do jogo, shared/pvp-passivas.mjs: ehOuTemMega).
 // Para o motor, esses ficam com BST 999 (fora do limite de 500). Pelo nome dá o mesmo que a tabela de Megas do jogo em
 // todas as espécies de BST até 500 (as 8 diferenças, Kyogre, Groudon e Zygarde, passam de 500).
 const hoennAtual=id=>id>=13000&&id<14000&&central.species.has(id-13000)?id-13000:id;
 const PREFIXOS_OUTLAND=["Brave ","Tribal ","Ancient ","War ","Furious ","Charged ","Magnetic ","Evil ","Freezing ","Psy ","Heavy ","Milch-","Roll ","Hard ","Brute ","Enraged ","Dark ","Trickmaster ","Banshee ","Taekwondo ","Enigmatic ","Magma ","Toxic "];
 let comMega=null;
 function ehOuTemMega(e){if(!comMega){comMega=new Set();for(const x of central.species.values())if(/^Mega /.test(x.n))comMega.add(x.n.replace(/^Mega /,"").replace(/ [XYZ]$/,""));}
  if(/^Mega /.test(e.n))return true;let n=e.n;if(e.id>=2001&&e.id<2059){const p=PREFIXOS_OUTLAND.find(p=>n.startsWith(p));if(p)n=n.slice(p.length);}return comMega.has(n);}
 // Regras de 30/12/2026: o desmoralizado bate 10% a menos, e a Mega usa o Z-Move do tipo que a forma base tem e ela perdeu
 // (tiposZ). O motor não acusa a falta desses campos: sem eles, joga pela regra de antes.
 let porNome=null;
 function baseDaMega(e){if(!/^Mega /.test(e.n))return null;porNome??=new Map([...central.species.values()].map(x=>[x.n,x]));return porNome.get(e.n.replace(/^Mega /,'').replace(/ [XYZ]$/,''))||null;}
 // Os tipos de Z-Move que a espécie usa: os dela e, na Mega, o que a forma base tem e ela perdeu.
 const tiposDoZ=e=>[...new Set([...e.t,...(baseDaMega(e)?.t||[])])];
 function praLuta(pk,casa){
  pk={...pk,especie:hoennAtual(pk.especie)};
  const e=especie(pk),nv=nivelPvp(pk.nivel);
  return {nome:e.n,especie:e.id,casa,alcance:T.alcance(e),nivel:nv,nivelReal:pk.nivel,stats:statsDe(pk,nv),ivSpeed:pk.ivs[5],baseSpeed:e.b[5],tipos:e.t,golpes:e.m||[],zmove:pk.zmove,fisico:pk.fisico,zInicial:!!pk.zmove&&pk.zInicial===true,desmoralizado:pk.desmoralizado===true,tiposZ:baseDaMega(e)?.t||null,passiva:PASSIVA.get(e.id)||null,bst:ehOuTemMega(e)?999:e.b.reduce((s,v)=>s+v,0)};
 }
 function fimDaSimulacao(){simulando=false;$('simular').textContent='Simular';$('simular').disabled=!pronto()||!!busca;botaoBusca();}
 let simulando=false;
 // O aviso "o confronto mudou" some assim que o Simular começa (03/12/2026): o resultado velho já saiu da tela.
 const semAvisoVelho=()=>{$('velho').hidden=true;$('cmp-sim').classList.remove('velho');};
 // A régua vazia do lugar do resultado (antes de simular e durante a simulação, quando vira a barra de progresso).
 function reguaVazia(numero,texto,progresso=null){
  const box=$('veredito');box.replaceChildren();
  const g=el('div','gauge empty'),track=el('div','track'),main=el('div','price main');
  g.style.setProperty('--at',progresso==null?'50%':`${Math.max(2,Math.round(progresso*100))}%`);if(progresso!=null){g.classList.add('carregando');track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(Math.round(progresso*100)));track.setAttribute('aria-label','Simulação');}
  main.append(el('span',null,'Vitórias'),el('b',null,numero));track.append(el('i','mark'));g.append(main,track);
  const linha=el('p','muted small reguanota');linha.append(texto);box.append(g,linha);return linha;
 }
 function estadoVazio(){if(simulando||busca)return;estadoVazio0();const box=$('veredito');if(box.querySelector('.gauge.empty')&&!box.querySelector('.buscanota')){const l=linhaBusca();if(l)box.append(l);}}
 function estadoVazio0(){if(modoSim==='top'){if(ultimoTop&&$('veredito').firstChild)return;reguaVazia('—',pronto()?`Tudo pronto: clique em Simular para jogar ${contarTimes()>1?`os ${inteiro.format(contarTimes())} times `:''}contra ${alvo().frase}.`:faixa.ate>100&&!ranking?.jogadores?(ranking==='erro'?'Não deu para buscar os times acima do 100º agora. Tente de novo em instantes.':'Buscando os times dessa faixa…'):adversarios&&noCampo(0).length>0&&!naFaixa().length?'Nenhum jogador dessa faixa estava com time montado: escolha outras posições.':'Ponha o seu time no tabuleiro e clique em Simular.');return;}if(ultimo)return;reguaVazia('—',pronto()?`Tudo pronto: clique em Simular${contarTimes()>1?` para jogar os ${inteiro.format(contarTimes())} times (o titular e os Candidatos de cada casa)`:noCampo(0).length<lados[0].pecas.length||noCampo(1).length<lados[1].pecas.length?' (quem está no banco não luta)':''}.`:lados[0].pecas.length&&lados[1].pecas.length?'Ponha o seu time no tabuleiro e posicione o adversário (ou use Posicionar), e clique em Simular.':'Escolha os dois times e clique em Simular.');}
 function progresso(feitas,total){
  const g=document.querySelector('#veredito .gauge.carregando'),texto=`Simulando ${inteiro.format(total)} lutas · ${pct.format((total?feitas/total:0)*100)}% `;
  if(g&&g.nextElementSibling?.firstChild){g.style.setProperty('--at',`${Math.max(2,Math.round((total?feitas/total:0)*100))}%`);g.querySelector('.track').setAttribute('aria-valuenow',String(Math.round((total?feitas/total:0)*100)));g.nextElementSibling.firstChild.textContent=texto;return;}
  const p=total?feitas/total:0,linha=reguaVazia('…',`Simulando ${inteiro.format(total)} lutas · ${pct.format(p*100)}% `,p),c=el('button','link','Cancelar');
  c.type='button';c.addEventListener('click',()=>worker?.postMessage({t:'cancelar',id:simId}));linha.append(c);
 }
 // O confronto como texto: dos dois lados, só quem está no tabuleiro (o banco não luta).
 // O seu lado na chave: cada casa com o titular e os Candidatos dela, sem ordem entre eles. Trocar o titular por um
 // Candidato da mesma casa não muda os times simulados, então o resultado continua valendo (05/12/2026).
 const chaveMeu=()=>noCampo(0).slice().sort((a,b)=>a.casa-b.casa).map(p=>p.casa+'~'+opcoesDe(p).map(o=>codPk(o.pk)).sort().join(',')).join('!');
 const chaveConfronto=()=>chaveMeu()+'|'+codLado({pecas:noCampo(1)}),chaveTop=()=>chaveMeu()+'|'+alvo().k;
 // Os times de uma simulação: versoes[k] = os ids das peças do time k, na ordem das casas; times[k] = as fichas.
 const timesDaSimulacao=V=>({versoes:V.lista.map(ps=>ps.map(p=>p.id)),casas:V.casas,times:V.lista.map(ps=>ps.map(p=>copia(p.pk)))});
 function simular(o){
  if(!pronto()||busca)return;const rolar=!o?.semRolar;
  if(modoSim==='top')return simularTop(rolar);
  const V=versoesDoTime(),timeB=noCampo(1).map(p=>praLuta(p.pk,p.casa)),varios=V.lista.length>1;
  // Todos os times com o mesmo sorteio luta a luta (semente igual) e o placar de cada luta, para as diferenças.
  const confrontos=V.lista.map((ps,k)=>({rotulo:String(k),a:ps.map((p,i)=>praLuta(p.pk,V.casas[i])),b:timeB,semente:0,placar:varios}));
  if(!worker){worker=new Worker(urlDoWorker());worker.onerror=()=>{fimDaSimulacao();estadoVazio();avisoSim('A simulação falhou. Tente de novo.');worker?.terminate();worker=null;};}
  const id=++simId;const ctx={...timesDaSimulacao(V),adversario:noCampo(1).map(p=>p.pk),chave:chaveConfronto(),total:LUTAS*confrontos.length,t0:performance.now()};worker.onmessage=e=>receber(e.data,id,ctx);
  simulando=true;ultimo=null;semAvisoVelho();$('simular').disabled=true;$('simular').textContent='Simulando…';avisoSim('');
  transicao(()=>{mostrarAba('aba-sim');progresso(0,LUTAS*confrontos.length);});
  if(rolar&&innerWidth<821)$('cmp-sim').scrollIntoView({block:'start'});
  worker.postMessage({t:'simular',id,n:LUTAS,confrontos});
 }
 function receber(m,id,ctx){
  if(m.id!==id)return;
  const noModo=(ctx.modo||'adv')===modoSim;
  if(m.t==='progresso'){if(noModo)progresso(m.feitas,m.total);return;}
  fimDaSimulacao();
  if(m.t==='cancelado'){estadoVazio();avisoSim('Simulação cancelada.');return;}
  if(m.t==='erro'){estadoVazio();avisoSim('A simulação falhou. Confira as fichas e tente de novo.');return;}
  if(m.t==='fim'&&ctx.total&&ctx.t0){const s=(performance.now()-ctx.t0)/1000;if(s>=.5)document.dispatchEvent(new CustomEvent('pi-velocidade',{detail:{porSeg:ctx.total/s}}));}
  if(m.t==='fim'&&ctx.modo==='top'){avisoSim('');ultimoTop={...ctx,resultados:m.resultados};topVersao=null;topMais=false;if(noModo)transicao(()=>{mostrarAba('aba-sim');vereditoTop();});atualizar();return;}
  if(m.t==='fim'){avisoSim('');ultimo={...ctx,resultados:m.resultados,versao:null,aba:0,ordem:'dano'};if(noModo)transicao(()=>{mostrarAba('aba-sim');veredito();});atualizar();}
 }
 // Margem de 95% da % de vitória.
 const margem=(v,n)=>{const p=v/n;return 1.96*Math.sqrt(p*(1-p)/n)*100;};
 function chave(rotulo,opcoes,atual,muda){const sw=el('div','switch');sw.setAttribute('role','group');sw.setAttribute('aria-label',rotulo);
  for(const [v,t] of opcoes){const b=el('button',null,t);b.type='button';b.setAttribute('aria-pressed',String(v===atual));b.addEventListener('click',()=>muda(v));sw.append(b);}return sw;}
 function regua(r,rotulo){
  const p=r.vitoriasA/r.lutas*100,m=margem(r.vitoriasA,r.lutas),lo=Math.max(0,p-m),hi=Math.min(100,p+m);
  const box=el('div',`gauge ${lo>50?'bom':hi<50?'ruim':'empate'}`),track=el('div','track'),ends=el('div','ends');
  box.style.setProperty('--at',`${Math.min(96,Math.max(4,p))}%`);
  track.append(el('i','mark'));track.setAttribute('role','img');track.setAttribute('aria-label',`${rotulo}: vence ${pct.format(p)}% das lutas, entre ${pct.format(lo)}% e ${pct.format(hi)}%`);
  // O número com a margem de 95% da simulação ao lado (o "Pelo menos / Até" do Precificador não cabe aqui, 02/12/2026).
  const main=el('div','price main'),num=el('b',null,`${pct.format(p)}%`);num.append(el('small','margem',m<1?' ± <1%':` ± ${pct.format(m)}%`));
  main.append(el('span',null,rotulo),num);box.append(main,track);void ends;return {box,lo,hi};
 }
 // ---- vários times (05/12/2026): com Candidatos, o Simular joga todas as combinações e o resultado é uma lista.
 // U = o resultado guardado (ultimo ou ultimoTop). O titular é o time que está no tabuleiro agora (depois de um "Usar
 // este time" ou de um "Tornar titular", é outro time da mesma lista).
 function titularDe(U){const campo=noCampo(0),k=U.versoes.findIndex(ids=>U.casas.every((c,i)=>campo.find(p=>p.casa===c)?.id===ids[i]));return k<0?0:k;}
 // Diferença a − b em pontos, luta a luta no mesmo sorteio, com a margem de 95%. Cada lado é uma lista de placares
 // (um por adversário), com 0, 1 ou 2 por luta (derrota, empate, vitória).
 function difPar(as,bs){
  let n=0,s=0,q=0;for(let j=0;j<as.length;j++){const a=as[j],b=bs[j];for(let i=0;i<a.length;i++){const d=(a[i]-b[i])/2;n++;s+=d;q+=d*d;}}
  if(n<2)return {d:0,mg:Infinity};const m=s/n,v=Math.max(0,(q-n*m*m)/(n-1));return {d:m*100,mg:1.96*Math.sqrt(v/n)*100};
 }
 const txtMargem=mg=>mg<1?'<1':pct.format(mg);
 const txtDif=d=>{const v=Math.round(d.d);return `${v>0?'+':v<0?'−':''}${pct.format(Math.abs(v))} ± ${txtMargem(d.mg)}`;};
 // dados[k] = {p (0–1), mg (pontos), pl (placares)} do time k. Devolve os times do que mais vence ao que menos vence,
 // cada um com a diferença sobre o titular e se empata com o primeiro dentro da margem.
 function linhasDosTimes(U,dados){
  const t=titularDe(U),ord=dados.map((x,k)=>({...x,k})).sort((a,b)=>b.p-a.p||a.k-b.k),melhor=ord[0];
  for(const x of ord){x.tit=x.k===t;x.vsTit=x.tit?null:difPar(x.pl,dados[t].pl);if(x===melhor)x.empate=false;else{const d=difPar(melhor.pl,x.pl);x.empate=Math.abs(d.d)<=d.mg;}}
  return {t,ord,melhor};
 }
 // O nome de cada Pokémon no resultado: só a espécie; quando a casa testa dois da mesma espécie, com o nível e o IV.
 function rotulosDe(U){
  return U.casas.map((c,i)=>{const m=new Map();U.versoes.forEach((ids,k)=>{if(!m.has(ids[i]))m.set(ids[i],U.times[k][i]);});
   const nomes=[...m.values()].map(nomeDe);
   return new Map([...m].map(([id,pk])=>[id,nomes.filter(x=>x===nomeDe(pk)).length>1?`${nomeDe(pk)} (Nv ${inteiro.format(pk.nivel)}, IV ${pk.ivs.reduce((a,b)=>a+b,0)})`:nomeDe(pk)]));});
 }
 // As trocas do time k em relação ao titular t: quem entra no lugar de quem.
 const trocasDe=(U,k,t)=>U.casas.map((c,i)=>U.versoes[k][i]!==U.versoes[t][i]?{i,id:U.versoes[k][i],sai:U.versoes[t][i],pk:U.times[k][i]}:null).filter(Boolean);
 function descTime(U,k,t,rot){
  const box=el('span','timedesc'),tr=trocasDe(U,k,t);if(!tr.length){box.append(el('b',null,'Time titular'));return box;}
  for(const x of tr){const c=el('span','troca');c.append(sprite(x.pk),el('b',null,rot[x.i].get(x.id)),el('span','muted small',`no lugar de ${rot[x.i].get(x.sai)}`));box.append(c);}
  return box;
 }
 const descTexto=(U,k,t,rot)=>{const tr=trocasDe(U,k,t);return tr.length?tr.map(x=>`${rot[x.i].get(x.id)} no lugar de ${rot[x.i].get(x.sai)}`).join(', '):'Time titular';};
 const rotuloSel=(L,sel)=>sel===L.t?'Time titular':sel===L.melhor.k?'Melhor time':'Time escolhido';
 const LIMITE_TIMES=6;
 // O bloco dos times: a frase do que deu, a média por casa (com Candidatos em duas casas ou mais), a lista e o botão
 // que põe o time escolhido no tabuleiro.
 function blocoTimes(U,L,sel,vale,escolher,redesenhar){
  const {t,ord,melhor}=L,rot=rotulosDe(U),box=el('div','times');U.tVisto=t;
  const f=el('p','diferenca');
  if(melhor.tit){const n=ord.filter(x=>x.empate).length;f.append(el('b',null,'O time titular é o que mais vence.'));if(n)f.append(n===1?' Outro time empata com ele dentro da margem.':` Outros ${n} empatam com ele dentro da margem.`);}
  else if(melhor.vsTit.d-melhor.vsTit.mg>0)f.append(el('b',null,`O melhor time vence ${pct.format(melhor.vsTit.d)} pontos ± ${txtMargem(melhor.vsTit.mg)} a mais que o titular.`));
  else f.append(el('b',null,'Empate técnico com o titular.'),' Nenhuma troca muda o resultado de forma clara.');
  box.append(f);
  const vagas=U.casas.map((c,i)=>{const m=new Map();for(const x of ord){const id=U.versoes[x.k][i],y=m.get(id)||{id,pk:U.times[x.k][i],s:0,n:0};y.s+=x.p;y.n++;m.set(id,y);}
   return {i,ops:[...m.values()].map(y=>({...y,p:y.s/y.n})).sort((a,b)=>b.p-a.p)};}).filter(v=>v.ops.length>1);
  if(vagas.length>1){
   const sec=el('div','vagas');sec.append(el('h3',null,'Por casa'),el('p','muted small','Média dos times com cada Pokémon naquela casa.'));
   for(const v of vagas){const l=el('div','vagalinha');l.append(el('span','vagarot',`Casa do ${rot[v.i].get(U.versoes[t][v.i])}`));
    const ops=el('div','vagaops');for(const o of v.ops){const c=el('span','vagaopc'+(o===v.ops[0]?' melhor':''));c.append(sprite(o.pk),el('span',null,rot[v.i].get(o.id)),el('b',null,`${pct.format(o.p*100)}%`));ops.append(c);}
    l.append(ops);sec.append(l);}
   box.append(sec);
  }
  const tab=el('table','cmp timestab'),th=el('thead'),hr=el('tr'),tb=el('tbody');
  for(const x of [`Times (${ord.length})`,'Vitórias','Sobre o titular']){const c=el('th',null,x);c.scope='col';hr.append(c);}th.append(hr);tab.append(th,tb);
  let escondidos=0;
  ord.forEach((x,pos)=>{
   const tr=el('tr',x.k===sel?'sel':null),c1=el('td'),b=el('button','timebtn');b.type='button';b.setAttribute('aria-pressed',String(x.k===sel));
   b.setAttribute('aria-label',`${pos+1}º: ${descTexto(U,x.k,t,rot)}${x.empate?', empata com o 1º':''}. Ver os números deste time`);
   b.append(el('span','timepos',`${pos+1}º`),descTime(U,x.k,t,rot));if(x.empate)b.append(el('span','tagemp','empata com o 1º'));
   b.addEventListener('click',()=>{if(x.k!==sel)escolher(x.k);});c1.append(b);
   const c2=el('td',null,`${pct.format(x.p*100)}%`);c2.append(el('small','muted',` ± ${txtMargem(x.mg)}`));c2.dataset.rot='Vitórias';
   const c3=x.tit?el('td','muted','—'):el('td',x.vsTit.d-x.vsTit.mg>0?'fbom':x.vsTit.d+x.vsTit.mg<0?'fruim':'muted',txtDif(x.vsTit));
   c3.dataset.rot='Sobre o titular';tr.append(c1,c2,c3);if(pos>=LIMITE_TIMES&&!U.maisTimes&&x.k!==sel&&!x.tit){tr.hidden=true;escondidos++;}tb.append(tr);
  });
  const w=el('div','cmpscroll');w.append(tab);box.append(w);
  const barra=el('div','timesbar');
  if(escondidos||U.maisTimes&&ord.length>LIMITE_TIMES){const m=el('button','toggle',U.maisTimes?'Mostrar menos':`Mostrar mais (${escondidos})`);m.type='button';m.setAttribute('aria-expanded',String(!!U.maisTimes));m.addEventListener('click',()=>transicao(()=>{U.maisTimes=!U.maisTimes;redesenhar();}));barra.append(m);}
  {const aqui=sel===t,u=el('button',aqui?'usar aqui':'usar',aqui?'No tabuleiro':'Usar este time');u.type='button';u.disabled=aqui||!vale;if(!aqui)u.title='Põe os Pokémon deste time como titulares; os outros continuam como Candidatos';
   if(!aqui&&vale)u.addEventListener('click',()=>usarEsteTime(U,sel));barra.append(u);}
  box.append(barra,el('p','muted small','Sobre o titular: diferença em pontos nas mesmas lutas, com a margem de 95%. Clique num time para ver os números dele abaixo e nas Fraquezas.'));
  return box;
 }
 function usarEsteTime(U,k){
  if(simulando||busca||U.chave!==(U.modo==='top'?chaveTop():chaveConfronto()))return;const ids=U.versoes[k];if(!ids||!ids.every(pecaDe))return;
  guardarDesfazer('O time escolhido foi para o tabuleiro.');
  U.casas.forEach((c,i)=>{const t=lados[0].pecas.find(p=>p.casa===c),e=pecaDe(ids[i]);if(t&&e&&t!==e)tornarTitular(t,e);});
  if(fichaAberta()&&ficha.lado===0){ficha=null;mostrar('p-vazio');}fecharDialogo();
  atualizar();transicao(()=>redesenharCard());
 }
 function veredito(){
  const k=guardarFoco(),U=ultimo,{resultados}=U,box=$('veredito'),varios=resultados.length>1;box.replaceChildren();
  let L=null;
  if(varios){L=linhasDosTimes(U,resultados.map(r=>({p:r.vitoriasA/r.lutas,mg:margem(r.vitoriasA,r.lutas),pl:[r.placar]})));if(U.versao==null||!resultados[U.versao])U.versao=L.melhor.k;}else U.versao=0;
  const r=resultados[U.versao],g=regua(r,varios?rotuloSel(L,U.versao):'Vitórias');box.append(g.box);
  {const l=linhaBusca();if(l)box.append(l);}
  if(varios)box.append(blocoTimes(U,L,U.versao,U.chave===chaveConfronto(),v=>{U.versao=v;veredito();},veredito));
  const conf=el('div','confblock');
  conf.append(el('p','muted small',`${varios?`${inteiro.format(resultados.length)} times · `:''}${inteiro.format(r.lutas)} lutas${varios?' cada':''} · ${inteiro.format(Math.round(r.duracaoMedia))} s por luta${r.vitoriasA/r.lutas>=.05?` · quando vence, sobra ${pct.format(r.hpSobraA*100)}% de HP`:''}`));
  if(g.lo<=50&&g.hi>=50)conf.append(el('p','note small','Com a margem, pode dar para qualquer lado: empate técnico.'));
  box.append(conf);
  box.append(painelPokemon());
  voltarFoco(k);
 }
 // Números por Pokémon (média das lutas) numa tabela que ordena pelo cabeçalho, como a de vendas do Precificador.
 function painelPokemon(){
  const box=el('div','porpk'),r=ultimo.resultados[ultimo.versao];
  const barra=el('div','porpkbar');
  barra.append(chave('Lado',[[0,'Seu time'],[1,'Adversário']],ultimo.aba,v=>{ultimo.aba=v;veredito();}));box.append(barra);
  const lado=ultimo.aba===0?r.porPokemon.a:r.porPokemon.b,pks=ultimo.aba===0?ultimo.times[ultimo.versao]:ultimo.adversario;
  const totDano=lado.reduce((s,x)=>s+x.dano,0)||1,totRec=lado.reduce((s,x)=>s+x.recebido,0)||1;
  const linhas=lado.map((x,i)=>({...x,pk:pks[i]})).sort((a,b)=>b[ultimo.ordem]-a[ultimo.ordem]);
  const t=el('table','cmp pktab'),th=el('thead'),hr=el('tr'),tb=el('tbody');
  const c0=el('th',null,'Pokémon');c0.scope='col';hr.append(c0);
  for(const [kk,rot] of [['dano','Dano'],['recebido','Recebido'],['abates','Abates']]){const c=el('th');c.scope='col';const b=el('button',null,rot+(ultimo.ordem===kk?' ↓':''));b.type='button';if(ultimo.ordem===kk)c.setAttribute('aria-sort','descending');b.addEventListener('click',()=>{ultimo.ordem=kk;veredito();});c.append(b);hr.append(c);}
  th.append(hr);t.append(th,tb);
  for(const x of linhas){
   const tr=el('tr'),nome=el('td'),cab=el('div','pkcab');cab.append(sprite(x.pk),el('b',null,nomeDe(x.pk)));nome.append(cab);
   const sub=el('div','pksub muted small');sub.append(`caiu ${pct.format(x.caiu*100)}%`);if(x.tipoRecebido){const tp=el('span','pktipo');tp.append(tipoTag(x.tipoRecebido.tipo),` ${pct.format(x.tipoRecebido.pct*100)}%`);sub.append(' · ',el('span','pkml','mais levou '),tp);}nome.append(sub);
   const dano=el('td'),barra=el('span','pktrilho'),fill=el('span','pkfill dano');fill.style.width=`${Math.round(x.dano/totDano*100)}%`;barra.append(fill);
   dano.append(el('div',null,compacto.format(x.dano)),el('div','muted small',`${pct.format(x.dano/totDano*100)}%`),barra);
   const rec=el('td');rec.append(el('div',null,compacto.format(x.recebido)),el('div','muted small',`${pct.format(x.recebido/totRec*100)}%`));
   tr.append(nome,dano,rec,el('td',null,decimal.format(x.abates)));tb.append(tr);
  }
  const w=el('div','cmpscroll');w.append(t);box.append(w,el('p','muted small','Médias por luta; % = fatia do time.'));
  return box;
 }
 // A comparação stat a stat dos dois Candidatos, os dois no nível do mais alto.
 function tabelaStats(a,b,curta=false){
  const nv=Math.max(a.nivel,b.nivel),sa=statsDe(a,nv),sb=statsDe(b,nv),t=el('table','cmp'),th=el('thead'),hr=el('tr'),tb=el('tbody');
  for(const x of curta?['','Titular','Candidato','Dif.']:['',`${nomeDe(a)} · Nv ${inteiro.format(nv)}`,`${nomeDe(b)} · Nv ${inteiro.format(nv)}`,'Diferença']){const c=el('th',null,x);c.scope='col';hr.append(c);}
  th.append(hr);t.append(th,tb);
  const linha=(rot,x,y,f)=>{const tr=el('tr'),d=x===y?'empate':`${curta?'':`${x>y?nomeDe(a):nomeDe(b)} `}+${pct.format((Math.max(x,y)/Math.min(x,y)-1)*100)}%`;tr.append(el('td',null,rot),el('td',x>y?'win':null,f(x)),el('td',y>x?'win':null,f(y)),el('td','muted',d));tb.append(tr);};
  ORDEM.forEach((k,i)=>linha(ROTULOS[i],sa[k],sb[k],v=>inteiro.format(v)));
  linha('Tanque físico',sa.hp*12*sa.def,sb.hp*12*sb.def,v=>compacto.format(v));linha('Tanque especial',sa.hp*12*sa.spDef,sb.hp*12*sb.spDef,v=>compacto.format(v));
  const w=el('div','cmpscroll');w.append(t);return w;
 }

 // ---- Fraquezas (aba da direita). Segue o seletor de adversário (um jogador ou o top 100); não tem chave própria.
 // O que machuca e quem cai vêm das lutas do motor (as mesmas do Resultado); fraco, resiste e cobertura, da tabela de
 // tipos do PokeIdle (js/fraquezas.js). Sem simulação válida, só a tabela de tipos.
 // Efeitos: dano de passiva que o tipo não muda (no jogo é sempre a mesma fração, com eficácia 100): fica numa linha
 // própria, sem "fracos" nem "resistem".
 let topCache=null,fraqMais=false,fraqRecorte='todos';
 const EFEITO_PT={burn:'queimadura',poison:'veneno',leech_seed:'Leech Seed',rocky_helmet:'Rocky Helmet',whirlwind:'Whirlwind',assurance:'Assurance',charm:'Charm',confusion:'golpe do aliado confuso'};
 const efeitoTag=()=>el('span','type fqef','EFEITOS'),nomesEfeito=lista=>lista.slice(0,3).map(([id])=>EFEITO_PT[id]||id).join(', ')+(lista.length>3?' e outros':'');
 function timesDoTop(){if(!adversarios)return [];const k=alvo().k;if(topCache?.k!==k)topCache={k,t:naFaixa().map(({j})=>j.time.map(pk=>praLuta(doTop(pk,j.nick),null)))};return topCache.t;}
 function secao(box,id,titulo,texto){const d=el('section','fsec');d.dataset.secao=id;d.append(el('h3',null,titulo));if(texto)d.append(el('p','muted small',texto));box.append(d);return d;}
 const plano=d=>{d.classList.add('plano');return d;};
 function sub(titulo,...filhos){const d=el('details','sub');d.append(el('summary',null,titulo),...filhos);return d;}
 // Os do seu time fracos a um tipo de golpe: sprite com o nome para leitor de tela e ×5,5 quando é fraqueza dupla.
 function fracosA(tipo,meu,pks){const box=el('span','fqfracos');
  meu.forEach((p,i)=>{if(F.imune(tipo,p.tipos))return;const d=F.passos(tipo,p.tipos);if(d<1)return;const c=el('span','fqpk'+(d===2?' duplo':''));c.title=`${p.nome} ×${d===2?'5,5':'2,5'}`;
   c.append(sprite(pks[i]),el('span','sr',`${p.nome} ×${d===2?'5,5':'2,5'}`));if(d===2)c.append(el('b',null,'×5,5'));box.append(c);});
  if(!box.childElementCount)box.append(el('span','muted small','nenhum fraco'));return box;}
 function barraFq(frac){const bar=el('span','pktrilho fqbar');if(frac!=null){const fill=el('span','pkfill fbar');fill.style.width=`${Math.max(2,Math.round(frac*100))}%`;bar.append(fill);}else bar.classList.add('vazia');return bar;}
 function linhaTipo(tipo,frac,rotulo,meu,pks){const r=el('div','fqrow');r.append(tipoTag(tipo),barraFq(frac),el('span','fqval',rotulo),fracosA(tipo,meu,pks));return r;}
 function linhaEfeitos(frac,rotulo,lista){const r=el('div','fqrow fqefrow');r.append(efeitoTag(),barraFq(frac),el('span','fqval',rotulo),el('span','muted small fqefnota',`Dano de passiva, igual para qualquer tipo: ${nomesEfeito(lista)}.`));return r;}
 // As lutas simuladas que valem para o tabuleiro de agora. No Top 100, todos os times ou só os que você perde (menos de
 // 50% de vitória, o mesmo corte do "Por que você perde" do Resultado).
 function lutasDaAba(){
  if(simulando)return null;
  if(modoSim!=='top'){if(!ultimo||ultimo.chave!==chaveConfronto())return null;const v=Math.min(ultimo.versao??0,ultimo.resultados.length-1),r=ultimo.resultados[v];
   return {U:ultimo,v,pks:ultimo.times[v],casas:ultimo.casas,lutas:[r.porPokemon.a],rot:`${inteiro.format(r.lutas)} lutas simuladas`};}
  if(!ultimoTop||ultimoTop.chave!==chaveTop())return null;
  const n=ultimoTop.resultados.length/ultimoTop.versoes.length,v=Math.min(topVersao??0,ultimoTop.versoes.length-1),todos=ultimoTop.resultados.slice(v*n,(v+1)*n),perdas=todos.filter(r=>r.vitoriasA/r.lutas<.5);
  const so=fraqRecorte==='perdas'&&perdas.length>0,usa=so?perdas:todos;
  return {U:ultimoTop,v,pks:ultimoTop.times[v],casas:ultimoTop.casas,lutas:usa.map(r=>r.porPokemon.a),nTodos:todos.length,nPerdas:perdas.length,so,rot:so?`média dos ${perdas.length} ${perdas.length===1?'time':'times'} ${ultimoTop.faixa.de2} que você perde`:`média dos ${todos.length} ${todos.length===1?'time':'times'} ${ultimoTop.faixa.de2}`};
 }
 // Média das lutas, cada confronto com o mesmo peso: fatia de cada tipo de golpe e dos efeitos no dano que o seu time
 // levou; quanto cada um cai; e, só nas lutas em que ele caiu, o que mais tirou o HP dele (um tipo de golpe ou os efeitos).
 function somarLutas(L){
  const k=L.lutas.length||1,porTipo={},porEf={},caiu=L.pks.map(()=>0),queda=L.pks.map(()=>({tipos:{},ef:{}})),som=o=>Object.values(o||{}).reduce((p,q)=>p+q,0),ord=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]);
  for(const a of L.lutas){const tot=a.reduce((s,x)=>s+som(x.tipos)+som(x.efeitos),0)||1;
   a.forEach((x,i)=>{caiu[i]+=x.caiu/k;
    for(const [t,v] of Object.entries(x.tipos||{}))porTipo[t]=(porTipo[t]||0)+v/tot/k;
    for(const [t,v] of Object.entries(x.efeitos||{}))porEf[t]=(porEf[t]||0)+v/tot/k;
    for(const [t,v] of Object.entries(x.queda||{})){const o=F.TIPOS.includes(t)?queda[i].tipos:queda[i].ef;o[t]=(o[t]||0)+v;}});}
  return {porTipo:ord(porTipo),efeitos:{pct:som(porEf),lista:ord(porEf)},caiu,
   derruba:queda.map(q=>{const e=som(q.ef),s=som(q.tipos)+e,t=ord(q.tipos)[0];if(!s)return null;return {tipo:t?.[0]??null,pct:t?t[1]/s:0,ef:{pct:e/s,lista:ord(q.ef)},maisEf:e>(t?.[1]||0)};})};
 }
 // "nas quedas, mais leva FOGO 62%": o tipo de golpe que mais tirou HP dele nas lutas em que caiu; quando os efeitos
 // somados passam dele, os efeitos primeiro e o tipo depois (é contra o tipo que uma troca resolve).
 function maisLeva(d){const m=el('span','muted small fqmais');m.append('nas quedas, mais leva ');if(d.maisEf)m.append(efeitoTag(),` ${pct.format(d.ef.pct*100)}%`,d.tipo?' e ':'');if(d.tipo)m.append(tipoTag(d.tipo),` ${pct.format(d.pct*100)}%`);return m;}
 const resistemA=tipo=>F.TIPOS.filter(t=>F.imune(tipo,[t])||F.passos(tipo,[t])<=-1);
 function desenharFraquezas(){
  const box=$('fraq');if(box.hidden)return;const k=guardarFoco();box.replaceChildren();const fim=()=>voltarFoco(k);
  const top=modoSim==='top';
  if(!lados[0].pecas.length){box.append(el('p','muted','Monte o seu time para ver as fraquezas dele.'));return fim();}
  // Só quem está no tabuleiro (as reservas do banco não contam); sem ninguém lá ainda, o time inteiro.
  // Com simulação válida, o time escolhido no Resultado (com Candidatos, é um dos times da lista); sem ela, o titular.
  const campo=noCampo(0).length?noCampo(0):lados[0].pecas,L=lutasDaAba();
  const pks=L?L.pks:campo.map(p=>p.pk),casas=L?L.casas:campo.map(p=>p.casa),meu=pks.map((pk,i)=>praLuta(pk,casas[i]));
  if(L&&L.U.versoes.length>1){const t=titularDe(L.U),p=el('p','muted small fqtime');p.append('Time: ',el('b',null,descTexto(L.U,L.v,t,rotulosDe(L.U))),'. Para ver outro, escolha na lista do Resultado.');box.append(p);}
  else if(!L&&contarTimes()>1)box.append(el('p','muted small fqtime','Time titular. Simule para ver as fraquezas de cada time com os Candidatos.'));
  let advTime=null;
  if(!top){if(!noCampo(1).length){box.append(el('p','muted','Escolha o adversário para ver as fraquezas contra ele.'));return fim();}advTime=noCampo(1).map(p=>praLuta(p.pk,p.casa));}
  else if(!timesDoTop().length){box.append(el('p','muted','Times do top 100 indisponíveis agora.'));return fim();}
  const dele=top?alvo().de2:'dele';
  // No Top 100: todos os times ou só os que você perde (os números do "Por que você perde" do Resultado).
  if(L&&top&&L.nPerdas>0&&L.nPerdas<L.nTodos){const w=el('div','fqrecorte'),r=el('span','precrot','Contar');r.setAttribute('aria-hidden','true');
   w.append(r,chave('Lutas que contam',[['todos',`Os ${L.nTodos} times`],['perdas',L.nPerdas===1?'O único que você perde':`Os ${L.nPerdas} que você perde`]],L.so?'perdas':'todos',v=>{fraqRecorte=v;desenharFraquezas();}));box.append(w);}
  // 1. O que machuca: pelo motor; sem simulação, os tipos de golpe dele que acertam super efetivo em alguém.
  if(L){const R=somarLutas(L),lista=R.porTipo.filter(([,v])=>v>=.005),max=Math.max(lista[0]?.[1]||0,R.efeitos.pct)||1;
   const s1=secao(box,'fraq','Que golpe mais te machuca',`Fatia do dano que o seu time levou, por tipo de golpe (${L.rot}). Ícones: quem é fraco a ele.`);
   lista.forEach(([t,v],i)=>{const r=linhaTipo(t,v/max,`${pct.format(v*100)}%`,meu,pks);if(i>=5&&!fraqMais)r.hidden=true;s1.append(r);});
   // Os efeitos ficam sempre por último; abaixo de 5% só aparecem com a lista aberta (ou quando ela cabe inteira).
   if(R.efeitos.pct>=.005){const r=linhaEfeitos(R.efeitos.pct/max,`${pct.format(R.efeitos.pct*100)}%`,R.efeitos.lista);if(R.efeitos.pct<.05&&lista.length>5&&!fraqMais)r.hidden=true;s1.append(r);}
   if(lista.length>5){const b=el('button','toggle',fraqMais?'Mostrar menos':`Mostrar mais (${lista.length-5+(R.efeitos.pct>=.005&&R.efeitos.pct<.05?1:0)})`);b.type='button';b.setAttribute('aria-expanded',String(fraqMais));b.addEventListener('click',()=>transicao(()=>{fraqMais=!fraqMais;desenharFraquezas();}));s1.append(b);}
   // 2. O que trocar: quem cai em metade das lutas ou mais, o que mais tira HP dele nas lutas em que cai e os tipos
   // que resistem a esse golpe.
   const caem=pks.map((pk,i)=>({pk,i,caiu:R.caiu[i],d:R.derruba[i]})).filter(x=>x.caiu>=.5).sort((a,b)=>b.caiu-a.caiu).slice(0,2);
   const s2=secao(box,'troca','O que trocar',caem.length?'Quem cai em metade das lutas ou mais, o tipo de golpe que mais tira HP dele nas lutas em que cai e os tipos que resistem a esse golpe.':null);
   if(!caem.length)s2.append(el('p','fbom small',`Nenhum dos seus cai em metade das lutas ou mais${L.so?' contra esses times':''}.`));
   // Agrupa pelo que mais tira HP: dois que caem pelo mesmo tipo de golpe pedem a mesma troca.
   const grupos=new Map();for(const x of caem){const t=x.d?.tipo??'';if(!grupos.has(t))grupos.set(t,[]);grupos.get(t).push(x);}
   for(const [t,xs] of grupos){const c=el('div','fqcai');
    for(const x of xs){const cab=el('div','fqcaicab');cab.append(sprite(x.pk),el('b',null,nomeDe(x.pk)),el('span','fruim small',`cai em ${pct.format(x.caiu*100)}%`));if(x.d)cab.append(maisLeva(x.d));c.append(cab);}
    {const e=xs.find(x=>x.d?.maisEf);if(e)c.append(el('p','muted small fqlinha',`Efeitos (${nomesEfeito(e.d.ef.lista)}) são dano de passiva: nenhum tipo resiste.`));}
    if(t){const l2=el('div','fqlinha small');l2.append(el('span','muted',`Resistem a ${tipoPt(t)}: `));for(const r of resistemA(t))l2.append(tipoTag(r));c.append(l2);}
    s2.append(c);}
  }else{const P=top?F.pressaoMedia(timesDoTop()):F.pressao(advTime),frs=F.fraquezas(meu,P).filter(c=>c.fracos>0).sort((a,b)=>b.fracos-a.fracos||b.duplos-a.duplos);
   const s1=secao(box,'fraq',`Golpes ${dele} que acertam super efetivo`,null);
   const aviso=el('p','fqaviso small');aviso.append(el('b',null,'Simule'),` para ver qual tipo machuca de verdade e quem cai.`);s1.append(aviso);
   if(!frs.length)s1.append(el('p','fbom small',`Nenhum golpe ${dele} acerta super efetivo no seu time.`));
   for(const c of frs)s1.append(linhaTipo(c.tipo,null,'',meu,pks));}
  // 3. Cobertura: contra quem o seu time não tem golpe super efetivo.
  if(!top){const cov=F.cobertura(meu,advTime),sem=cov.map((c,i)=>({c,pk:noCampo(1)[i].pk})).filter(x=>!(x.c.melhor?.d>=1));
   const s3=secao(box,'cob',`Cobertura · ${cov.length-sem.length} de ${cov.length} com super efetivo`,null);
   if(sem.length){const l=el('div','fqlinha');l.append(el('span','muted small','Sem golpe super efetivo contra '));for(const x of sem){const c=el('span','pqpk');c.append(sprite(x.pk),` ${x.c.nome}`);l.append(c);}s3.append(l);}
   else s3.append(el('p','fbom small','O seu time tem golpe super efetivo contra todos.'));}
  else{const todos=timesDoTop().flat(),cov=F.cobertura(meu,todos),fr=cov.filter(c=>c.melhor?.d>=1).length/(cov.length||1);
   secao(box,'cob',`Cobertura · ${pct.format(fr*100)}% ${alvo().de2}`,`${pct.format(fr*100)}% dos Pokémon ${alvo().de2} levam golpe super efetivo do seu time (pela tabela de tipos, todos os times).`);}
  // 4. Os 18 tipos e a explicação, fechados.
  const s4=sub('Os 18 tipos',el('p','muted small','Golpe recebido × quantos do seu time são fracos, resistem ou são imunes.'));s4.classList.add('plano');box.append(s4);
  const t4=el('table','cmp fmapa'),h4=el('thead'),r4=el('tr'),b4=el('tbody');for(const x of ['Golpe','Fracos','Resistem','Imunes']){const c=el('th',null,x);c.scope='col';r4.append(c);}h4.append(r4);t4.append(h4,b4);
  for(const c of F.mapa(meu)){const tr=el('tr'),td=el('td');td.append(tipoTag(c.tipo));tr.append(td,el('td',c.fracos?'fruim':'muted',`${c.fracos}/${meu.length}`),el('td',null,String(c.resistem)),el('td',null,String(c.imunes)));b4.append(tr);}
  s4.append(t4);
  box.append(plano(sub('Como é calculado',
   el('p','muted small','O que machuca e quem cai vêm das lutas simuladas (as mesmas do Resultado). A fatia é do dano que o seu time levou em todas as lutas; em "O que trocar", "mais leva" conta só as lutas em que aquele Pokémon caiu. No Top 100 cada time pesa igual, e a chave escolhe entre todos os times e só os que você perde (menos de 50% de vitória, o corte do "Por que você perde" do Resultado).'),
   el('p','muted small','Efeitos são dano de passiva que o tipo não muda: queimadura, veneno, Leech Seed, Rocky Helmet, Whirlwind, Assurance, Charm e o golpe do aliado confuso.'),
   el('p','muted small','Fraco, resiste e cobertura vêm da tabela de tipos do PokeIdle: ×2,5 e ×5,5 contra, ×1/3 e ×1/6 a favor; imune só faz o golpe não ser usado.'))));
  fim();
 }

 function mostrarAba(aba){for(const [a,m] of [['aba-sim','cmp-sim'],['aba-fraq','fraq'],['aba-pos','posicoes']]){$(a).setAttribute('aria-pressed',String(a===aba));$(m).hidden=a!==aba;}desenharFraquezas();}
 // ---- Melhor posição (02/12/2026): as casas dos seus 5 do tabuleiro que mais vencem no motor contra o que está no
 // seletor (o adversário, ou os times do top 100), pela busca de js/melhor-posicao.js, em vários workers ao mesmo tempo.
 // Muda o tabuleiro direto, com Desfazer. Os Candidatos não entram: a busca usa os titulares.
 let busca=null,posNova=null,buscaInfo=null;
 // Progresso e resultado no cartão da Simulação (03/12/2026), como o Simular: a régua enche e, no fim, o cartão volta
 // com uma linha embaixo da régua. A posição nova fica com "Desfazer" enquanto o confronto for o mesmo.
 // A chave da busca leva também quem são os titulares (a do resultado não leva: ver chaveMeu).
 const chaveAtual=()=>(modoSim==='top'?chaveTop():chaveConfronto())+'|'+modoSim+'#'+noCampo(0).map(p=>p.id).join('.');
 function botaoBusca(){const b=$('melhorA');if(!b)return;b.textContent=busca?'Parar busca':'Melhor posição';b.classList.toggle('buscando',!!busca);b.disabled=!busca&&(!pronto()||simulando||noCampo(0).length<1);}
 function pararBusca(){if(busca)fimDaBusca('Busca parada. A posição não mudou.');}
 function redesenharCard(){$('veredito').replaceChildren();if(modoSim==='top'?ultimoTop:ultimo)(modoSim==='top'?vereditoTop:veredito)();else estadoVazio();}
 function fimDaBusca(texto,animar=true,fraq=false){
  if(!busca)return;for(const w of busca.ws)w.terminate();busca=null;document.querySelector('.arenasim')?.removeAttribute('aria-busy');
  if(!simulando)$('simular').disabled=!pronto();botaoBusca();
  if(texto)buscaInfo={texto,fraq,chave:chaveAtual()};
  if(animar)transicao(()=>{mostrarAba('aba-sim');redesenharCard();});else redesenharCard();
  desenharPosicoes();
 }
 // A linha embaixo da régua: só vale para o confronto e o modo em que foi escrita.
 function linhaBusca(){
  const k=chaveAtual();let p=null;
  if(posNova&&posNova.chave===k){p=el('p','muted small buscanota',`Posição nova · antes ${pct.format(posNova.antes*100)}% · `);const d=el('button','link','Desfazer');d.type='button';d.addEventListener('click',desfazerPosicao);p.append(d);}
  else if(buscaInfo&&buscaInfo.chave===k){p=el('p','muted small buscanota',buscaInfo.texto);
   // Com vitória baixa, o texto termina em "veja o que trocar em Fraquezas": o link abre a aba.
   if(buscaInfo.fraq){const f=el('button','link','Fraquezas');f.type='button';f.addEventListener('click',()=>transicao(()=>mostrarAba('aba-fraq')));p.append(f,'.');}}
  if(p)p.dataset.chave=k;return p;
 }
 function progressoBusca(p,texto){
  const g=document.querySelector('#veredito .gauge.carregando.busca'),at=`${Math.max(2,Math.round(p*100))}%`;
  if(g&&g.nextElementSibling?.firstChild){g.style.setProperty('--at',at);g.querySelector('.track').setAttribute('aria-valuenow',String(Math.round(p*100)));g.nextElementSibling.firstChild.textContent=texto;return;}
  const linha=reguaVazia('…',texto,p),c=el('button','link','Parar');linha.previousElementSibling.classList.add('busca');
  linha.previousElementSibling.querySelector('.track').setAttribute('aria-label','Busca da melhor posição');
  c.type='button';c.addEventListener('click',pararBusca);linha.append(c);
 }
 // As peças do seu lado deslizam da casa de antes para a nova (o tabuleiro é redesenhado inteiro). Sem depender do
 // ajuste de animações do sistema, como a transição dos blocos.
 const tileDe=p=>document.querySelector(`#tabuleiro .tile.casa[data-lado="0"][data-casa="${p.casa}"]`);
 function retratos(){const m=new Map();for(const p of noCampo(0)){const t=tileDe(p);if(t)m.set(p,t.getBoundingClientRect());}return m;}
 function deslizar(antes){
  if(!Element.prototype.animate)return;
  for(const [p,a] of antes){const t=tileDe(p);if(!t)continue;const b=t.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if(Math.abs(dx)<1&&Math.abs(dy)<1)continue;
   const filhos=[...t.children];if(!filhos.length)continue;t.classList.add('voando');let n=0;
   for(const f of filhos)f.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:320,easing:'cubic-bezier(.23,1,.32,1)'}).finished.catch(()=>{}).finally(()=>{if(++n===filhos.length)t.classList.remove('voando');});}
 }
 function desfazerPosicao(){
  if(!posNova||busca||simulando)return;const s=posNova;posNova=null;buscaInfo=null;
  const antes=retratos();for(const [p,c] of s.casas)p.casa=c;ultimo=s.ultimo;ultimoTop=s.ultimoTop;
  atualizar();deslizar(antes);transicao(()=>{mostrarAba('aba-sim');redesenharCard();});
 }
 // Cada worker recebe os times uma vez e depois só as casas de cada candidato.
 function avaliador(b){let seq=0;return (cands,n,inicio,placar)=>new Promise((ok,falha)=>{
  const res=new Array(cands.length);let prox=0,feitos=0;
  const manda=w=>{if(b.parado)return falha(Error('parado'));if(prox>=cands.length)return;const i=prox++,id=++seq;
   w.onmessage=e=>{const m=e.data||{};if(m.id!==id)return;if(m.t!=='avaliado')return falha(Error(m.msg||'erro'));res[i]=m.r[0];if(++feitos===cands.length)ok(res);else manda(w);};
   w.postMessage({t:'avaliar',id,cands:[cands[i]],n,inicio,placar});};
  b.ws.forEach(manda);});}
 // O "antes": o último Simular deste mesmo confronto, se houver (o número que a pessoa já viu); senão, o da busca.
 function vitoriasAntes(chaveAntes,r){
  if(modoSim==='top'){if(ultimoTop&&chaveAntes.startsWith(ultimoTop.chave+'|top#')){const n=ultimoTop.js.length,t=titularDe(ultimoTop),l=ultimoTop.resultados.slice(t*n,(t+1)*n);return l.reduce((s,x)=>s+x.vitoriasA/x.lutas,0)/l.length;}}
  else if(ultimo&&chaveAntes.startsWith(ultimo.chave+'|adv#')){const x=ultimo.resultados[titularDe(ultimo)];return x.vitoriasA/x.lutas;}
  return r.antes??taxaAchada(r);
 }
 // A % da posição que a busca devolveu. Sem outra posição melhor ela volta sem a %: sai das lutas que a de agora jogou na
 // última etapa.
 function taxaAchada(r){
  if(r.melhorou)return r.depois;if(r.antes!=null)return r.antes;
  const f=(r.finalistas||[]).find(x=>x.casas.join(',')===r.casas.join(','));return f?.pl.length?f.pl.reduce((s,x)=>s+x,0)/f.pl.length:undefined;
 }
 // Contra um jogador, a busca também parte da posição por papel (30/12/2026), quando ela é outra e a primeira não chegou a
 // vencer quase tudo. As duas achadas e a posição de agora jogam as mesmas lutas, com sorteios que as buscas não usaram:
 // fica a melhor das duas, e a segunda só entra se também ganhar da de agora com a margem de 95%.
 const QUASE_TUDO=.95;
 async function melhorDasDuas(r1,r2,inicial,avaliar){
  const ch=k=>k.join(',');if([ch(r1.casas),ch(inicial)].includes(ch(r2.casas)))return r1;
  const lista=ch(r1.casas)===ch(inicial)?[inicial,r2.casas]:[inicial,r1.casas,r2.casas],n=PokeIdleMelhorPosicao.ETAPAS.adv.confirma,x=await avaliar(lista,n,95e7,true),b=x[x.length-1];
  if(lista.length>2&&b.s<=x[1].s)return r1;
  const d=difPar([b.pl],[x[0].pl]);return d.d-d.mg>0?{casas:r2.casas,melhorou:true,antes:x[0].s/n,depois:b.s/n}:r1;
 }
 // ---- Posições (04/12/2026): contra a faixa, a Melhor posição não troca mais o tabuleiro sozinha. Ela traz
 // até 3 posições além da atual, escolhidas por critérios diferentes (maior média, vence mais adversários, menos
 // confrontos ruins), mede cada uma contra cada adversário e mostra um cartão por posição, na aba "Posições"; a pessoa
 // escolhe e clica em "Usar esta". O resultado fica guardado no navegador e vale enquanto o time, a
 // faixa e a leitura dos adversários forem os mesmos.
 const CHAVE_POSICOES='simulador-posicoes-v1',LUTAS_POSICOES=1000;
 // Sobe quando mudam as regras do motor ou a posição padrão dos adversários: as posições guardadas antes deixam de valer.
 const VERSAO_MOTOR=4;
 let posicoes=null;
 const chavePosicoes=()=>[VERSAO_MOTOR,noCampo(0).map(p=>codPk(p.pk)).join('!'),alvo().k,String(adversarios?.lidoEm||'')].join('|');
 function guardarPosicoes(){try{if(posicoes)localStorage.setItem(CHAVE_POSICOES,JSON.stringify(posicoes));else localStorage.removeItem(CHAVE_POSICOES);}catch{}}
 function lerPosicoes(){try{const p=JSON.parse(localStorage.getItem(CHAVE_POSICOES));if(p&&typeof p.chave==='string'&&Array.isArray(p.pos)&&Array.isArray(p.advs)&&p.pos.every(x=>Array.isArray(x.casas)&&Array.isArray(x.taxas)&&x.taxas.length===p.advs.length))posicoes=p;}catch{}}
 // A taxa de vitória contra cada adversário, a partir dos pontos luta a luta (a luta i foi contra o (inicio+i) % nB).
 function porAdversario(pl,inicio,nB){const v=new Float64Array(nB),q=new Uint32Array(nB);for(let i=0;i<pl.length;i++){const a=(inicio+i)%nB;v[a]+=pl[i];q[a]++;}return Array.from(v,(x,a)=>q[a]?x/q[a]:0);}
 // Média, quantos adversários vence (mais de 50%) e a média dos 10% piores confrontos.
 function medidas(t){const o=[...t].sort((a,b)=>a-b),k=Math.max(1,Math.ceil(t.length*.1)),m=Math.max(1,Math.ceil(t.length*.5)),md=l=>l.reduce((s,x)=>s+x,0)/l.length;return {media:md(t),vence:t.filter(x=>x>.5).length,pior:md(o.slice(0,k)),piorMetade:md(o.slice(0,m))};}
 // As candidatas saem das finalistas da busca: as duas melhores em cada critério na peneira (poucas lutas por
 // adversário), mais a posição que a busca confirmou. Depois elas jogam uma etapa intermediária e só então são escolhidas
 // as três: a de maior média, a que vence mais adversários entre as que sobram e a de menos confrontos ruins entre as que
 // sobram. Os nomes são neutros ("Posição 1, 2, 3"): quem é a melhor em cada número aparece destacado na comparação,
 // medido na etapa precisa. (Antes cada posição levava o nome do critério da peneira, e o número medido podia desmentir.)
 const ORDENS=[(a,b)=>b.media-a.media,(a,b)=>b.vence-a.vence||b.media-a.media,(a,b)=>b.pior-a.pior||b.piorMetade-a.piorMetade||b.media-a.media];
 // Pontos de partida da busca contra a faixa (04/12/2026): partindo só da posição atual, a busca anda de vizinha em
 // vizinha e só acha posições parecidas. Ela roda também a partir de uma posição por papel (tank na frente, quem ataca de
 // longe atrás), da automática do jogo (por alcance) e da atual espelhada; as repetidas saem.
 function pontosDePartida(campo,inicial){
  const especies=campo.map(p=>especie(p.pk)),ch=x=>x.join(','),lista=[inicial];
  const poe=k=>{if(Array.isArray(k)&&k.length===inicial.length&&k.every(Number.isInteger)&&new Set(k).size===k.length&&!lista.some(x=>ch(x)===ch(k)))lista.push(k);};
  try{poe(T.posicionar(campo.map(()=>null),especies));}catch{}
  try{poe(T.automaticas(campo.map(()=>null),especies.map(T.alcance)));}catch{}
  poe(inicial.map(k=>{const q=T.CASAS[k],f=T.FILEIRAS[q.fileira];return T.CASAS.findIndex(x=>x.fileira===q.fileira&&x.cx===f.de+f.ate-q.cx);}));
  return lista;
 }
 // De cada busca: o ponto de partida, a posição que ela confirmou e a melhor finalista em cada critério.
 function candidatasDaBusca(rs,inicial,nB){
  const ch=x=>x.join(','),lista=[],poe=k=>{if(k&&ch(k)!==ch(inicial)&&!lista.some(x=>ch(x.casas)===ch(k)))lista.push({casas:k});};
  for(const {partida,r} of rs){
   poe(partida);if(r.melhorou)poe(r.casas);
   const fin=(r.finalistas||[]).map(f=>({casas:f.casas,...medidas(porAdversario(f.pl,f.inicio,nB))}));
   for(const ordem of ORDENS)poe([...fin].sort(ordem)[0]?.casas);
  }
  return lista;
 }
 // Das candidatas já medidas (cada uma com as taxas por adversário), as três: uma por critério, sem repetir. Duas
 // posições com um Pokémon uma casa para o lado costumam dar o mesmo resultado contra todo mundo: só entra a candidata
 // que muda pelo menos um confronto em 10 pontos ou mais em relação à atual e a cada uma das já escolhidas (as lutas têm
 // os mesmos sorteios, então posições equivalentes dão números iguais, não parecidos por acaso).
 const DIFERENCA_MINIMA=.1;
 const mesmoResultado=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<DIFERENCA_MINIMA);
 function tresPosicoes(cands,atual){
  const resto=cands.map(x=>({...x,...medidas(x.taxas)})),saida=[],fixas=[atual];
  for(const ordem of ORDENS){resto.sort(ordem);const i=resto.findIndex(x=>!fixas.some(t=>mesmoResultado(x.taxas,t)));if(i<0)continue;const [p]=resto.splice(i,1);saida.push(p);fixas.push(p.taxas);}
  return saida;
 }
 // Cada posição joga N lutas contra cada adversário, todas com os mesmos sorteios, repartidas entre os workers.
 function medirPosicoes(b,lista,nB,N,aoProgresso){
  const partes=Math.min(N,Math.max(1,b.ws.length*2)),porParte=Math.ceil(N/partes),tarefas=[];
  lista.forEach((p,i)=>{for(let k=0,feito=0;feito<N;k++,feito+=porParte)tarefas.push({i,inicio:5e8+k*porParte*nB,n:Math.min(porParte,N-feito)*nB});});
  const soma=lista.map(()=>({v:new Float64Array(nB),q:new Uint32Array(nB)}));let prox=0,feitas=0,seq=5e6;
  return new Promise((ok,falha)=>{
   const manda=w=>{if(b.parado||busca!==b)return falha(Error('parado'));if(prox>=tarefas.length)return;const t=tarefas[prox++],id=++seq;
    w.onmessage=e=>{const d=e.data||{};if(d.id!==id)return;if(d.t!=='avaliado')return falha(Error(d.msg||'erro'));
     const pl=d.r[0].pl,s=soma[t.i];for(let k=0;k<pl.length;k++){const a=(t.inicio+k)%nB;s.v[a]+=pl[k];s.q[a]++;}
     aoProgresso(++feitas/tarefas.length);if(feitas===tarefas.length)ok(soma.map(x=>Array.from(x.v,(y,a)=>x.q[a]?y/x.q[a]:0)));else manda(w);};
    w.postMessage({t:'avaliar',id,cands:[lista[t.i].casas],n:t.n,inicio:t.inicio,placar:true});};
   b.ws.forEach(manda);});
 }
 async function concluirPosicoes(b,rs,{inicial,nB,chave,mostra}){
  const N=Math.min(LUTAS_TOP,LUTAS_POSICOES),N1=Math.min(N,100),fx=naFaixa(),cands=candidatasDaBusca(rs,inicial,nB);
  let lista=[{rot:'Atual',casas:inicial}],taxas;
  try{
   // Etapa intermediária: as candidatas com N1 lutas por adversário, para escolher as três.
   if(cands.length){const t1=await medirPosicoes(b,[{casas:inicial},...cands],nB,N1,f=>mostra(.6+.1*f,'Escolhendo as posições'));if(busca!==b)return;
    lista=lista.concat(tresPosicoes(cands.map((x,i)=>({casas:x.casas,taxas:t1[i+1]})),t1[0]).map(x=>({casas:x.casas})));}
   taxas=await medirPosicoes(b,lista,nB,N,f=>mostra(.7+.3*f,'Medindo cada posição contra cada adversário'));
  }catch{if(busca===b&&!b.parado)fimDaBusca('A busca falhou. Tente de novo.');return;}
  if(busca!==b)return;
  // As novas em ordem de média (medida agora), com nomes neutros.
  {const novas=lista.slice(1).map((p,i)=>({p,t:taxas[i+1],m:medidas(taxas[i+1]).media})).sort((x,y)=>y.m-x.m);
   lista=[lista[0],...novas.map((x,i)=>({rot:`Posição ${i+1}`,casas:x.p.casas}))];taxas=[taxas[0],...novas.map(x=>x.t)];}
  posicoes={chave,em:Date.now(),lutas:N,candidatas:cands.length,partidas:rs.length,advs:fx.map(x=>({nick:x.j.nick,posicao:x.j.posicao??null})),
   pos:lista.map((p,i)=>({rot:p.rot,casas:p.casas,taxas:taxas[i].map(x=>Math.round(x*1000)/1000),...medidas(taxas[i])}))};
  guardarPosicoes();
  const v=posicoes.pos[0].media,quem='os times da faixa';
  if(lista.length===1&&cands.length&&v>=.2)fimDaBusca('A busca não achou posição com resultado diferente da sua contra estes adversários.');
  else if(lista.length>1)fimDaBusca(`${lista.length-1} ${lista.length===2?'posição nova':'posições novas'} para comparar, na aba Posições. Nada mudou no tabuleiro.`);
  if(lista.length>1&&busca===null)transicao(()=>mostrarAba('aba-pos'));
  else if(v<.01)fimDaBusca(`Nenhuma posição fez o seu time vencer ${quem}. O que pesa é a escolha dos Pokémon, não a posição: veja o que trocar em `,true,true);
  else if(v<.2)fimDaBusca('Sua posição já é a melhor encontrada, mas o seu time vence pouco aqui. Veja o que trocar em ',true,true);
  else fimDaBusca('Sua posição já é a melhor encontrada.');
 }
 // O meio tabuleiro de uma posição (as mesmas casas do tabuleiro grande), com os seus Pokémon.
 function miniTabuleiro(casas){
  const g=el('div','minitab'),campo=noCampo(0),porCasa=new Map(casas.map((k,i)=>[k,campo[i]]));
  for(let f=0;f<5;f++)for(let col=0;col<8;col++){const k=T.CASAS.findIndex(x=>x.fileira===f&&x.cx-11===col);if(k<0){g.append(el('span','mt fora'));continue;}
   const t=el('span','mt'+(f===0?' frente':'')),p=porCasa.get(k);if(p){t.classList.add('tem');t.append(sprite(p.pk,'sprite mini'));t.title=nomeDe(p.pk);}g.append(t);}
  g.setAttribute('role','img');g.setAttribute('aria-label','Posição: '+casas.map((k,i)=>`${campo[i]?nomeDe(campo[i].pk):'?'} na fileira ${(T.CASAS[k]?.fileira??0)+1}`).join(', '));
  return g;
 }
 function usarPosicao(i){
  if(busca||simulando||!posicoes)return;const campo=noCampo(0),p=posicoes.pos[i];if(!p||campo.length!==p.casas.length)return;
  const antes=retratos(),agora=campo.map(q=>q.casa).join(','),atualNaLista=posicoes.pos.find(x=>x.casas.join(',')===agora);
  posNova={antes:(atualNaLista||posicoes.pos[0]).media,casas:campo.map(q=>[q,q.casa]),ultimo,ultimoTop,chave:null};
  campo.forEach((q,k)=>{q.casa=p.casas[k];});posNova.chave=chaveAtual();buscaInfo=null;
  atualizar();deslizar(antes);simular({semRolar:true});
 }
 function desenharPosicoes(){
  const box=$('posicoes');if(!box)return;
  const vale=!!posicoes&&modoSim==='top'&&!busca&&posicoes.chave===chavePosicoes()&&noCampo(0).length===posicoes.pos[0].casas.length;
  // A aba "Posições" só existe enquanto houver posições que valem para o time e os adversários de agora.
  $('aba-pos').hidden=!vale;if(!vale&&$('aba-pos').getAttribute('aria-pressed')==='true')mostrarAba('aba-sim');
  box.replaceChildren();if(!vale)return;
  const P=posicoes,n=P.advs.length,mg=1.96*Math.sqrt(.25/P.lutas),noTab=noCampo(0).map(p=>p.casa).join(','),d=new Date(P.em);
  const cls=x=>x-mg>.5?'fbom':x+mg<.5?'fruim':null,por=x=>`${pct.format(x*100)}%`,quem=a=>a.posicao?`${a.posicao}º ${a.nick}`:a.nick;
  box.append(el('h3',null,'Posições para comparar'));
  const nota=el('p','muted small',`Calculadas em ${d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})} às ${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})} · ${inteiro.format(P.lutas)} lutas contra cada adversário · `),ref=el('button','link','Refazer');
  ref.type='button';ref.addEventListener('click',()=>melhorPosicao(true));nota.append(ref);box.append(nota);
  // Menos de três posições novas: a busca testou outras, mas elas davam o mesmo resultado contra todos os adversários.
  if(P.pos.length<4&&P.candidatas>P.pos.length-1)box.append(el('p','muted small',`A busca partiu de ${P.partidas||1} ${(P.partidas||1)===1?'posição':'posições'} e testou ${P.candidatas} candidatas; as que ficaram de fora davam o mesmo resultado que estas contra todos os adversários (diferença menor que 10 pontos em cada confronto).`));
  const usar=(i,p)=>{const aqui=p.casas.join(',')===noTab,b=el('button',aqui?'usar aqui':'usar',aqui?'No tabuleiro':'Usar esta');b.type='button';b.disabled=aqui;if(!aqui)b.addEventListener('click',()=>usarPosicao(i));return b;};
  // Os três números de cada posição; o melhor de cada número entre as posições fica destacado (quando não é empate geral).
  const topo3=['media','vence','pior'].map(k=>{const v=P.pos.map(p=>p[k]),mx=Math.max(...v);return v.every(x=>x===mx)?null:mx;});
  const numeros=p=>{const d=el('div','posnum'),linha=(k,i,texto)=>{const s=el('span',p[k]===topo3[i]?'num melhor':'num',texto);if(p[k]===topo3[i])s.title='O melhor entre as posições';d.append(s);};
   linha('media',0,`${por(p.media)} de média`);linha('vence',1,`vence ${p.vence} de ${n}`);linha('pior',2,`10% piores: ${por(p.pior)}`);return d;};
  {
   const g=el('div','poscards');
   P.pos.forEach((p,i)=>{const cd=el('div','poscard');cd.append(el('h4',null,p.rot),miniTabuleiro(p.casas),numeros(p));
    const ord=P.advs.map((a,k)=>({a,x:p.taxas[k]})).sort((x,y)=>x.x-y.x),lista=el('ol','posadv');
    const linha=o=>{const li=el('li');li.append(el('span','pnome',quem(o.a)),el('span',cls(o.x),por(o.x)));return li;};
    cd.append(el('p','muted small','Piores confrontos'));ord.slice(0,5).forEach(o=>lista.append(linha(o)));cd.append(lista);
    if(ord.length>5){const dt=el('details','postodos'),sm=el('summary',null,'Mostrar mais'),l2=el('ol','posadv');ord.slice(5).forEach(o=>l2.append(linha(o)));dt.append(l2,sm);dt.addEventListener('toggle',()=>{sm.textContent=dt.open?'Mostrar menos':'Mostrar mais';});cd.append(dt);}
    cd.append(usar(i,p));g.append(cd);});
   box.append(g);
  }
 }
 async function melhorPosicao(forcar){
  if(busca||simulando||!pronto())return;
  // Posições já calculadas para este time contra estes adversários: mostra as guardadas (o "Refazer" força a busca).
  if(forcar!==true&&modoSim==='top'&&posicoes&&posicoes.chave===chavePosicoes()&&!$('aba-pos').hidden){transicao(()=>mostrarAba('aba-pos'));if(innerWidth<821)$('posicoes').scrollIntoView({block:'start'});return;}
  const campo=noCampo(0),top=modoSim==='top',inicial=campo.map(p=>p.casa),chavePos=top?chavePosicoes():null;
  const base=campo.map(p=>praLuta(p.pk,null)),bs=top?naFaixa().map(x=>timeDoTop(x.j)):[noCampo(1).map(p=>praLuta(p.pk,p.casa))];
  const chaveAntes=chaveAtual(),n=Math.max(1,Math.min(8,(navigator.hardwareConcurrency||2)-1));
  const b=busca={parado:false,ws:[],chave:chaveAntes};buscaInfo=null;posNova=null;semAvisoVelho();
  for(let k=0;k<n;k++){const w=new Worker(urlDoWorker());w.onerror=()=>{if(busca===b)fimDaBusca('A busca falhou. Tente de novo.');};w.postMessage({t:'preparar',base,bs});b.ws.push(w);}
  $('simular').disabled=true;botaoBusca();document.querySelector('.arenasim')?.setAttribute('aria-busy','true');
  avisoSim('');
  // A régua só anda para a frente: a busca para antes das 5 rodadas quando não acha mais nada.
  const esc=top?.6:1; // contra a faixa, os 40% finais da régua são a medição das posições
  let visto=0;const mostra=(p,texto)=>{visto=Math.max(visto,p);if(busca===b)progressoBusca(visto,`${texto} · ${pct.format(Math.round(visto*100))}% `);};
  transicao(()=>{mostrarAba('aba-sim');mostra(0,'Buscando a melhor posição');});
  const papel=top?null:T.posicionar(campo.map(()=>null),campo.map(p=>especie(p.pk)));
  const partidas=top?pontosDePartida(campo,inicial):papel.join(',')===inicial.join(',')?[inicial]:[inicial,papel],rs=[];let r;
  try{for(let i=0;i<partidas.length;i++){
   if(!top&&i&&taxaAchada(rs[0].r)>=QUASE_TUDO)break;
   const de=i/partidas.length*esc,larg=esc/partidas.length,texto=partidas.length>1&&(top||i)?`Buscando a melhor posição (${i+1} de ${partidas.length})`:'Buscando a melhor posição';
   // A busca longe (posições bem diferentes, quando a achada vence pouco) só na primeira: contra a faixa, as outras já
   // partem da automática e da espelhada. Contra um jogador, na segunda também, se a primeira venceu pouco.
   r=await PokeIdleMelhorPosicao.buscar({inicial:partidas[i],modo:top?'top':'adv',avaliar:avaliador(b),parar:()=>b.parado||busca!==b,
    longe:i===0||!top&&taxaAchada(rs[0].r)<PokeIdleMelhorPosicao.LONGE.limite,
    aoProgresso:({fase,rodada,rodadas,feitas,total,feitos,de:ate})=>fase==='confere'?mostra(de+.92*larg,'Conferindo a posição nova'):fase==='longe'?mostra(de+(.9+.02*feitos/ate)*larg,'Procurando em posições bem diferentes'):mostra(de+Math.min(.9,(rodada-1+feitas/total)/rodadas*.9)*larg,texto)});
   if(busca!==b||!r)return;rs.push({partida:partidas[i],r});}
   if(!top){r=rs[0].r;if(rs[1]){mostra(.96,'Conferindo a posição nova');r=await melhorDasDuas(r,rs[1].r,inicial,avaliador(b));}}}
  catch{if(busca===b)fimDaBusca('A busca falhou. Tente de novo.');return;}
  if(busca!==b)return;
  if(chaveAtual()!==chaveAntes){fimDaBusca(null);return;}
  if(top){await concluirPosicoes(b,rs,{inicial,nB:bs.length,chave:chavePos,mostra});return;}
  // Sem posição melhor (03/12/2026): com vitória perto de zero, o problema é o time, não a posição; com vitória baixa,
  // a posição é a melhor mas o time vence pouco. Os dois apontam para "O que trocar" nas Fraquezas.
  if(!r.melhorou){const v=vitoriasAntes(chaveAntes,r),quem=top?'os times da faixa':'este adversário';
   if(v<.01)fimDaBusca(`Nenhuma posição fez o seu time vencer ${quem}. O que pesa é a escolha dos Pokémon, não a posição: veja o que trocar em `,true,true);
   else if(v<.2)fimDaBusca('Sua posição já é a melhor encontrada, mas o seu time vence pouco aqui. Veja o que trocar em ',true,true);
   else fimDaBusca('Sua posição já é a melhor encontrada.');
   // O resultado na tela era de um tabuleiro de antes (03/12/2026): simula a posição de agora, como quando acha uma nova.
   if(modoSim==='top'?!!ultimoTop&&ultimoTop.chave!==chaveTop():!!ultimo&&ultimo.chave!==chaveConfronto())simular({semRolar:true});
   return;}
  const antes=retratos();
  posNova={antes:vitoriasAntes(chaveAntes,r),casas:campo.map(p=>[p,p.casa]),ultimo,ultimoTop,chave:null};
  campo.forEach((p,i)=>{p.casa=r.casas[i];});posNova.chave=chaveAtual();
  fimDaBusca(null,false);atualizar();deslizar(antes);
  simular({semRolar:true});
 }
 // ---- Contra a faixa do ranking: o seu time (só quem está no tabuleiro) contra cada time da faixa do top 100.
 // Os adversários em posição automática; o que está no tabuleiro usa a posição que você deu a ele.
 function timeDoTop(j){
  if(j.casas)return j.time.map((pk,i)=>praLuta(doTop(pk,j.nick),j.casas[i]));
  if(lados[1].jogador===j.nick&&lados[1].pecas.length&&lados[1].pecas.every(p=>p.casa!=null))return lados[1].pecas.map(p=>praLuta(p.pk,p.casa));
  const pks=j.time.slice(0,MAX_TIME).map(pk=>doTop(pk,j.nick)),casas=posicaoDoJogo(pks);
  return pks.map((pk,i)=>praLuta(pk,casas[i]));
 }
 function simularTop(rolar=true){
  const V=versoesDoTime(),varios=V.lista.length>1,fx=naFaixa(),js=fx.map(x=>x.j),idx=fx.map(x=>x.a);
  const meus=V.lista.map(ps=>ps.map((p,i)=>praLuta(p.pk,V.casas[i]))),deles=js.map(timeDoTop);
  // Cada time contra cada adversário, com o mesmo sorteio para todos os times (a semente é a do adversário).
  const confrontos=meus.flatMap((m,k)=>js.map((j,a)=>({rotulo:`${k}:${a}`,a:m,b:deles[a],semente:idx[a],placar:varios})));
  if(!worker){worker=new Worker(urlDoWorker());worker.onerror=()=>{fimDaSimulacao();estadoVazio();avisoSim('A simulação falhou. Tente de novo.');worker?.terminate();worker=null;};}
  const id=++simId;const ctx={modo:'top',...timesDaSimulacao(V),js,idx,faixa:alvo(),lutas:LUTAS_TOP,chave:chaveTop(),total:LUTAS_TOP*confrontos.length,t0:performance.now()};worker.onmessage=e=>receber(e.data,id,ctx);
  simulando=true;ultimoTop=null;semAvisoVelho();$('simular').disabled=true;$('simular').textContent='Simulando…';avisoSim('');
  transicao(()=>{mostrarAba('aba-sim');progresso(0,LUTAS_TOP*confrontos.length);});
  if(rolar&&innerWidth<821)$('cmp-sim').scrollIntoView({block:'start'});
  worker.postMessage({t:'simular',id,n:LUTAS_TOP,confrontos});
 }
  function vereditoTop(){
  const k=guardarFoco(),box=$('veredito'),{resultados,versoes,times,js,idx}=ultimoTop,n=js.length,varios=versoes.length>1;box.replaceChildren();
  const porVersao=versoes.map((v,vi)=>resultados.slice(vi*n,(vi+1)*n).map((r,a)=>({r,j:js[a],a,pct:r.vitoriasA/r.lutas})));
  // Régua geral de cada versão: média simples dos 100.
  const geral=porVersao.map(l=>{const v=l.reduce((s,x)=>s+x.r.vitoriasA,0),t=l.reduce((s,x)=>s+x.r.lutas,0),m=l.reduce((s,x)=>s+x.pct,0)/l.length;return {vitoriasA:Math.round(m*t),lutas:t};});
  // Com Candidatos: a lista dos times (média contra todos os adversários) e, abaixo, os números do time escolhido.
  let L=null;
  if(varios){L=linhasDosTimes(ultimoTop,geral.map((g,vi)=>({p:g.vitoriasA/g.lutas,mg:margem(g.vitoriasA,g.lutas),pl:porVersao[vi].map(x=>x.r.placar)})));if(topVersao==null||!versoes[topVersao])topVersao=L.melhor.k;}else topVersao=0;
  box.append(regua(geral[topVersao],varios?`${rotuloSel(L,topVersao)} contra ${ultimoTop.faixa.frase}`:`Vitórias contra ${ultimoTop.faixa.frase}`).box);
  {const l=linhaBusca();if(l)box.append(l);}
  if(varios)box.append(blocoTimes(ultimoTop,L,topVersao,ultimoTop.chave===chaveTop(),v=>{topVersao=v;vereditoTop();},vereditoTop));
  const lista=porVersao[topVersao];
  // Acima de 20 times, blocos de 10 posições: onde você mais perde. Até 20, a tabela mostra todos.
  const blocos=[];if(n>20)for(let a=ultimoTop.faixa.de;a<=ultimoTop.faixa.ate;a+=10){const b=Math.min(a+9,ultimoTop.faixa.ate);blocos.push([a,b,rotuloFaixa(a,b).rot]);}
  const fx=blocos.map(([de,ate,rot])=>{const l=lista.filter(x=>x.j.posicao>=de&&x.j.posicao<=ate);return {rot,n:l.length,pct:l.length?l.reduce((s,x)=>s+x.pct,0)/l.length:null};}).filter(f=>f.n);
  // O bloco em que você mais perde só é marcado se algum outro bloco mostra uma % maior (05/12/2026: com tudo em 100%,
  // o primeiro bloco saía marcado).
  const menor=fx.reduce((a,b)=>b.pct<a.pct?b:a,fx[0]),pior=menor&&fx.some(f=>Math.round(f.pct*100)>Math.round(menor.pct*100))?menor:null,fbox=el('div','faixas');
  for(const f of fx){const c=el('div','faixa'+(f===pior?' pior':''));c.append(el('span',null,f.rot),el('b',null,`${pct.format(f.pct*100)}%`));if(f===pior)c.append(el('small',null,'onde você mais perde'));fbox.append(c);}
  if(fx.length)box.append(fbox);
  // Por quê: somando os confrontos em que você perde (menos de 50%; sem nenhum, os 10 piores).
  let perdas=lista.filter(x=>x.pct<.5);const todasPerdas=perdas.length;if(!perdas.length)perdas=[...lista].sort((a,b)=>a.pct-b.pct).slice(0,10);
  const un=k=>k===1?'time':'times';
  const pq=el('div','porque');pq.append(el('h3',null,todasPerdas?`Por que você perde (${todasPerdas} de ${n} ${un(n)})`:`Onde você vai pior${n>1?` (os ${Math.min(10,n)} piores times)`:''}`));
  // Quem mais te derruba: dano causado ao seu time pelos Pokémon adversários, somado por espécie.
  const dano=new Map();let danoTot=0;
  for(const x of perdas)x.r.porPokemon.b.forEach((p,i)=>{const pk=x.j.time[i];if(!pk)return;const e=central.species.get(pk.especie);if(!e)return;const v=p.dano;danoTot+=v;const y=dano.get(e.id)||{pk:doTop(pk,null),v:0,times:new Set()};y.v+=v;y.times.add(x.a);dano.set(e.id,y);});
  const quem=[...dano.values()].sort((a,b)=>b.v-a.v).slice(0,3);
  if(quem.length){const l=el('div','pqlinha');l.append(el('span','muted small','Quem mais te derruba: '));for(const y of quem){const c=el('span','pqpk');c.append(sprite(y.pk),` ${nomeDe(y.pk)} `,el('span','muted small',`${pct.format(y.v/danoTot*100)}% do dano · em ${y.times.size} ${un(y.times.size)}`));l.append(c);}pq.append(l);}
  // O seu que mais cai e com que tipo de golpe; e o tipo que mais machuca o time.
  // Mesma conta da aba Fraquezas com "os que você perde" (somarLutas): cada time com o mesmo peso.
  const meus=times[topVersao],RP=somarLutas({pks:meus,lutas:perdas.map(x=>x.r.porPokemon.a)}),nessas=perdas.length===1?'nesse time':`nesses ${perdas.length} times`;
  const fraco=meus.map((pk,i)=>({pk,caiu:RP.caiu[i],d:RP.derruba[i]})).sort((a,b)=>b.caiu-a.caiu)[0];
  if(fraco){const l=el('div','pqlinha'),pk=el('span','pqpk');pk.append(sprite(fraco.pk),` ${nomeDe(fraco.pk)}`);l.append(el('span','muted small','Seu que mais cai: '),pk,el('span','muted small',`cai em ${pct.format(fraco.caiu*100)}% dessas lutas`));if(fraco.d)l.append(maisLeva(fraco.d));pq.append(l);}
  const tTime=RP.porTipo[0];
  if(tTime){const l=el('div','pqlinha');l.append(el('span','muted small',`Tipo de golpe que mais machuca o seu time ${nessas}: `),tipoTag(tTime[0]),el('span','muted small',` ${pct.format(tTime[1]*100)}% do dano recebido`));pq.append(l);}
  box.append(pq);
  // Os 100, do pior para o melhor para você; clicar carrega o time no tabuleiro.
  const ord=[...lista].sort((a,b)=>a.pct-b.pct),t=el('table','cmp toptab'),th=el('thead'),hr=el('tr'),tb=el('tbody');
  for(const x of ['Jogador','Time','Você vence']){const c=el('th',null,x);c.scope='col';hr.append(c);}th.append(hr);t.append(th,tb);
  ord.forEach((x,i)=>{const tr=el('tr'),c1=el('td'),b=el('button','link',`${x.j.posicao}º ${x.j.nick}`);b.type='button';b.title='Carregar este time no tabuleiro';
   b.addEventListener('click',()=>{carregarTime(1,idx[x.a]);mudarModo('adv');if(innerWidth<821)document.querySelector('.arenaboard').scrollIntoView({block:'start'});});c1.append(b);
   const c2=el('td','topsprites');for(const pk of x.j.time.slice(0,MAX_TIME))c2.append(sprite(doTop(pk,null)));
   const m=margem(x.r.vitoriasA,x.r.lutas),cls=x.pct*100+m<50?'fruim':x.pct*100-m>50?'fbom':null;
   tr.append(c1,c2,el('td',cls,`${pct.format(x.pct*100)}%`));if(n>20&&i>=10&&!topMais)tr.hidden=true;tb.append(tr);});
  const w=el('div','cmpscroll');w.append(t);box.append(w);
  if(n>20){const b=el('button','toggle',topMais?'Mostrar menos':`Mostrar mais (${ord.length-10})`);b.type='button';b.setAttribute('aria-expanded',String(topMais));b.addEventListener('click',()=>transicao(()=>{topMais=!topMais;vereditoTop();}));box.append(b);}
  const conf=el('div','confblock');{const fora=foraDaFaixa();if(fora.length)conf.append(el('p','muted small',`${fora.map(j=>`${j.posicao}º ${j.nick}`).join(' e ')} ${fora.length===1?'ficou':'ficaram'} de fora: é o seu time.`));}
  if(varios)conf.append(el('p','muted small',`${inteiro.format(versoes.length)} times seus, cada um contra ${n===1?'o mesmo adversário':`os mesmos ${n} adversários`}.`));
  conf.append(el('p','muted small',`${n} ${n===1?'time':'times'} · ${inteiro.format(ultimoTop.lutas)} lutas cada · adversários na posição automática do jogo.`));box.append(conf);
  voltarFoco(k);
 }
 function mudarModo(m){
  if(modoSim===m)return;modoSim=m;$('arena').classList.toggle('modotop',m==='top');
  $('advnota-texto').textContent=m==='top'?'Na faixa, cada time fica na posição automática.':'Para um resultado fiel ao jogo, use a posição real do adversário.';
  transicao(()=>{mostrarAba('aba-sim');$('veredito').replaceChildren();if(m==='top'&&ultimoTop)vereditoTop();else if(m==='adv'&&ultimo)veredito();atualizar();});
 }
 function atualizar(){
  if(modoSim==='top'&&faixa.ate>100&&!ranking)carregarRanking();
  if(busca&&busca.chave!==chaveAtual())fimDaBusca(null,false);// quem mudou foi a pessoa: para sem texto
  {const bn=$('veredito').querySelector('.buscanota');if(bn&&bn.dataset.chave!==chaveAtual())bn.remove();}
  normalizar();desenhar();gravarEndereco();guardarTimes();desenharFraquezas();if(!simulando)$('simular').disabled=!pronto()||!!busca;botaoBusca();
  const j=lados[1].jogador,pos=j?todos().find(x=>x.nick===j)?.posicao:null;
  $('sim-titulo').textContent=modoSim==='top'?`Seu time × ${alvo().rot}`:lados[1].pecas.length?`Seu time × ${j?`${pos?`${pos}º `:''}${j}`:'adversário'}`:'Seu time × adversário';
  estadoVazio();infoLeitura();
  // O titular mudou sem mudar os times (Tornar titular, Desfazer): a lista do resultado marca o titular de agora.
  {const U=modoSim==='top'?ultimoTop:ultimo;if(U&&U.versoes.length>1&&!simulando&&!busca&&$('veredito').querySelector('.times')&&titularDe(U)!==U.tVisto)redesenharCard();}
  document.dispatchEvent(new CustomEvent('pi-estado',{detail:{modo:modoSim,jogador:lados[1].jogador,posicao:pos??null,faixa:{de:faixa.de,ate:faixa.ate},times:contarTimes()}}));
  desenharPosicoes();
  const velho=!simulando&&!busca&&(modoSim==='top'?!!ultimoTop&&ultimoTop.chave!==chaveTop():!!ultimo&&ultimo.chave!==chaveConfronto())&&!$('veredito').querySelector('.gauge.empty');$('velho').hidden=!velho;$('cmp-sim').classList.toggle('velho',velho);
 }
 // "Seu nick" (01/12/2026): o time de qualquer um dos treinadores do Ranqueado do mês (até 2.500), pelo nick exato. Só o
 // arquivo daquele nick é baixado (64 arquivos pelo código do nick, o mesmo do gerador dos arquivos).
 const treinadorArquivo=nick=>{let h=0x811c9dc5;for(const c of String(nick).trim().toLowerCase()){h^=c.codePointAt(0);h=Math.imul(h,0x01000193)>>>0;}return (h%64).toString(16).padStart(2,'0');};
 const quandoLido=iso=>{const d=new Date(iso);return `${d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})} às ${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`;};
 const baixarTreinadores=async arquivo=>{const r=await fetch(`treinadores/${arquivo}.json`,{cache:'no-cache'});if(!r.ok)throw Error(r.status);return limparTimes(await r.json());};
 // O ranking do mês inteiro, para a faixa acima do 100º: os 64 arquivos de treinadores, uma vez só por visita.
 const avisarFaixa=()=>document.dispatchEvent(new CustomEvent('pi-faixa'));
 async function carregarRanking(){
  if(ranking)return;ranking='carregando';avisarFaixa();
  try{const partes=await Promise.all(Array.from({length:64},(_,i)=>baixarTreinadores(i.toString(16).padStart(2,'0'))));
   ranking={lidoEm:partes[0].lidoEm,jogadores:partes.flatMap(p=>p.jogadores).filter(j=>j.posicao>0).sort((a,b)=>a.posicao-b.posicao)};}
  catch{ranking='erro';}
  avisarFaixa();
  // Como na troca de faixa: o cartão mostra o resultado só se ele ainda vale para a faixa de agora.
  if(modoSim==='top'&&!simulando&&!busca){$('veredito').replaceChildren();if(ultimoTop&&ultimoTop.chave===chaveTop())vereditoTop();}
  atualizar();
 }
 async function puxarPorNick(){
  const nick=$('nickbusca').value.trim(),info=$('nickinfo');if(!nick){info.textContent='Digite o seu nick.';return;}
  // Quem está no top 100 vem da leitura de hora em hora, já carregada para os adversários (05/12/2026): o arquivo por
  // nick só muda de 6 em 6 horas e trazia um time mais velho que o da lista ao lado.
  const doTopo=adversarios?.jogadores?.find(x=>x.nick.toLowerCase()===nick.toLowerCase());
  if(doTopo){usarTime(0,doTopo);info.textContent=`Time do Ranqueado de ${doTopo.nick}, lido em ${quandoLido(adversarios.lidoEm)}.`;return;}
  const b=$('nickpuxar');b.disabled=true;info.textContent='Procurando…';
  try{
   const dados=await baixarTreinadores(treinadorArquivo(nick)),j=(dados.jogadores||[]).find(x=>x.nick.toLowerCase()===nick.toLowerCase());
   const quando=quandoLido(dados.lidoEm);
   if(!j){info.textContent=`${nick} não está entre os treinadores do Ranqueado do mês com time montado (lido em ${quando}). Dá para adicionar colando as fichas.`;return;}
   usarTime(0,j);info.textContent=`Time do Ranqueado de ${j.nick}, lido em ${quando}.`;
  }catch{info.textContent='Não deu para buscar agora; tente de novo em instantes.';}
  finally{b.disabled=false;}
 }
 function limparTimes(dados){const js=(dados?.jogadores||[]).map(j=>({...j,time:(j.time||[]).filter(pk=>pkValido(doTop(pk,null)))})).filter(j=>j.time.length);return {...dados,jogadores:js};}
 // De quando são os times: o top 100 (leitura de hora em hora) e, com a faixa acima do 100º, o resto do ranking (de 6
 // em 6 horas).
 function infoLeitura(){
  if(!adversarios)return;const sem=Math.max(0,100-adversarios.jogadores.length),semTxt=sem?` · ${sem} ${sem===1?'jogador sem time montado':'jogadores sem time montado'}`:'';
  $('advinfo').textContent=modoSim==='top'&&faixa.ate>100&&ranking?.jogadores
   ?`Ranking do mês: top 100 lido em ${quandoLido(adversarios.lidoEm)}; do 101º em diante, em ${quandoLido(ranking.lidoEm)}.`
   :`Top 100 do mês, lido em ${quandoLido(adversarios.lidoEm)}${semTxt}.`;
 }
 // Trocar a faixa do ranking (os controles e o link com a faixa).
 function usarFaixa(f){
  if(ranking==='erro')ranking=null;faixa={de:f.de,ate:f.ate,...rotuloFaixa(f.de,f.ate)};
  if(modoSim==='top')transicao(()=>{mostrarAba('aba-sim');$('veredito').replaceChildren();if(ultimoTop&&ultimoTop.chave===chaveTop())vereditoTop();atualizar();});else mudarModo('top');
 }
 // A faixa que veio no link (#f=11-40), assim que os times do ranking estiverem carregados. Diz se havia uma.
 function abrirFaixaDoLink(){
  if(!faixaUrl||!adversarios)return false;const f=faixaUrl;faixaUrl=null;
  if(/^faixa-(de|ate)$/.test(document.activeElement?.id||''))document.activeElement.blur();// o campo em edição não acompanharia
  if(modoSim==='top'&&f.de===faixa.de&&f.ate===faixa.ate)return false;
  usarFaixa(f);return true;
 }
 async function carregarAdversarios(){
  try{const r=await fetch('adversarios.json',{cache:'no-cache'});if(!r.ok)throw Error(r.status);adversarios=limparTimes(await r.json());}catch{adversarios=null;$('advinfo').textContent='Times do top 100 indisponíveis agora; dá para colar fichas.';return;}
  // O seu time vem pelo nick ou pelas fichas coladas (01/12/2026); a lista do top 100 é só para o adversário.
  document.dispatchEvent(new CustomEvent('pi-adversarios',{detail:adversarios.jogadores}));
  // Sempre 'Top 100': quem estava sem time montado na leitura não entra, e o texto diz quantos (02/12/2026: o 29º veio sem time).
  infoLeitura();
  if(!abrirFaixaDoLink())atualizar();
 }
 function start(){
  central=PokeIdleCentral.create(window);lerTimes();lerEndereco();
  // Escolha do adversário (03/12/2026, js/adversario.js): um jogador pelo nick ou uma faixa do ranking, e a precisão.
  // Tutorial (03/12/2026, js/tutorial.js): troca a aba e, nos passos do resultado, monta um exemplo quando não há
  // resultado para o tabuleiro de agora (o 2º contra o 1º do top 100, em Rápida). Devolve a função que desfaz o exemplo.
  window.PokeIdleTutorial={aba:id=>mostrarAba(id),
   // Passo "Ficha e Candidato": abre a ficha de quem tem Candidato ou, sem nenhum, a do primeiro do seu time no tabuleiro.
   ladoVazio:()=>!noCampo(0).length,temCand:()=>lados[0].pecas.some(p=>p.casa!=null&&p.cands.length),
   casaFicha:()=>{const ps=lados[0].pecas;let i=ps.findIndex(p=>p.casa!=null&&p.cands.length);if(i<0)i=ps.findIndex(p=>p.casa!=null);const p=ps[i];return p&&p.casa!=null?document.querySelector(`#tabuleiro .tile.casa[data-lado="0"][data-casa="${p.casa}"]`):null;},
   ficha:()=>{const ps=lados[0].pecas;let i=ps.findIndex(p=>p.casa!=null&&p.cands.length);if(i<0)i=ps.findIndex(p=>p.casa!=null);if(i<0)i=0;if(!ps[i])return false;abrirFicha(0,i);return true;},
   fecharFicha:()=>{if(fichaAberta()){ficha=null;mostrar('p-vazio');}},
   exemplo:async()=>{
   const valido=modoSim==='top'?!!ultimoTop&&ultimoTop.chave===chaveTop():!!ultimo&&ultimo.chave===chaveConfronto(),js=adversarios?.jogadores||[];
   if(valido||simulando||busca||js.length<2)return null;
   const antes={l:JSON.stringify(lados.map(l=>({pecas:l.pecas,jogador:l.jogador}))),modo:modoSim,ultimo,ultimoTop,lutas:LUTAS};
   if(modoSim!=='adv')mudarModo('adv');
   for(const [lado,j] of [[0,js[1]],[1,js[0]]]){lados[lado].pecas=j.time.slice(0,MAX_TIME).map(pk=>nova(doTop(pk,j.nick),null));lados[lado].jogador=j.nick;automatica(lado);}
   LUTAS=500;simular({semRolar:true});
   for(let k=0;k<150&&(simulando||!ultimo);k++)await new Promise(r=>setTimeout(r,100));
   return async()=>{
    for(let k=0;k<150&&simulando;k++)await new Promise(r=>setTimeout(r,100));
    const s=JSON.parse(antes.l);for(const k of [0,1]){lados[k].pecas=s[k].pecas;lados[k].jogador=s[k].jogador;}
    ultimo=antes.ultimo;ultimoTop=antes.ultimoTop;LUTAS=antes.lutas;
    if(antes.modo!==modoSim)mudarModo(antes.modo);else{atualizar();redesenharCard();}
   };}};
  window.PokeIdleAdversario={jogadores:()=>adversarios?.jogadores||[],
   jogador:i=>{carregarTime(1,i);mudarModo('adv');},umJogador:()=>mudarModo('adv'),
   // Quem saiu da faixa por ser o time de quem simula (os nicks).
   fora:()=>foraDaFaixa().map(j=>j.nick),
   // A faixa de agora: quantos adversários entram, se os times acima do 100º já chegaram e de quando é essa leitura.
   faixaInfo:()=>({n:naFaixa().length,estado:faixa.ate<=100||ranking?.jogadores?'ok':ranking==='erro'?'erro':'carregando',lido:faixa.ate>100&&ranking?.lidoEm||null}),
   faixa:usarFaixa,
   lutas:n=>{LUTAS=LUTAS_TOP=n;}};
  $('addA').addEventListener('click',e=>{if(lados[0].pecas.length>=MAX_SEU)aviso(`Já são ${MAX_SEU} Pokémon (5 no tabuleiro e 25 no banco). Tire um para adicionar outro.`);else abrirDialogo({tipo:'novo',lado:0,casa:null},e.currentTarget);});
  $('nickpuxar').addEventListener('click',puxarPorNick);$('nickbusca').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();puxarPorNick();}});
  $('autoA').addEventListener('click',()=>automatica(0));$('autoB').addEventListener('click',()=>automatica(1));
  $('simular').addEventListener('click',simular);$('melhorA').addEventListener('click',()=>busca?pararBusca():melhorPosicao());
  $('tabuleiro').addEventListener('keydown',teclasTabuleiro);
  $('dlg-fechar').addEventListener('click',()=>mostrar('p-vazio'));$('ficha-fechar').addEventListener('click',()=>{ficha=null;mostrar('p-vazio');});
  $('desfazer-botao').addEventListener('click',()=>{if(!desfazerEstado)return;fecharDialogo();const s=JSON.parse(desfazerEstado);lados[0].pecas=s[0].pecas;lados[0].jogador=s[0].jogador;lados[1].pecas=s[1].pecas;lados[1].jogador=s[1].jogador;desfazerEstado=null;$('desfazer').hidden=true;ficha=null;mostrar('p-vazio');atualizar();});
  for(const aba of ['aba-sim','aba-fraq','aba-pos'])$(aba).addEventListener('click',()=>{if($(aba).getAttribute('aria-pressed')!=='true')transicao(()=>mostrarAba(aba));});
  // Abrir e fechar as seções da coluna da direita também anima (o details nativo abriria de uma vez).
  document.querySelector('.arenasim').addEventListener('click',e=>{const sm=e.target.closest('summary');if(!sm||sm.parentElement.tagName!=='DETAILS')return;e.preventDefault();const d=sm.parentElement;transicao(()=>{d.open=!d.open;});});
  $('dlg-modo-lista').addEventListener('click',()=>modo('lista'));$('dlg-modo-banco').addEventListener('click',()=>modo('banco'));$('dlg-modo-ficha').addEventListener('click',()=>modo('ficha'));
  $('dlg-busca').addEventListener('input',listar);$('dlg-ok').addEventListener('click',confirmar);$('dlg-sel').addEventListener('dblclick',confirmar);
  for(const id of ['f-especie','f-nivel','f-qualidade','f-potencia','f-shiny','f-zmove','f-fisico'])$(id).addEventListener('change',lerCamposFicha);
  $('f-usar').addEventListener('click',()=>{const r=daFicha($('f-texto').value);if(r.erro){$('f-erro').textContent=r.erro;$('f-erro').hidden=false;return;}
   $('f-erro').hidden=true;ficha.rascunho=r.pk;ficha.base=r.pk.especie;$('f-colar').open=false;preencherFicha();});
  document.addEventListener('pointerdown',e=>{const pn=$('cmp-painel');if(pn.hidden||celular()||arrasto||emTour())return;if(pn.contains(e.target)||e.target.closest?.('#tabuleiro,.banco,.ladobar,#desfazer'))return;ficha=null;mostrar('p-vazio');});
  $('cmp-veu').addEventListener('click',()=>{ficha=null;mostrar('p-vazio');});
  addEventListener('resize',()=>{if(!$('cmp-painel').hidden)posicionar(false);});
  {const pn=$('cmp-painel');let y0=null,dy=0,id=null;
   pn.addEventListener('pointerdown',e=>{if(!pn.classList.contains('folha')||!e.target.closest('.alca,.fhead,.painelhead,.ftitulo')||e.target.closest('button,input,select,textarea'))return;y0=e.clientY;dy=0;id=e.pointerId;try{pn.setPointerCapture(id);}catch{}});
   pn.addEventListener('pointermove',e=>{if(y0==null||e.pointerId!==id)return;dy=Math.max(0,e.clientY-y0);pn.style.transform=`translateY(${dy}px)`;});
   const solta=e=>{if(y0==null||e.pointerId!==id)return;y0=null;try{pn.releasePointerCapture(id);}catch{}
    if(dy>80){ficha=null;mostrar('p-vazio',null,dy);return;}
    pn.style.transform='';if(dy>0&&pn.animate)pn.animate([{transform:`translateY(${dy}px)`},{transform:'none'}],{duration:200,easing:EASE});};
   pn.addEventListener('pointerup',solta);pn.addEventListener('pointercancel',solta);}
  // Esc: cancela o arrasto ou fecha o painel, devolvendo o foco para quem o abriu.
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(arrasto){cancelarArrasto();return;}if(!$('dlg').hidden||fichaAberta()){ficha=null;mostrar('p-vazio');}});
  addEventListener('hashchange',()=>{lerEndereco();if(!abrirFaixaDoLink())atualizar();});
  lerPosicoes();
  atualizar();carregarAdversarios();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
