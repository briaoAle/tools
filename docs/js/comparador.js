// Comparador (rumo de 01/12/2026; revisado pela revisão de UI/UX do mesmo dia): o seu time contra o time de um jogador do
// top 100, no tabuleiro do Ranqueado. Arraste os Pokémon para as casas (ou clique no Pokémon e depois na casa, ou use
// "Posição automática"). Clicar num Pokémon abre a ficha no painel da esquerda: a do seu lado é editável (tudo menos
// evoluir para trás) e pode ser trocada por uma ficha colada; a do adversário é só para ler, com "Trocar Pokémon". Uma casa
// do seu lado pode ter dois Candidatos. As lutas rodam num processo à parte (js/luta-worker.js, motor em js/motor.js), e o
// confronto inteiro fica no endereço da página.
(function(){
 'use strict';
 const SPRITES='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
 const ORDEM=['hp','atk','def','spAtk','spDef','speed'],ROTULOS=['HP','ATK','DEF','SP.ATK','SP.DEF','SPD'];
 // No tabuleiro cabem 5 de cada lado; o seu lado pode ter reservas no banco, até 10 Pokémon no total (02/12/2026).
 const LUTAS=1000,LUTAS_TOP=500,MAX_TIME=5,MAX_SEU=10;
 // Modo da simulação: 'adv' (o adversário do tabuleiro) ou 'top' (cada um dos times do top 100).
 let modoSim='adv',ultimoTop=null,topVersao=0,topMais=false;
 const noCampo=lado=>lados[lado].pecas.filter(p=>p.casa!=null),maxLado=lado=>lado?MAX_TIME:MAX_SEU;
 const $=id=>document.getElementById(id);
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const inteiro=new Intl.NumberFormat('pt-BR'),pct=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}),compacto=new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1}),decimal=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1});
 const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
 const T=window.PokeIdleTabuleiro,F=window.PokeIdleFraquezas;
 const TIPO_PT={NORMAL:'NORMAL',FIRE:'FOGO',WATER:'ÁGUA',ELECTRIC:'ELÉTRICO',GRASS:'PLANTA',ICE:'GELO',FIGHTING:'LUTADOR',POISON:'VENENO',GROUND:'TERRA',FLYING:'VOADOR',PSYCHIC:'PSÍQUICO',BUG:'INSETO',ROCK:'PEDRA',GHOST:'FANTASMA',DRAGON:'DRAGÃO',DARK:'SOMBRIO',STEEL:'AÇO',FAIRY:'FADA'};
 const tipoPt=t=>TIPO_PT[t]||t,golpePt=n=>String(n).replace(/^Z-Move ([A-Z]+)$/,(m,t)=>'Z-Move '+tipoPt(t));
 let central=null,adversarios=null,worker=null,simId=0;
 // Estado. lados[0] = o seu (embaixo), lados[1] = o adversário (em cima). Cada peça: {pk, cand, casa}.
 // Um pk: {especie, nivel, potencia, qualidade, shiny, ivs[6], refino[6], zmove, fisico, dono}.
 const lados=[{pecas:[],jogador:null},{pecas:[],jogador:null}];
 let dlgAlvo=null,dlgModo='lista',ultimo=null,origem=null,focoCasa='0:2';

 // ---- foco: a tela é redesenhada a cada mudança; o foco volta para o mesmo controle pela chave dele.
 const chaveDe=e=>!e||e===document.body?null:e.dataset?.casa!=null?`c${e.dataset.lado}:${e.dataset.casa}`:e.id||e.getAttribute('aria-label')||e.textContent;
 const guardarFoco=()=>chaveDe(document.activeElement);
 function voltarFoco(k){if(!k||document.activeElement&&document.activeElement!==document.body&&document.contains(document.activeElement))return;
  const alvo=[...document.querySelectorAll('button,input,select,textarea,summary,[tabindex]')].find(e=>chaveDe(e)===k);alvo?.focus({preventScroll:true});}

 // ---- Pokémon
 const especie=pk=>central.species.get(pk.especie);
 const nomeDe=pk=>especie(pk)?.n||'?';
 const copia=pk=>({...pk,ivs:[...pk.ivs],refino:[...pk.refino]});
 function doTop(pk,dono){return {especie:pk.especie,nivel:pk.nivel,potencia:pk.potencia,qualidade:pk.qualidade,shiny:pk.shiny,ivs:[...pk.ivs],refino:[...pk.refino],zmove:pk.zmove||null,fisico:pk.fisico===true,dono};}
 function daFicha(texto){
  const s=PokeIdleFicha.parse(texto);
  if(!s.nome)return {erro:'Não achei a espécie no texto. Copie de novo pelo botão Copiar p/ ChatGPT.'};
  const e=[...central.species.values()].find(x=>norm(x.n)===norm(s.nome));
  if(!e)return {erro:`Espécie desconhecida: ${s.nome}.`};
  if(!ORDEM.every(k=>Number.isInteger(s.ivs[k]))||!s.level||!s.potencia||!s.quality)return {erro:'Faltam números na ficha (nível, potência, qualidade ou algum IV). Copie o texto inteiro.'};
  const z=String(texto).match(/Z-Move:\s*Z-Move\s+([A-Z]+)/i);
  const pk={especie:e.id,nivel:s.level,potencia:s.potencia,qualidade:s.quality,shiny:s.shiny,ivs:ORDEM.map(k=>s.ivs[k]),refino:ORDEM.map(k=>s.refinoActual?.[k]||0),
   zmove:z?z[1].toUpperCase():null,fisico:/Categoria:\s*F[ií]sico/i.test(texto),dono:null};
  if(!pkValido(pk))return {erro:'Algum número da ficha está fora do que o jogo permite (nível de 1 a 9.999, potência P1 a P5, qualidade de 0,8 a 1,8, IV de 1 a 32). Copie a ficha de novo.'};
  return {pk};
 }
 // Stats pela regra da ficha; na luta, no nível do PvP (150 × (nível ÷ 150)^0,45, conferido nas fitas).
 const nivelPvp=n=>n<=150?n:Math.round(150*Math.pow(n/150,.45));
 function statsDe(pk,nivel=pk.nivel){const r=PokeIdlePvePower.calcular({level:nivel,potencia:pk.potencia,quality:pk.qualidade,shiny:pk.shiny,ivs:Object.fromEntries(ORDEM.map((k,i)=>[k,pk.ivs[i]])),refino:Object.fromEntries(ORDEM.map((k,i)=>[k,pk.refino[i]]))},especie(pk));return r?r.stats:null;}
 const alcanceDe=pk=>T.alcance(especie(pk).b);
 // Pokémon que o motor consegue lutar: espécie do catálogo e números inteiros no tamanho real (revisão de 02/12/2026).
 const inteiroEntre=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
 function pkValido(pk){
  return !!pk&&central.species.has(pk.especie)&&inteiroEntre(pk.nivel,1,9999)&&inteiroEntre(pk.potencia,1,5)&&pk.qualidade>=.8&&pk.qualidade<=1.8
   &&Array.isArray(pk.ivs)&&pk.ivs.length===6&&pk.ivs.every(v=>inteiroEntre(v,1,32))&&Array.isArray(pk.refino)&&pk.refino.length===6&&pk.refino.every(v=>inteiroEntre(v,0,9999))&&!!statsDe(pk);
 }
 // A espécie e as que vêm depois dela (evoluções e Megas); evoluir para trás não vale.
 function evolucoes(id){
  const lista=[],visto=new Set(),ir=x=>{if(visto.has(x)||!central.species.has(x))return;visto.add(x);lista.push(x);for(const f of central.species.get(x).evo||[])ir(f);for(const m of central.megas.get(x)||[])ir(m);};
  ir(id);return lista;
 }
 const codPk=pk=>[pk.especie,pk.nivel,pk.potencia,pk.qualidade,pk.shiny?1:0,pk.ivs.join('_'),pk.refino.join('_'),pk.zmove||'',pk.fisico?1:0,pk.dono||''].join('-');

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
 const resumo=pk=>`${nomeDe(pk)} · Nv ${inteiro.format(pk.nivel)}${pk.shiny?' · shiny':''}${pk.zmove?` · Z-Move ${tipoPt(pk.zmove)}`:''}${pk.dono?` · do ${pk.dono}`:''}`;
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
  if(!quem)return `${onde}, vazia`;const p=lados[quem.lado].pecas[quem.i];return `${onde}: ${resumo(p.pk)}${p.cand?` ou ${nomeDe(p.cand)}`:''}`;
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
   if(quem){const p=lados[quem.lado].pecas[quem.i];b.append(sprite(p.pk,'sprite peca'));if(p.cand){b.append(sprite(p.cand,'sprite peca cand'),el('span','ab a','A'),el('span','ab b','B'));b.classList.add('temcand');}
    if(fichaAberta()&&ficha.lado===quem.lado&&ficha.i===quem.i)b.classList.add('selecionada');b.classList.add('tempeca');arrastavel(b,quem.lado,quem.i);}
   b.addEventListener('click',()=>{if(Date.now()<ignorarCliqueAte)return;focoCasa=`${lado}:${casa}`;clicarCasa(lado,casa,quem,b);});
   b.addEventListener('focus',()=>{focoCasa=`${lado}:${casa}`;});
   tab.append(b);
  }
  for(const lado of [0,1]){
   const cantos=vagas[lado].sort((a,b)=>a.dataset.ordem-b.dataset.ordem);let n0=0;
   lados[lado].pecas.forEach((p,i)=>{if(p.casa!=null)return;const banco=cantos[n0++];if(!banco)return;// Só o sprite, para o banco caber numa linha mesmo com reservas (02/12/2026); o nome fica no title e no rótulo.
    const b=el('button','pecabanco');b.type='button';b.title=nomeDe(p.pk)+(p.cand?` ou ${nomeDe(p.cand)}`:'');b.append(sprite(p.pk));
    if(fichaAberta()&&ficha.lado===lado&&ficha.i===i)b.classList.add('selecionada');
    b.setAttribute('aria-label',`${resumo(p.pk)}, no banco. Abrir a ficha; depois, clique numa casa para posicionar`);
    b.addEventListener('click',()=>{if(Date.now()>=ignorarCliqueAte)abrirFicha(lado,i,'pk',b);});arrastavel(b,lado,i);banco.append(b);});
   {const n=noCampo(lado).length,res=lados[lado].pecas.length-n;$(lado?'contaB':'contaA').textContent=`${n}/${MAX_TIME}${!lado&&res?` · +${res}`:''}`;$(lado?'contaB':'contaA').title=!lado&&res?`${res} no banco, de reserva`:'';}
  }
  if(!$('cmp-painel').hidden)posicionar(false);
  voltarFoco(k);
 }
 // Clique numa casa: com a ficha de um Pokémon do mesmo lado aberta, ele vai para a casa (trocando com quem estiver
 // lá); sem ficha, a casa ocupada abre a ficha, e a vazia do seu lado abre "Adicionar Pokémon".
 function clicarCasa(lado,casa,quem,origemEl){
  if(fichaAberta()&&ficha.lado===lado&&!(quem&&quem.i===ficha.i)){
   const ps=lados[lado].pecas,p=ps[ficha.i],outra=quem?ps[quem.i]:null;
   if(!outra&&p.casa==null&&noCampo(lado).length>=MAX_TIME){aviso('O tabuleiro já tem 5: clique num deles para trocar, ou devolva um ao banco.');return;}
   if(outra)outra.casa=p.casa;p.casa=casa;aviso('');atualizar();return;
  }
  if(quem){abrirFicha(quem.lado,quem.i,'pk',origemEl);return;}
  if(lado!==0)return;
  if(lados[0].pecas.length>=MAX_SEU)aviso(`Já são ${MAX_SEU} Pokémon. Tire um para adicionar outro.`);else abrirDialogo({tipo:'novo',lado:0,casa:noCampo(0).length<MAX_TIME?casa:null},origemEl);
 }
 // Setas: andam pelas casas do tabuleiro (uma só casa entra no Tab).
 function teclasTabuleiro(e){
  const at=e.target.closest?.('.tile.casa');if(!at)return;
  const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];if(!d)return;e.preventDefault();
  let x=Number(at.dataset.cx),y=Number(at.dataset.cy);
  for(let n=0;n<10;n++){x+=d[0];y+=d[1];const prox=$('tabuleiro').querySelector(`.tile.casa[data-cx="${x}"][data-cy="${y}"]`);if(prox){at.tabIndex=-1;prox.tabIndex=0;prox.focus();return;}}
 }
 function automatica(lado){
  const ps=lados[lado].pecas,vagas=MAX_TIME-noCampo(lado).length,entram=ps.filter(p=>p.casa!=null).concat(ps.filter(p=>p.casa==null).slice(0,Math.max(0,vagas)));
  const casas=T.posicionar(entram.map(()=>null),entram.map(p=>especie(p.pk).b));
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
  if(alvo.dataset.lixeira!=null){guardarDesfazer(`${nomeDe(p.pk)} tirado do time.`);ps.splice(a.i,1);if(a.lado===1)lados[1].jogador=null;if(fichaAberta()&&ficha.lado===a.lado){ficha=null;mostrar('p-vazio');}fecharDialogo();atualizar();return;}
  if(alvo.dataset.casa==null)p.casa=null;
  else{const casa=Number(alvo.dataset.casa),outra=ps.find(x=>x!==p&&x.casa===casa);
   if(!outra&&p.casa==null&&noCampo(a.lado).length>=MAX_TIME){aviso('O tabuleiro já tem 5: solte em cima de um para trocar, ou devolva um ao banco.');return;}
   if(outra)outra.casa=p.casa;p.casa=casa;focoCasa=`${a.lado}:${casa}`;}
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
 function ancora(){
  if(fichaAberta()){const p=lados[ficha.lado].pecas[ficha.i];
   if(p&&p.casa!=null){const t=$('tabuleiro').querySelector(`.tile.casa[data-lado="${ficha.lado}"][data-casa="${p.casa}"]`);if(t)return t;}
   const b=document.querySelector(`.bancocasa[data-banco="${ficha.lado}"] .pecabanco.selecionada`);if(b)return b;}
  if(origem){const e=[...document.querySelectorAll('button')].find(b=>chaveDe(b)===origem);if(e)return e;}
  return $('tabuleiro');
 }
 function posicionar(entrar){
  const pn=$('cmp-painel'),veu=$('cmp-veu'),folha=celular();
  for(const q of FORA)for(const e of document.querySelectorAll(q))e.inert=folha;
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
  const fim=()=>{pn.hidden=true;veu.hidden=true;pn.style.transform='';for(const q of FORA)for(const e of document.querySelectorAll(q))e.inert=false;};
  if(!pn.animate){fim();return;}
  for(const an of pn.getAnimations())an.cancel();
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
  pn.hidden=false;posicionar(!estava);
  $(id==='dlg'?'dlg-titulo':'ficha-titulo').focus({preventScroll:true});
 }
 const fichaAberta=()=>ficha&&!$('ficha').hidden;

 // ---- a ficha: a do seu lado se edita (rascunho, aplicado em "Aplicar"); a do adversário é só para ler.
 // base: a espécie de quando a ficha abriu (ou da ficha colada), de onde partem as evoluções permitidas.
 let ficha=null; // {lado, i, qual: 'pk'|'cand', rascunho, base}
 function abrirFicha(lado,i,qual='pk',origemEl=null){
  const p=lados[lado].pecas[i];if(!p)return;const pk=p[qual]||p.pk;
  ficha={lado,i,qual,rascunho:copia(pk),base:pk.especie};$('f-erro').hidden=true;$('f-texto').value='';$('f-colar').open=false;
  $('ficha-qual').hidden=!p.cand;$('ficha-titular').setAttribute('aria-pressed',String(qual==='pk'));$('ficha-cand').setAttribute('aria-pressed',String(qual==='cand'));
  $('ficha-titulo').textContent=lado?(lados[1].jogador?`Time do ${lados[1].jogador}`:'Adversário'):'Seu time';
  $('f-colar').hidden=lado!==0;
  preencherFicha();mostrar('ficha',origemEl);desenhar();
 }
 let notas=null;
 const notaDe=pk=>{if(!window.PokeIdleNota)return null;notas??=PokeIdleNota.create(central.species);const o=a=>Object.fromEntries(ORDEM.map((k,i)=>[k,a[i]]));return notas.nota(pk.especie,{ivs:o(pk.ivs),refino:o(pk.refino),quality:pk.qualidade,potencia:pk.potencia,shiny:pk.shiny});};
 const mudou=()=>{const p=lados[ficha.lado].pecas[ficha.i];return p&&codPk({...ficha.rascunho,dono:null})!==codPk({...(p[ficha.qual]||p.pk),dono:null});};
 function preencherFicha(){
  const k=guardarFoco(),r=ficha.rascunho,e=especie(r),so=ficha.lado!==0,p=lados[ficha.lado].pecas[ficha.i];
  // Topo: nome (com a letra da vaga quando há dois), nível, tipos e de quem é.
  const topo=$('ficha-topo');topo.replaceChildren();const nome=el('div','fnome');
  if(p?.cand){const qual=ficha.qual==='cand'?'B':'A';nome.append(el('span',`ab ${qual.toLowerCase()}`,qual));}
  nome.append(el('b',null,`${r.shiny?'✨ ':''}${e.n}`));
  const linha=el('div','flinha');linha.append(el('span','fnv',`Nv ${inteiro.format(r.nivel)}`),tipos(e.t));
  topo.append(nome,linha,el('span','muted small',r.dono?`do ${r.dono}`:'ficha montada aqui'));
  if(p?.cand){$('ficha-titular').setAttribute('aria-label',`A: ${nomeDe(p.pk)}`);$('ficha-titular').title=nomeDe(p.pk);$('ficha-cand').setAttribute('aria-label',`B: ${nomeDe(p.cand)}`);$('ficha-cand').title=nomeDe(p.cand);}
  // Caixas: as do seu lado se editam; as do adversário ficam só para ler.
  for(const c of $('f-campos').querySelectorAll('input,select'))c.disabled=so;
  const esp=$('f-especie');esp.replaceChildren();for(const id of (so?[r.especie]:evolucoes(ficha.base))){const o=el('option',null,central.species.get(id).n);o.value=String(id);esp.append(o);}esp.value=String(r.especie);
  $('f-nivel').value=String(r.nivel);$('f-qualidade').value=String(r.qualidade);$('f-potencia').value=String(r.potencia);$('f-shiny').checked=r.shiny;$('f-fisico').value=r.fisico?'1':'0';
  const z=$('f-zmove');z.replaceChildren();const nenhum=el('option',null,'Nenhum');nenhum.value='';z.append(nenhum);for(const t of e.t){const o=el('option',null,tipoPt(t));o.value=t;z.append(o);}
  if(r.zmove&&!e.t.includes(r.zmove)){const o=el('option',null,`${tipoPt(r.zmove)} (não sai nesta espécie)`);o.value=r.zmove;z.append(o);}z.value=r.zmove||'';
  $('f-fisico').disabled=so||!z.value;
  const soma=r.ivs.reduce((a,b)=>a+b,0),nv=nivelPvp(r.nivel),sl=statsDe(r,nv),al=T.alcance(e.b);
  $('f-ivsoma').textContent=`${soma}/192`;$('f-nvpvp').textContent=inteiro.format(nv);$('f-hp').textContent=sl?inteiro.format(Math.round(sl.hp*12*1.5)):'—';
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
   const ap=botao('Aplicar',()=>{const novo=copia(ficha.rascunho);novo.dono=null;p[ficha.qual]=novo;atualizar();abrirFicha(ficha.lado,ficha.i,ficha.qual);},'principal');
   ap.disabled=!mudou();if(mudou())box.append(el('span','pendente','Alterações não aplicadas'));
   if(ficha.qual==='pk'&&!p.cand&&!lados[0].pecas.some(x=>x.cand))botao('Adicionar Candidato',()=>abrirDialogo({tipo:'cand',lado:0,i:ficha.i}));
   if(ficha.qual==='cand')botao('Tirar o Candidato',()=>{guardarDesfazer(`Candidato ${nomeDe(p.cand)} tirado.`);p.cand=null;atualizar();abrirFicha(ficha.lado,ficha.i,'pk');});
  }else botao('Trocar Pokémon',()=>abrirDialogo({tipo:'trocar',lado:1,i:ficha.i}));
  if(p.casa!=null)botao('Voltar ao banco',()=>{p.casa=null;atualizar();abrirFicha(ficha.lado,ficha.i,ficha.qual);});
  botao('Tirar do time',()=>{guardarDesfazer(`${nomeDe(p.pk)} tirado do time.`);if(ficha.lado===1)lados[1].jogador=null;lados[ficha.lado].pecas.splice(ficha.i,1);ficha=null;mostrar('p-vazio');atualizar();},'perigo');
 }
 function lerCamposFicha(){
  const r=ficha.rascunho;if(ficha.lado!==0)return;
  const n=Math.round(Number($('f-nivel').value)),q=Number($('f-qualidade').value);
  r.especie=Number($('f-especie').value);r.nivel=n>=1&&n<=9999?n:r.nivel;r.qualidade=q>=.8&&q<=1.8?Math.round(q*1000)/1000:r.qualidade;
  r.potencia=Number($('f-potencia').value);r.shiny=$('f-shiny').checked;r.zmove=$('f-zmove').value||null;r.fisico=$('f-fisico').value==='1';
  preencherFicha();
 }

 // ---- adicionar ou trocar (do top 100 ou ficha colada)
 function abrirDialogo(alvo,origemEl=null){
  dlgAlvo=alvo;$('dlg-erro').hidden=true;$('dlg-texto').value='';$('dlg-busca').value='';
  $('dlg-titulo').textContent=alvo.tipo==='cand'?'Adicionar Candidato':alvo.tipo==='trocar'?'Trocar Pokémon':'Adicionar Pokémon';
  $('dlg-ok').textContent=alvo.tipo==='trocar'?'Trocar':'Adicionar';
  // A lista do top 100 só para trocar um Pokémon do adversário; o seu lado vem pelas fichas coladas (02/12/2026).
  const comLista=alvo.lado===1&&!!adversarios;$('dlg-modo-lista').parentElement.hidden=!comLista;
  $('dlg-ficha-dica').hidden=alvo.tipo!=='novo';
  modo(comLista?'lista':'ficha');listar();mostrar('dlg',origemEl);
 }
 function modo(m){dlgModo=m;$('dlg-lista').hidden=m!=='lista';$('dlg-ficha').hidden=m!=='ficha';$('dlg-modo-lista').setAttribute('aria-pressed',String(m==='lista'));$('dlg-modo-ficha').setAttribute('aria-pressed',String(m==='ficha'));}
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
  if(dlgModo==='lista'){const v=$('dlg-sel').value;if(!v){mostrarErro('Escolha um Pokémon da lista.');return;}const [a,i]=v.split(':').map(Number),j=adversarios.jogadores[a];pk=doTop(j.time[i],j.nick);}
  else{
   const fichas=separarFichas($('dlg-texto').value);
   if(fichas.length>1){if(dlgAlvo.tipo!=='novo'){mostrarErro('Aqui vai uma ficha só.');return;}return confirmarVarias(fichas);}
   const r=daFicha($('dlg-texto').value);if(r.erro){mostrarErro(r.erro);return;}pk=r.pk;}
  const alvo=dlgAlvo;if(!alvo)return;const ps=lados[alvo.lado].pecas;
  if(alvo.tipo!=='novo'&&!ps[alvo.i]){mostrarErro('Esse Pokémon não está mais no time. Feche e abra de novo.');return;}
  // 4: a casa clicada só vale se ainda estiver livre (o tabuleiro pode ter mudado com o diálogo aberto).
  if(alvo.tipo==='novo'){if(ps.length>=maxLado(alvo.lado)){mostrarErro(`Já são ${maxLado(alvo.lado)} Pokémon.`);return;}const livre=alvo.casa!=null&&!ps.some(x=>x.casa===alvo.casa)&&noCampo(alvo.lado).length<MAX_TIME;ps.push({pk,cand:null,casa:livre?alvo.casa:null});lados[alvo.lado].jogador=null;}
  else if(alvo.tipo==='trocar'){guardarDesfazer(`${nomeDe(ps[alvo.i].pk)} trocado por ${nomeDe(pk)}.`);ps[alvo.i].pk=pk;if(alvo.lado===1)lados[1].jogador=null;}
  else if(alvo.tipo==='cand')ps[alvo.i].cand=pk;
  dlgAlvo=null;mostrar('p-vazio');atualizar();
 }
 // Várias fichas coladas seguidas (o texto do Copiar p/ ChatGPT de cada uma): separa pela linha "Espécie:" de cada uma.
 function separarFichas(texto){
  const linhas=String(texto||'').split(/\r?\n/),inicios=[];
  linhas.forEach((l,i)=>{if(/^\s*[-*]?\s*(?:esp[ée]cie|species)\s*:/i.test(l))inicios.push(i);});
  if(inicios.length<2)return [String(texto||'')];
  return inicios.map((ini,k)=>linhas.slice(k?ini:0,inicios[k+1]??linhas.length).join('\n'));
 }
 function confirmarVarias(fichas){
  const ps=lados[0].pecas,vagas=MAX_SEU-ps.length,erros=[],novos=[];
  fichas.forEach((t,k)=>{const r=daFicha(t);if(r.erro)erros.push(`ficha ${k+1}: ${r.erro}`);else novos.push(r.pk);});
  if(!novos.length){mostrarErro(erros.join(' '));return;}
  if(vagas<=0){mostrarErro(`Já são ${MAX_SEU} Pokémon.`);return;}
  if(ps.length)guardarDesfazer(`${Math.min(novos.length,vagas)} Pokémon adicionados das fichas.`);
  for(const pk of novos.slice(0,vagas))ps.push({pk,cand:null,casa:null});
  lados[0].jogador=null;
  const sobra=novos.length-vagas,partes=[`${Math.min(novos.length,vagas)} adicionados`];if(sobra>0)partes.push(`${sobra} não couberam (máximo ${MAX_SEU})`);if(erros.length)partes.push(`${erros.length} com erro: ${erros.join(' ')}`);
  mostrar('p-vazio');automatica(0);aviso(partes.join(' · ')+'.');
 }
 function mostrarErro(t){const e=$('dlg-erro');e.textContent=t;e.hidden=false;}

 // ---- times do top 100
 function carregarTime(lado,indice){usarTime(lado,adversarios?.jogadores?.[indice]);}
 function fecharDialogo(){if(dlgAlvo&&!$('dlg').hidden){dlgAlvo=null;mostrar('p-vazio');}}
 function usarTime(lado,j){
  if(!j)return;fecharDialogo();
  if(lados[lado].pecas.length)guardarDesfazer(`${lado?'Time adversário':'Seu time'} trocado pelo time do ${j.nick}.`);
  lados[lado].pecas=j.time.slice(0,MAX_TIME).map(pk=>({pk:doTop(pk,j.nick),cand:null,casa:null}));
  lados[lado].jogador=j.nick;if(fichaAberta()&&ficha.lado===lado){ficha=null;mostrar('p-vazio');}
  // Já entra posicionado (posição automática), para dar para simular em seguida (02/12/2026).
  automatica(lado);
 }

 // ---- endereço: o confronto inteiro depois do "#"
 function decPk(s){
  const c=String(s||'').split('-');if(c.length<9)return null;
  const n=x=>Number(x),ivs=c[5].split('_').map(Number),ref=c[6].split('_').map(Number);
  const pk={especie:n(c[0]),nivel:n(c[1]),potencia:n(c[2]),qualidade:n(c[3]),shiny:c[4]==='1',ivs,refino:ref,zmove:/^[A-Z]{3,10}$/.test(c[7])?c[7]:null,fisico:c[8]==='1',dono:c.slice(9).join('-').slice(0,40)||null};
  const ok=central.species.has(pk.especie)&&Number.isInteger(pk.nivel)&&pk.nivel>=1&&pk.nivel<=9999&&pk.potencia>=1&&pk.potencia<=5&&pk.qualidade>=.8&&pk.qualidade<=1.8&&ivs.length===6&&ivs.every(v=>Number.isInteger(v)&&v>=1&&v<=32)&&ref.length===6&&ref.every(v=>Number.isInteger(v)&&v>=0&&v<=9999);
  return ok&&pkValido(pk)?pk:null;
 }
 const codLado=l=>l.pecas.map(p=>[p.casa??'',codPk(p.pk),p.cand?codPk(p.cand):''].join('~')).join('!');
 function decLado(s,lado=0){return String(s||'').split('!').filter(Boolean).slice(0,maxLado(lado)).map(t=>{const [c,a,b]=t.split('~'),pk=decPk(a);if(!pk)return null;const casa=c===''?null:Number(c);return {pk,cand:b?decPk(b):null,casa:Number.isInteger(casa)&&casa>=0&&casa<30?casa:null};}).filter(Boolean);}
 function gravarEndereco(){
  const p=new URLSearchParams();if(lados[0].pecas.length)p.set('a',codLado(lados[0]));if(lados[1].pecas.length)p.set('b',codLado(lados[1]));if(lados[1].jogador)p.set('j',lados[1].jogador);
  try{history.replaceState(null,'',location.pathname+location.search+(p.toString()?'#'+p.toString():''));}catch{}
 }
 function lerEndereco(){
  const p=new URLSearchParams(location.hash.slice(1));
  lados[0].pecas=decLado(p.get('a'),0);lados[1].pecas=decLado(p.get('b'),1);for(const l of lados){let n=0;for(const x of l.pecas)if(x.casa!=null&&++n>MAX_TIME)x.casa=null;}lados[1].jogador=(p.get('j')||'').slice(0,40)||null;
  // Só uma casa com Candidato, nenhum Candidato no adversário e nenhuma casa repetida no mesmo lado.
  let comCand=false;for(const x of lados[0].pecas){if(x.cand&&comCand)x.cand=null;if(x.cand)comCand=true;}
  for(const x of lados[1].pecas)x.cand=null;
  for(const l of lados){const usadas=new Set();for(const x of l.pecas){if(x.casa!=null&&usadas.has(x.casa))x.casa=null;if(x.casa!=null)usadas.add(x.casa);}}
 }

 // ---- simular
 // O worker e o motor com a versão do conteúdo (as marcações v-worker e v-motor da página, carimbadas pelo versionar),
 // para o navegador não usar um motor antigo guardado depois de uma publicação (02/12/2026).
 const urlDoWorker=()=>{const w=$('v-worker')?.getAttribute('src')||'../js/luta-worker.js',m=($('v-motor')?.getAttribute('src')||'').split('?v=')[1];return m?`${w}${w.includes('?')?'&':'?'}motor=${encodeURIComponent(m)}`:w;};
 const prontoAdv=()=>noCampo(0).length>0&&lados[1].pecas.length>0&&lados[1].pecas.every(p=>p.casa!=null);
 const pronto=()=>modoSim==='top'?noCampo(0).length>0&&!!adversarios?.jogadores?.length:prontoAdv();
 // Passiva de cada espécie (catalogo/passivas.js, do código público do jogo): o motor v6 joga com elas (02/12/2026).
 const PASSIVA=new Map(Object.entries(window.PI_PASSIVAS||{}).flatMap(([p,ids])=>ids.map(id=>[id,p])));
 function praLuta(pk,casa){
  const e=especie(pk),nv=nivelPvp(pk.nivel);
  return {nome:e.n,especie:e.id,casa,alcance:T.alcance(e.b),nivel:nv,nivelReal:pk.nivel,stats:statsDe(pk,nv),ivSpeed:pk.ivs[5],baseSpeed:e.b[5],tipos:e.t,golpes:e.m||[],zmove:pk.zmove,fisico:pk.fisico,passiva:PASSIVA.get(e.id)||null,bst:e.b.reduce((s,v)=>s+v,0)};
 }
 function fimDaSimulacao(){simulando=false;$('simular').textContent=modoSim==='top'?'Simular contra o top 100':'Simular';$('simular').disabled=!pronto()||!!busca;botaoBusca();}
 let simulando=false;
 // A régua vazia do lugar do resultado (antes de simular e durante a simulação, quando vira a barra de progresso).
 function reguaVazia(numero,texto,progresso=null){
  const box=$('veredito');box.replaceChildren();
  const g=el('div','gauge empty'),track=el('div','track'),main=el('div','price main');
  g.style.setProperty('--at',progresso==null?'50%':`${Math.max(2,Math.round(progresso*100))}%`);if(progresso!=null){g.classList.add('carregando');track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(Math.round(progresso*100)));track.setAttribute('aria-label','Simulação');}
  main.append(el('span',null,'Vitórias'),el('b',null,numero));track.append(el('i','mark'));g.append(main,track);
  const linha=el('p','muted small reguanota');linha.append(texto);box.append(g,linha);return linha;
 }
 function estadoVazio(){if(simulando||busca)return;estadoVazio0();const box=$('veredito');if(box.querySelector('.gauge.empty')&&!box.querySelector('.buscanota')){const l=linhaBusca();if(l)box.append(l);}}
 function estadoVazio0(){if(modoSim==='top'){if(ultimoTop)return;reguaVazia('—',pronto()?`Tudo pronto: clique em Simular para jogar contra os ${adversarios.jogadores.length} times do top 100 (${inteiro.format(LUTAS_TOP)} lutas cada, uns ${Math.max(5,Math.ceil(adversarios.jogadores.length*LUTAS_TOP/3000))} s).`:'Ponha o seu time no tabuleiro e clique em Simular.');return;}if(ultimo)return;reguaVazia('—',pronto()?`Tudo pronto: clique em Simular${noCampo(0).length<lados[0].pecas.length?' (quem está no banco não luta)':''}.`:lados[0].pecas.length&&lados[1].pecas.length?'Ponha o seu time no tabuleiro e posicione o adversário (ou use Posicionar), e clique em Simular.':'Escolha os dois times e clique em Simular.');}
 function progresso(feitas,total){
  const g=document.querySelector('#veredito .gauge.carregando'),texto=`Simulando ${inteiro.format(total)} lutas · ${pct.format((total?feitas/total:0)*100)}% `;
  if(g&&g.nextElementSibling?.firstChild){g.style.setProperty('--at',`${Math.max(2,Math.round((total?feitas/total:0)*100))}%`);g.querySelector('.track').setAttribute('aria-valuenow',String(Math.round((total?feitas/total:0)*100)));g.nextElementSibling.firstChild.textContent=texto;return;}
  const p=total?feitas/total:0,linha=reguaVazia('…',`Simulando ${inteiro.format(total)} lutas · ${pct.format(p*100)}% `,p),c=el('button','link','Cancelar');
  c.type='button';c.addEventListener('click',()=>worker?.postMessage({t:'cancelar',id:simId}));linha.append(c);
 }
 // O confronto como texto: o seu lado só com quem está no tabuleiro, e o adversário inteiro.
 const chaveConfronto=()=>codLado({pecas:noCampo(0)})+'|'+codLado(lados[1]);
 const chaveMeu=()=>codLado({pecas:noCampo(0)});
 function simular(o){
  if(!pronto()||busca)return;const rolar=!o?.semRolar;
  if(modoSim==='top')return simularTop(rolar);
  const campo=noCampo(0),timeB=lados[1].pecas.map(p=>praLuta(p.pk,p.casa)),cand=campo.findIndex(p=>p.cand);
  const versoes=cand<0?[{rotulo:'Seu time',troca:null}]:[{rotulo:nomeDe(campo[cand].pk),troca:'pk'},{rotulo:nomeDe(campo[cand].cand),troca:'cand'}];
  const times=versoes.map(v=>campo.map((p,i)=>i===cand&&v.troca==='cand'?p.cand:p.pk));
  // As versões do Candidato com o mesmo sorteio luta a luta (semente igual) e o placar de cada luta, para a diferença.
  const confrontos=versoes.map((v,k)=>({rotulo:v.rotulo,a:times[k].map((pk,i)=>praLuta(pk,campo[i].casa)),b:timeB,semente:0,placar:versoes.length>1}));
  if(!worker){worker=new Worker(urlDoWorker());worker.onerror=()=>{fimDaSimulacao();estadoVazio();avisoSim('A simulação falhou. Tente de novo.');worker?.terminate();worker=null;};}
  const id=++simId;worker.onmessage=e=>receber(e.data,id,{versoes,cand,times,adversario:lados[1].pecas.map(p=>p.pk),chave:chaveConfronto()});
  simulando=true;ultimo=null;$('simular').disabled=true;$('simular').textContent='Simulando…';avisoSim('');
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
  if(m.t==='fim'&&ctx.modo==='top'){avisoSim('');ultimoTop={...ctx,resultados:m.resultados};topVersao=0;topMais=false;if(noModo)transicao(()=>{mostrarAba('aba-sim');vereditoTop();});atualizar();return;}
  if(m.t==='fim'){avisoSim('');ultimo={...ctx,resultados:m.resultados,versao:0,aba:0,ordem:'dano'};if(noModo)transicao(()=>{mostrarAba('aba-sim');veredito();});atualizar();}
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
 // Diferença entre as versões do Candidato (B − A), par a par (mesma luta ou mesmo adversário), com a margem de 95%.
 function linhaDiferenca(difs,rotA,rotB){
  const n=difs.length;if(n<2)return null;const m=difs.reduce((s,x)=>s+x,0)/n,sd=Math.sqrt(difs.reduce((s,x)=>s+(x-m)**2,0)/(n-1)),mg=1.96*sd/Math.sqrt(n)*100,d=m*100;
  const quem=Math.abs(d)<=mg?'empate técnico: a troca não muda o resultado de forma clara':`${d>0?rotB:rotA} vence mais`;
  const p=el('p','diferenca');p.append(el('b',null,`Com ${rotB} − com ${rotA}: ${d>=0?'+':'−'}${pct.format(Math.abs(d))} pontos ± ${mg<1?'<1':pct.format(mg)}`),` · ${quem}.`);return p;
 }
 function veredito(){
  const k=guardarFoco(),{resultados,cand}=ultimo,box=$('veredito');box.replaceChildren();
  const reguas=resultados.map(r=>regua(r,cand<0?'Vitórias':`Com ${r.rotulo}`));
  if(reguas.length>1){const duas=el('div','duasreguas');for(const g of reguas)duas.append(g.box);box.append(duas);
   const [a,b]=resultados;if(a.placar&&b.placar){const l=linhaDiferenca(a.placar.map((x,i)=>b.placar[i]-x),a.rotulo,b.rotulo);if(l)box.append(l);}}
  else box.append(reguas[0].box);
  {const l=linhaBusca();if(l)box.append(l);}
  const conf=el('div','confblock'),r0=resultados[0];
  conf.append(el('p','muted small',resultados.map(r=>`${cand<0?'':`Com ${r.rotulo}: `}${inteiro.format(r.lutas)} lutas · ${inteiro.format(Math.round(r.duracaoMedia))} s por luta${r.vitoriasA/r.lutas>=.05?` · quando vence, sobra ${pct.format(r.hpSobraA*100)}% de HP`:''}`).join(' · ')));
  if(reguas.some(g=>g.lo<=50&&g.hi>=50))conf.append(el('p','note small',reguas.length>1?'Numa das versões, a margem cruza os 50%: empate técnico nela.':'Com a margem, pode dar para qualquer lado: empate técnico.'));
  box.append(conf);void r0;
  box.append(painelPokemon());
  if(cand>=0){const a=ultimo.times[0][cand],b=ultimo.times[1][cand],d=el('details','sub');d.append(el('summary',null,`${nomeDe(a)} × ${nomeDe(b)}, stat a stat`),tabelaStats(a,b));box.append(d);}
  voltarFoco(k);
 }
 // Números por Pokémon (média das lutas) numa tabela que ordena pelo cabeçalho, como a de vendas do Precificador.
 function painelPokemon(){
  const box=el('div','porpk'),r=ultimo.resultados[ultimo.versao];
  const barra=el('div','porpkbar');
  if(ultimo.resultados.length>1)barra.append(chave('Versão do time',ultimo.resultados.map((x,k)=>[k,`Com ${x.rotulo}`]),ultimo.versao,v=>{ultimo.versao=v;veredito();}));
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
 function tabelaStats(a,b){
  const nv=Math.max(a.nivel,b.nivel),sa=statsDe(a,nv),sb=statsDe(b,nv),t=el('table','cmp'),th=el('thead'),hr=el('tr'),tb=el('tbody');
  for(const x of ['',`${nomeDe(a)} · Nv ${inteiro.format(nv)}`,`${nomeDe(b)} · Nv ${inteiro.format(nv)}`,'Diferença']){const c=el('th',null,x);c.scope='col';hr.append(c);}
  th.append(hr);t.append(th,tb);
  const linha=(rot,x,y,f)=>{const tr=el('tr'),d=x===y?'empate':`${x>y?nomeDe(a):nomeDe(b)} +${pct.format((Math.max(x,y)/Math.min(x,y)-1)*100)}%`;tr.append(el('td',null,rot),el('td',x>y?'win':null,f(x)),el('td',y>x?'win':null,f(y)),el('td','muted',d));tb.append(tr);};
  ORDEM.forEach((k,i)=>linha(ROTULOS[i],sa[k],sb[k],v=>inteiro.format(v)));
  linha('Tanque físico',sa.hp*12*sa.def,sb.hp*12*sb.def,v=>compacto.format(v));linha('Tanque especial',sa.hp*12*sa.spDef,sb.hp*12*sb.spDef,v=>compacto.format(v));
  const w=el('div','cmpscroll');w.append(t);return w;
 }

 // ---- Fraquezas (aba da direita): estimativas pelos golpes de cada espécie, sem simular (js/fraquezas.js).
 let fraqModo='adv',fraqVersao=0,topCache=null;const fraqAberta=new Map();
 const degrau=d=>d==='imune'?'imune (não usa o golpe)':d===2?'+2 (×5,5)':d===1?'+1 (×2,5)':d===-1?'−1 (×1/3)':'−2 (×1/6)';
function timesDoTop(){if(!adversarios)return [];return topCache??=adversarios.jogadores.map(j=>j.time.map(pk=>praLuta(doTop(pk,j.nick),null)));}
 let fraqMais=false;
 function secao(box,id,titulo,texto){const d=el('section','fsec');d.dataset.secao=id;d.append(el('h3',null,titulo));if(texto)d.append(el('p','muted small',texto));box.append(d);return d;}
 const plano=d=>{d.classList.add('plano');return d;};
 function sub(titulo,...filhos){const d=el('details','sub');d.append(el('summary',null,titulo),...filhos);return d;}
 function desenharFraquezas(){
  const box=$('fraq');if(box.hidden)return;const k=guardarFoco();box.replaceChildren();
  if(fraqModo==='sim')fraqModo='adv';
  box.append(chave('Contra quem',[['adv','Este adversário'],['top','Top 100']],fraqModo,v=>{fraqModo=v;desenharFraquezas();}));
  const fim=()=>voltarFoco(k);
  if(!lados[0].pecas.length){box.append(el('p','muted','Monte o seu time para ver as fraquezas dele.'));return fim();}
  // Só quem está no tabuleiro (as reservas do banco não contam); sem ninguém lá ainda, o time inteiro.
  const campo=noCampo(0).length?noCampo(0):lados[0].pecas,cand=campo.findIndex(p=>p.cand);
  if(cand>=0)box.append(chave('Versão do time',[[0,`Com ${nomeDe(campo[cand].pk)}`],[1,`Com ${nomeDe(campo[cand].cand)}`]],fraqVersao,v=>{fraqVersao=v;desenharFraquezas();}));else fraqVersao=0;
  const meu=campo.map((p,i)=>praLuta(i===cand&&fraqVersao===1?p.cand:p.pk,p.casa));
  let advTime=null,P;
  if(fraqModo==='adv'){if(!lados[1].pecas.length){box.append(el('p','muted','Escolha o adversário para ver as fraquezas contra ele, ou veja contra o Top 100.'));return fim();}advTime=lados[1].pecas.map(p=>praLuta(p.pk,p.casa));P=F.pressao(advTime);}
  else{const tops=timesDoTop();if(!tops.length){box.append(el('p','muted','Times do top 100 indisponíveis agora.'));return fim();}P=F.pressaoMedia(tops);}
  // 1. Fraquezas
  const frs=F.fraquezas(meu,P).slice(0,8),top=frs[0];
  const s1=secao(box,'fraq',top?`Fraquezas · maior risco ${tipoPt(top.tipo)} (${top.fracos}/${meu.length} fracos)`:'Fraquezas',`${fraqModo==='adv'?'Dano dele por tipo':'Dano médio dos times do top 100 por tipo'}, do maior risco para o menor (dano × quantos do seu time são fracos).`);
  frs.forEach((c,i)=>{
   const row=el('div','frow'),cab=el('div','fcab');cab.append(tipoTag(c.tipo),el('b',null,`${pct.format(c.pct*100)}%`));
   const bar=el('span','pktrilho'),fill=el('span','pkfill fbar');fill.style.width=`${Math.round(c.pct*100)}%`;bar.append(fill);cab.append(bar);
   cab.append(el('span',c.fracos?'fruim':'muted small',`${c.fracos}/${meu.length} fracos${c.duplos?` (${c.duplos} ×5,5)`:''}`));row.append(cab);
   const quem=c.quem.filter(q=>q.d!=='imune'&&q.d>=1);if(quem.length)row.append(el('div','small muted',`Fracos: ${quem.map(q=>`${q.nome} ${degrau(q.d)}`).join(', ')}`));
   const det=[];if(c.resistem)det.push(`${c.resistem} resistem`);if(c.imunes)det.push(`${c.imunes} imune${c.imunes>1?'s':''}`);
   if(c.maior&&fraqModo==='adv')det.push(`maior fonte: ${golpePt(c.maior.nome)} do ${c.maior.de} (${pct.format(c.maior.p/P.total*100)}% do total)`);
   const prot=el('div','fprot');prot.append(el('span','muted small','Protegem: '));for(const t of c.protegem.slice(0,7))prot.append(tipoTag(t));
   if(det.length)prot.prepend(el('span','muted small',det.join(' · ')+' · '));row.append(prot);
   if(i>=3&&!fraqMais)row.hidden=true;s1.append(row);
  });
  if(frs.length>3){const b=el('button','toggle',fraqMais?'Mostrar menos':`Mostrar mais (${frs.length-3})`);b.type='button';b.setAttribute('aria-expanded',String(fraqMais));b.addEventListener('click',()=>transicao(()=>{fraqMais=!fraqMais;desenharFraquezas();}));s1.append(b);}
  // 2. Físico × especial
  const fis=P.fisico/(P.total||1),s2=secao(box,'fe',`Físico × especial · ${pct.format(fis*100)}% físico`,`O dano ${fraqModo==='adv'?'dele':'do top 100'} é ${pct.format(fis*100)}% físico (ATK) e ${pct.format((1-fis)*100)}% especial (SP.ATK).`);
  const fe=el('div','febar'),ff=el('span','feF'),fsp=el('span','feE');ff.style.width=`${Math.round(fis*100)}%`;fsp.style.width=`${Math.round((1-fis)*100)}%`;fe.append(ff,fsp);s2.append(fe);
  const advs=fraqModo==='adv'?[advTime]:timesDoTop();
  const res=meu.map(p=>{const lista=advs.map(t=>F.resistencia([p],t)[0]),soma={};for(const x of lista)for(const [k,v] of Object.entries(x.porTipo||{}))soma[k]=(soma[k]||0)+v;
   const pior=Object.entries(soma).sort((a,b)=>b[1]-a[1])[0];return {...lista[0],vida:lista.reduce((s,x)=>s+x.vida,0)/lista.length,pior:pior?{tipo:pior[0].split('|')[0],fisico:pior[0].endsWith('F')}:null};});
  const minV=Math.min(...res.map(r=>r.vida));
  const t=el('table','cmp fetab'),th=el('thead'),hr=el('tr'),tb=el('tbody');for(const x of ['','Físico','Especial','Aguenta*']){const c=el('th',null,x);c.scope='col';hr.append(c);}th.append(hr);t.append(th,tb);
  for(const r of res){const tr=el('tr'),nome=el('td');nome.append(el('div',null,r.nome));if(r.pior){const pior=el('div','fpior');pior.append(el('span','muted small','pior contra '),tipoTag(r.pior.tipo),el('span','muted small',r.pior.fisico?' físico':' especial'));nome.append(pior);}
   tr.append(nome,el('td',null,compacto.format(r.hpDef)),el('td',null,compacto.format(r.hpSpDef)),el('td',r.vida===minV?'fruim':null,`${decimal.format(r.vida)} s`));tb.append(tr);}
  const w=el('div','cmpscroll');w.append(t);s2.append(w,el('p','muted small','Físico = HP × DEF; Especial = HP × SP.DEF. * Segundos que ele aguenta se o time adversário inteiro batesse só nele.'));
  // 3. Cobertura
  if(fraqModo==='adv'){const cov=F.cobertura(meu,advTime),comSE=cov.filter(c=>c.melhor?.d>=1),semSE=cov.filter(c=>!(c.melhor?.d>=1));
   const s3=secao(box,'cob',`Cobertura · ${comSE.length} de ${cov.length} com super efetivo`,null);
   s3.append(el('p',semSE.length?'fruim small':'fbom small',semSE.length?`Sem super efetivo: ${semSE.map(c=>c.nome).join(', ')}`:'O seu time tem golpe super efetivo contra todos.'));
   const lista=el('div');for(const c of cov){const l=el('div','fcov');l.append(el('b',null,c.nome));for(const tp of c.tipos)l.append(tipoTag(tp));
    if(c.melhor){l.append(el('span','muted small',` ${golpePt(c.melhor.golpe)} (${c.melhor.de}) `),el('span',c.melhor.d>=1?'fbom small':'muted small',`×${decimal.format(F.MULT[c.melhor.d])}`));}else l.append(el('span','muted small',' sem golpe'));lista.append(l);}
   s3.append(lista);}
  else{const todos=timesDoTop().flat(),cov=F.cobertura(meu,todos),fr=cov.filter(c=>c.melhor?.d>=1).length/(cov.length||1);
   secao(box,'cob',`Cobertura · ${pct.format(fr*100)}% do top 100`,`${pct.format(fr*100)}% dos ${inteiro.format(cov.length)} Pokémon do top 100 levam golpe super efetivo do seu time.`);}
  // 4. Mapa dos 18 tipos
  const s4=sub('Mapa dos 18 tipos',el('p','muted small','Golpe recebido × quantos do seu time são fracos, resistem ou são imunes.'));s4.classList.add('plano');box.append(s4);
  const t4=el('table','cmp fmapa'),h4=el('thead'),r4=el('tr'),b4=el('tbody');for(const x of ['Golpe','Fracos','Resistem','Imunes']){const c=el('th',null,x);c.scope='col';r4.append(c);}h4.append(r4);t4.append(h4,b4);
  for(const c of F.mapa(meu)){const tr=el('tr'),td=el('td');td.append(tipoTag(c.tipo));tr.append(td,el('td',c.fracos?'fruim':'muted',`${c.fracos}/${meu.length}`),el('td',null,String(c.resistem)),el('td',null,String(c.imunes)));b4.append(tr);}
  s4.append(t4);
  box.append(plano(sub('Como é calculado',el('p','muted small',`Estimativa pelos golpes de cada espécie numa luta de ${F.D} s, com a tabela de tipos do PokeIdle (×2,5 e ×5,5; imunidade só faz o golpe não ser usado). Não considera quem bate em quem nem as casas; isso fica para a simulação.`))));
  fim();
 }

 function mostrarAba(aba){for(const [a,m] of [['aba-sim','cmp-sim'],['aba-fraq','fraq']]){$(a).setAttribute('aria-pressed',String(a===aba));$(m).hidden=a!==aba;}desenharFraquezas();}
 // ---- Melhor posição (02/12/2026): as casas dos seus 5 do tabuleiro que mais vencem no motor contra o que está no
 // seletor (o adversário, ou os times do top 100), pela busca de js/melhor-posicao.js, em vários workers ao mesmo tempo.
 // Muda o tabuleiro direto, com Desfazer. O seu Candidato (A/B) não entra: a busca usa o titular.
 let busca=null,posNova=null,buscaInfo=null;
 // Progresso e resultado no cartão da Simulação (03/12/2026), como o Simular: a régua enche e, no fim, o cartão volta
 // com uma linha embaixo da régua. A posição nova fica com "Desfazer" enquanto o confronto for o mesmo.
 const chaveAtual=()=>(modoSim==='top'?chaveMeu():chaveConfronto())+'|'+modoSim;
 function botaoBusca(){const b=$('melhorA');if(!b)return;b.textContent=busca?'Parar busca':'Melhor posição';b.classList.toggle('buscando',!!busca);b.disabled=!busca&&(!pronto()||simulando||noCampo(0).length<1);}
 function pararBusca(){if(busca)fimDaBusca('Busca parada. A posição não mudou.');}
 function redesenharCard(){$('veredito').replaceChildren();if(modoSim==='top'?ultimoTop:ultimo)(modoSim==='top'?vereditoTop:veredito)();else estadoVazio();}
 function fimDaBusca(texto,animar=true){
  if(!busca)return;for(const w of busca.ws)w.terminate();busca=null;document.querySelector('.arenasim')?.removeAttribute('aria-busy');
  if(!simulando)$('simular').disabled=!pronto();botaoBusca();
  if(texto)buscaInfo={texto,chave:chaveAtual()};
  if(animar)transicao(()=>{mostrarAba('aba-sim');redesenharCard();});else redesenharCard();
 }
 // A linha embaixo da régua: só vale para o confronto e o modo em que foi escrita.
 function linhaBusca(){
  const k=chaveAtual();let p=null;
  if(posNova&&posNova.chave===k){p=el('p','muted small buscanota',`Posição nova · antes ${pct.format(posNova.antes*100)}% · `);const d=el('button','link','Desfazer');d.type='button';d.addEventListener('click',desfazerPosicao);p.append(d);}
  else if(buscaInfo&&buscaInfo.chave===k)p=el('p','muted small buscanota',buscaInfo.texto);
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
  if(modoSim==='top'){if(ultimoTop&&ultimoTop.chave+'|top'===chaveAntes){const l=ultimoTop.resultados.slice(0,adversarios.jogadores.length);return l.reduce((s,x)=>s+x.vitoriasA/x.lutas,0)/l.length;}}
  else if(ultimo&&ultimo.chave+'|adv'===chaveAntes){const x=ultimo.resultados[0];return x.vitoriasA/x.lutas;}
  return r.antes;
 }
 async function melhorPosicao(){
  if(busca||simulando||!pronto())return;
  const campo=noCampo(0),top=modoSim==='top',inicial=campo.map(p=>p.casa);
  const base=campo.map(p=>praLuta(p.pk,null)),bs=top?adversarios.jogadores.map(timeDoTop):[lados[1].pecas.map(p=>praLuta(p.pk,p.casa))];
  const chaveAntes=chaveAtual(),n=Math.max(1,Math.min(8,(navigator.hardwareConcurrency||2)-1));
  const b=busca={parado:false,ws:[],chave:chaveAntes};buscaInfo=null;posNova=null;
  for(let k=0;k<n;k++){const w=new Worker(urlDoWorker());w.onerror=()=>{if(busca===b)fimDaBusca('A busca falhou. Tente de novo.');};w.postMessage({t:'preparar',base,bs});b.ws.push(w);}
  $('simular').disabled=true;botaoBusca();document.querySelector('.arenasim')?.setAttribute('aria-busy','true');
  avisoSim('');
  // A régua só anda para a frente: a busca para antes das 5 rodadas quando não acha mais nada.
  let visto=0;const mostra=(p,texto)=>{visto=Math.max(visto,p);if(busca===b)progressoBusca(visto,`${texto} · ${pct.format(Math.round(visto*100))}% `);};
  transicao(()=>{mostrarAba('aba-sim');mostra(0,'Buscando a melhor posição');});
  let r;
  try{r=await PokeIdleMelhorPosicao.buscar({inicial,modo:top?'top':'adv',avaliar:avaliador(b),parar:()=>b.parado||busca!==b,
   aoProgresso:({fase,rodada,rodadas,feitas,total})=>fase==='confere'?mostra(.92,'Conferindo a posição nova'):mostra(Math.min(.9,(rodada-1+feitas/total)/rodadas*.9),'Buscando a melhor posição')});}
  catch{if(busca===b)fimDaBusca('A busca falhou. Tente de novo.');return;}
  if(busca!==b||!r)return;
  if(chaveAtual()!==chaveAntes){fimDaBusca(null);return;}
  if(!r.melhorou){fimDaBusca('Sua posição já é a melhor encontrada.');return;}
  const antes=retratos();
  posNova={antes:vitoriasAntes(chaveAntes,r),casas:campo.map(p=>[p,p.casa]),ultimo,ultimoTop,chave:null};
  campo.forEach((p,i)=>{p.casa=r.casas[i];});posNova.chave=chaveAtual();
  fimDaBusca(null,false);atualizar();deslizar(antes);
  simular({semRolar:true});
 }
 // ---- Contra o top 100: o seu time (só quem está no tabuleiro) contra cada time do top 100, 500 lutas cada.
 // Os adversários em posição automática; o que está no tabuleiro usa a posição que você deu a ele.
 function timeDoTop(j){
  if(lados[1].jogador===j.nick&&lados[1].pecas.length&&lados[1].pecas.every(p=>p.casa!=null))return lados[1].pecas.map(p=>praLuta(p.pk,p.casa));
  const pks=j.time.slice(0,MAX_TIME).map(pk=>doTop(pk,j.nick)),casas=T.posicionar(pks.map(()=>null),pks.map(pk=>especie(pk).b));
  return pks.map((pk,i)=>praLuta(pk,casas[i]));
 }
 function simularTop(rolar=true){
  const campo=noCampo(0),cand=campo.findIndex(p=>p.cand),js=adversarios.jogadores;
  const versoes=cand<0?[{rotulo:'Seu time',troca:null}]:[{rotulo:nomeDe(campo[cand].pk),troca:'pk'},{rotulo:nomeDe(campo[cand].cand),troca:'cand'}];
  const times=versoes.map(v=>campo.map((p,i)=>i===cand&&v.troca==='cand'?p.cand:p.pk));
  const meus=times.map(t=>t.map((pk,i)=>praLuta(pk,campo[i].casa))),deles=js.map(timeDoTop);
  const confrontos=versoes.flatMap((v,k)=>js.map((j,a)=>({rotulo:`${k}:${a}`,a:meus[k],b:deles[a],semente:a})));
  if(!worker){worker=new Worker(urlDoWorker());worker.onerror=()=>{fimDaSimulacao();estadoVazio();avisoSim('A simulação falhou. Tente de novo.');worker?.terminate();worker=null;};}
  const id=++simId;worker.onmessage=e=>receber(e.data,id,{modo:'top',versoes,cand,times,chave:chaveMeu()});
  simulando=true;ultimoTop=null;$('simular').disabled=true;$('simular').textContent='Simulando…';avisoSim('');
  transicao(()=>{mostrarAba('aba-sim');progresso(0,LUTAS_TOP*confrontos.length);});
  if(rolar&&innerWidth<821)$('cmp-sim').scrollIntoView({block:'start'});
  worker.postMessage({t:'simular',id,n:LUTAS_TOP,confrontos});
 }
 const FAIXAS=[[1,10,'Top 10'],[11,50,'11º ao 50º'],[51,100,'51º ao 100º']];
 function vereditoTop(){
  const k=guardarFoco(),box=$('veredito'),{resultados,versoes,cand,times}=ultimoTop,js=adversarios.jogadores,n=js.length;box.replaceChildren();
  const porVersao=versoes.map((v,vi)=>resultados.slice(vi*n,(vi+1)*n).map((r,a)=>({r,j:js[a],a,pct:r.vitoriasA/r.lutas})));
  // Régua geral de cada versão: média simples dos 100.
  const geral=porVersao.map(l=>{const v=l.reduce((s,x)=>s+x.r.vitoriasA,0),t=l.reduce((s,x)=>s+x.r.lutas,0),m=l.reduce((s,x)=>s+x.pct,0)/l.length;return {vitoriasA:Math.round(m*t),lutas:t};});
  const reguas=geral.map((r,vi)=>regua(r,cand<0?'Vitórias contra o top 100':`Com ${versoes[vi].rotulo}`));
  if(reguas.length>1){const duas=el('div','duasreguas');for(const g of reguas)duas.append(g.box);box.append(duas);}else box.append(reguas[0].box);
  {const l=linhaBusca();if(l)box.append(l);}
  if(cand>=0){const l=linhaDiferenca(porVersao[0].map((x,i)=>porVersao[1][i].pct-x.pct),versoes[0].rotulo,versoes[1].rotulo);if(l)box.append(l);
   box.append(chave('Versão do time',versoes.map((v,vi)=>[vi,`Com ${v.rotulo}`]),topVersao,v=>{topVersao=v;vereditoTop();}));}
  const lista=porVersao[topVersao];
  // Faixas do ranking: onde você mais perde.
  const fx=FAIXAS.map(([de,ate,rot])=>{const l=lista.filter(x=>x.j.posicao>=de&&x.j.posicao<=ate);return {rot,n:l.length,pct:l.length?l.reduce((s,x)=>s+x.pct,0)/l.length:null};}).filter(f=>f.n);
  const pior=fx.reduce((a,b)=>b.pct<a.pct?b:a,fx[0]),fbox=el('div','faixas');
  for(const f of fx){const c=el('div','faixa'+(f===pior?' pior':''));c.append(el('span',null,f.rot),el('b',null,`${pct.format(f.pct*100)}%`));if(f===pior)c.append(el('small',null,'onde você mais perde'));fbox.append(c);}
  box.append(fbox);
  // Por quê: somando os confrontos em que você perde (menos de 50%; sem nenhum, os 10 piores).
  let perdas=lista.filter(x=>x.pct<.5);const todasPerdas=perdas.length;if(!perdas.length)perdas=[...lista].sort((a,b)=>a.pct-b.pct).slice(0,10);
  const pq=el('div','porque');pq.append(el('h3',null,todasPerdas?`Por que você perde (${todasPerdas} de ${n} times)`:'Onde você vai pior (os 10 piores times)'));
  // Quem mais te derruba: dano causado ao seu time pelos Pokémon adversários, somado por espécie.
  const dano=new Map();let danoTot=0;
  for(const x of perdas)x.r.porPokemon.b.forEach((p,i)=>{const pk=x.j.time[i];if(!pk)return;const e=central.species.get(pk.especie);if(!e)return;const v=p.dano;danoTot+=v;const y=dano.get(e.id)||{pk:doTop(pk,null),v:0,times:new Set()};y.v+=v;y.times.add(x.a);dano.set(e.id,y);});
  const quem=[...dano.values()].sort((a,b)=>b.v-a.v).slice(0,3);
  if(quem.length){const l=el('div','pqlinha');l.append(el('span','muted small','Quem mais te derruba: '));for(const y of quem){const c=el('span','pqpk');c.append(sprite(y.pk),` ${nomeDe(y.pk)} `,el('span','muted small',`${pct.format(y.v/danoTot*100)}% do dano · em ${y.times.size} ${y.times.size===1?"time":"times"}`));l.append(c);}pq.append(l);}
  // O seu que mais cai e com que tipo de golpe; e o tipo que mais machuca o time.
  const meus=times[topVersao],cai=meus.map((pk,i)=>({pk,caiu:perdas.reduce((s,x)=>s+x.r.porPokemon.a[i].caiu,0)/perdas.length,tipos:perdas.reduce((m,x)=>{for(const [t,v] of Object.entries(x.r.porPokemon.a[i].tipos||{}))m[t]=(m[t]||0)+v;return m;},{})}));
  const fraco=[...cai].sort((a,b)=>b.caiu-a.caiu)[0],tipoTop=o=>{const tot=Object.values(o).reduce((s,v)=>s+v,0),t=Object.entries(o).sort((a,b)=>b[1]-a[1])[0];return t?{tipo:t[0],pct:tot?t[1]/tot:0}:null;};
  if(fraco){const l=el('div','pqlinha'),t=tipoTop(fraco.tipos),pk=el('span','pqpk');pk.append(sprite(fraco.pk),` ${nomeDe(fraco.pk)}`);l.append(el('span','muted small','Seu que mais cai: '),pk,el('span','muted small',`cai em ${pct.format(fraco.caiu*100)}% dessas lutas${t?' · mais leva':''}`));if(t){const tp=el('span','pktipo');tp.append(tipoTag(t.tipo),el('span','muted small',` ${pct.format(t.pct*100)}%`));l.append(tp);}pq.append(l);}
  const tTime=tipoTop(cai.reduce((m,c)=>{for(const [t,v] of Object.entries(c.tipos))m[t]=(m[t]||0)+v;return m;},{}));
  if(tTime){const l=el('div','pqlinha');l.append(el('span','muted small','Tipo que mais machuca o seu time: '),tipoTag(tTime.tipo),el('span','muted small',` ${pct.format(tTime.pct*100)}% do dano recebido`));pq.append(l);}
  box.append(pq);
  // Os 100, do pior para o melhor para você; clicar carrega o time no tabuleiro.
  const ord=[...lista].sort((a,b)=>a.pct-b.pct),t=el('table','cmp toptab'),th=el('thead'),hr=el('tr'),tb=el('tbody');
  for(const x of ['Jogador','Time','Você vence']){const c=el('th',null,x);c.scope='col';hr.append(c);}th.append(hr);t.append(th,tb);
  ord.forEach((x,i)=>{const tr=el('tr'),c1=el('td'),b=el('button','link',`${x.j.posicao}º ${x.j.nick}`);b.type='button';b.title='Carregar este time no tabuleiro';
   b.addEventListener('click',()=>{carregarTime(1,x.a);mudarModo('adv');if(innerWidth<821)document.querySelector('.arenaboard').scrollIntoView({block:'start'});});c1.append(b);
   const c2=el('td','topsprites');for(const pk of x.j.time.slice(0,MAX_TIME))c2.append(sprite(doTop(pk,null)));
   const m=margem(x.r.vitoriasA,x.r.lutas),cls=x.pct*100+m<50?'fruim':x.pct*100-m>50?'fbom':null;
   tr.append(c1,c2,el('td',cls,`${pct.format(x.pct*100)}%`));if(i>=10&&!topMais)tr.hidden=true;tb.append(tr);});
  const w=el('div','cmpscroll');w.append(t);box.append(w);
  if(ord.length>10){const b=el('button','toggle',topMais?'Mostrar menos':`Mostrar mais (${ord.length-10})`);b.type='button';b.setAttribute('aria-expanded',String(topMais));b.addEventListener('click',()=>transicao(()=>{topMais=!topMais;vereditoTop();}));box.append(b);}
  const conf=el('div','confblock');conf.append(el('p','muted small',`${n} times · ${inteiro.format(LUTAS_TOP)} lutas cada · adversários na posição automática do Simulador.`));box.append(conf);
  voltarFoco(k);
 }
 function mudarModo(m){
  if(modoSim===m)return;modoSim=m;$('arena').classList.toggle('modotop',m==='top');if(m==='top')fraqModo='top';
  $('advnota-texto').textContent=m==='top'?'No Top 100, cada time fica na posição automática.':'Você pode mudar o posicionamento do adversário.';
  transicao(()=>{mostrarAba('aba-sim');$('veredito').replaceChildren();if(m==='top'&&ultimoTop)vereditoTop();else if(m==='adv'&&ultimo)veredito();atualizar();});
 }
 function atualizar(){
  if(busca&&busca.chave!==chaveAtual())fimDaBusca(null,false);// quem mudou foi a pessoa: para sem texto
  {const bn=$('veredito').querySelector('.buscanota');if(bn&&bn.dataset.chave!==chaveAtual())bn.remove();}
  desenhar();gravarEndereco();desenharFraquezas();if(!simulando)$('simular').disabled=!pronto()||!!busca;botaoBusca();
  const j=lados[1].jogador,pos=j?adversarios?.jogadores?.find(x=>x.nick===j)?.posicao:null;
  $('sim-titulo').textContent=modoSim==='top'?'Seu time × Top 100':lados[1].pecas.length?`Seu time × ${j?`${pos?`${pos}º `:''}${j}`:'adversário'}`:'Seu time × adversário';
  if(!simulando)$('simular').textContent=modoSim==='top'?'Simular contra o top 100':'Simular';
  estadoVazio();
  {const i=adversarios?.jogadores?.findIndex(x=>x.nick===lados[1].jogador)??-1;$('advjog').value=modoSim==='top'?'top':i>=0?String(i):'';}
  const velho=!simulando&&(modoSim==='top'?!!ultimoTop&&ultimoTop.chave!==chaveMeu():!!ultimo&&ultimo.chave!==chaveConfronto());$('velho').hidden=!velho;$('cmp-sim').classList.toggle('velho',velho);
 }
 // "Seu nick" (01/12/2026): o time de qualquer um dos treinadores do Ranqueado do mês (até 2.500), pelo nick exato. Só o
 // arquivo daquele nick é baixado (64 arquivos pelo código do nick, o mesmo do gerador dos arquivos).
 const treinadorArquivo=nick=>{let h=0x811c9dc5;for(const c of String(nick).trim().toLowerCase()){h^=c.codePointAt(0);h=Math.imul(h,0x01000193)>>>0;}return (h%64).toString(16).padStart(2,'0');};
 async function puxarPorNick(){
  const nick=$('nickbusca').value.trim(),info=$('nickinfo');if(!nick){info.textContent='Digite o seu nick.';return;}
  const b=$('nickpuxar');b.disabled=true;info.textContent='Procurando…';
  try{
   const arquivo=treinadorArquivo(nick),r=await fetch(`treinadores/${arquivo}.json`,{cache:'no-cache'});if(!r.ok)throw Error(r.status);
   const dados=limparTimes(await r.json()),j=(dados.jogadores||[]).find(x=>x.nick.toLowerCase()===nick.toLowerCase());
   const d=new Date(dados.lidoEm),quando=`${d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})} às ${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`;
   if(!j){info.textContent=`${nick} não está entre os treinadores do Ranqueado do mês com time montado (lido em ${quando}). Dá para adicionar colando as fichas.`;return;}
   usarTime(0,j);info.textContent=`Time do Ranqueado de ${j.nick}, lido em ${quando}.`;
  }catch{info.textContent='Não deu para buscar agora; tente de novo em instantes.';}
  finally{b.disabled=false;}
 }
 function limparTimes(dados){const js=(dados?.jogadores||[]).map(j=>({...j,time:(j.time||[]).filter(pk=>pkValido(doTop(pk,null)))})).filter(j=>j.time.length);return {...dados,jogadores:js};}
 async function carregarAdversarios(){
  try{const r=await fetch('adversarios.json',{cache:'no-cache'});if(!r.ok)throw Error(r.status);adversarios=limparTimes(await r.json());}catch{adversarios=null;$('advinfo').textContent='Times do top 100 indisponíveis agora; dá para colar fichas.';return;}
  // O seu time vem pelo nick ou pelas fichas coladas (01/12/2026); a lista do top 100 é só para o adversário.
  for(const id of ['advjog'])for(const [i,j] of adversarios.jogadores.entries()){const o=el('option',null,`${j.posicao}º ${j.nick}`);o.value=String(i);$(id).append(o);}
  // Sempre 'Top 100': quem estava sem time montado na leitura não entra, e o texto diz quantos (02/12/2026: o 29º veio sem time).
  {const d=new Date(adversarios.lidoEm),sem=Math.max(0,100-adversarios.jogadores.length);$('advinfo').textContent=`Top 100 do mês, lido em ${d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})} às ${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}${sem?` · ${sem} ${sem===1?'jogador sem time montado':'jogadores sem time montado'}`:''}.`;}
  atualizar();
 }
 function start(){
  central=PokeIdleCentral.create(window);lerEndereco();
  // "Top 100 inteiro" no próprio seletor (02/12/2026): é onde se procura; um jogador volta para "Este adversário".
  $('advjog').addEventListener('change',e=>{const v=e.target.value;if(v==='top')mudarModo('top');else if(v!==''){carregarTime(1,Number(v));mudarModo('adv');}});
  $('addA').addEventListener('click',e=>{if(lados[0].pecas.length>=MAX_SEU)aviso(`Já são ${MAX_SEU} Pokémon. Tire um para adicionar outro.`);else abrirDialogo({tipo:'novo',lado:0,casa:null},e.currentTarget);});
  $('nickpuxar').addEventListener('click',puxarPorNick);$('nickbusca').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();puxarPorNick();}});
  $('autoA').addEventListener('click',()=>automatica(0));$('autoB').addEventListener('click',()=>automatica(1));
  $('simular').addEventListener('click',simular);$('melhorA').addEventListener('click',()=>busca?pararBusca():melhorPosicao());
  $('tabuleiro').addEventListener('keydown',teclasTabuleiro);
  $('dlg-fechar').addEventListener('click',()=>mostrar('p-vazio'));$('ficha-fechar').addEventListener('click',()=>{ficha=null;mostrar('p-vazio');});
  $('desfazer-botao').addEventListener('click',()=>{if(!desfazerEstado)return;fecharDialogo();const s=JSON.parse(desfazerEstado);lados[0].pecas=s[0].pecas;lados[0].jogador=s[0].jogador;lados[1].pecas=s[1].pecas;lados[1].jogador=s[1].jogador;desfazerEstado=null;$('desfazer').hidden=true;ficha=null;mostrar('p-vazio');atualizar();});
  for(const aba of ['aba-sim','aba-fraq'])$(aba).addEventListener('click',()=>{if($(aba).getAttribute('aria-pressed')!=='true')transicao(()=>mostrarAba(aba));});
  // Abrir e fechar as seções da coluna da direita também anima (o details nativo abriria de uma vez).
  document.querySelector('.arenasim').addEventListener('click',e=>{const sm=e.target.closest('summary');if(!sm||sm.parentElement.tagName!=='DETAILS')return;e.preventDefault();const d=sm.parentElement;transicao(()=>{d.open=!d.open;});});
  $('dlg-modo-lista').addEventListener('click',()=>modo('lista'));$('dlg-modo-ficha').addEventListener('click',()=>modo('ficha'));
  $('dlg-busca').addEventListener('input',listar);$('dlg-ok').addEventListener('click',confirmar);$('dlg-sel').addEventListener('dblclick',confirmar);
  for(const id of ['f-especie','f-nivel','f-qualidade','f-potencia','f-shiny','f-zmove','f-fisico'])$(id).addEventListener('change',lerCamposFicha);
  $('ficha-titular').addEventListener('click',()=>abrirFicha(ficha.lado,ficha.i,'pk'));$('ficha-cand').addEventListener('click',()=>abrirFicha(ficha.lado,ficha.i,'cand'));
  $('f-usar').addEventListener('click',()=>{const r=daFicha($('f-texto').value);if(r.erro){$('f-erro').textContent=r.erro;$('f-erro').hidden=false;return;}
   $('f-erro').hidden=true;ficha.rascunho=r.pk;ficha.base=r.pk.especie;$('f-colar').open=false;preencherFicha();});
  document.addEventListener('pointerdown',e=>{const pn=$('cmp-painel');if(pn.hidden||celular()||arrasto)return;if(pn.contains(e.target)||e.target.closest?.('#tabuleiro,.banco,.ladobar,#desfazer'))return;ficha=null;mostrar('p-vazio');});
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
  addEventListener('hashchange',()=>{ficha=null;fecharDialogo();if(!$('cmp-painel').hidden)mostrar('p-vazio');lerEndereco();atualizar();});
  atualizar();carregarAdversarios();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
