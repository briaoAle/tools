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
 const LUTAS=500,MAX_TIME=5;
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
  return {pk:{especie:e.id,nivel:s.level,potencia:s.potencia,qualidade:s.quality,shiny:s.shiny,ivs:ORDEM.map(k=>s.ivs[k]),refino:ORDEM.map(k=>s.refinoActual?.[k]||0),
   zmove:z?z[1].toUpperCase():null,fisico:/Categoria:\s*F[ií]sico/i.test(texto),dono:null}};
 }
 // Stats pela regra da ficha; na luta, no nível do PvP (150 × (nível ÷ 150)^0,45, conferido nas fitas).
 const nivelPvp=n=>n<=150?n:Math.round(150*Math.pow(n/150,.45));
 function statsDe(pk,nivel=pk.nivel){const r=PokeIdlePvePower.calcular({level:nivel,potencia:pk.potencia,quality:pk.qualidade,shiny:pk.shiny,ivs:Object.fromEntries(ORDEM.map((k,i)=>[k,pk.ivs[i]])),refino:Object.fromEntries(ORDEM.map((k,i)=>[k,pk.refino[i]]))},especie(pk));return r?r.stats:null;}
 const alcanceDe=pk=>T.alcance(especie(pk).b);
 // A espécie e as que vêm depois dela (evoluções e Megas); evoluir para trás não vale.
 function evolucoes(id){
  const lista=[],visto=new Set(),ir=x=>{if(visto.has(x)||!central.species.has(x))return;visto.add(x);lista.push(x);for(const f of central.species.get(x).evo||[])ir(f);for(const m of central.megas.get(x)||[])ir(m);};
  ir(id);return lista;
 }
 const codPk=pk=>[pk.especie,pk.nivel,pk.potencia,pk.qualidade,pk.shiny?1:0,pk.ivs.join('_'),pk.refino.join('_'),pk.zmove||'',pk.fisico?1:0,pk.dono||''].join('-');

 // ---- sprite, etiquetas e avisos
 function sprite(pk,cls='sprite small'){
  const id=central.spriteId(pk.especie),img=el('img',cls);img.alt='';img.loading=/peca|fantasma/.test(cls)?'eager':'lazy';img.draggable=false;
  img.onerror=()=>img.replaceWith(el('span','nosprite small','?'));
  if(id)img.src=`${SPRITES}${pk.shiny?'shiny/':''}${id}.png`;else queueMicrotask(img.onerror);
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
 function desenhar(){
  const k=guardarFoco(),tab=$('tabuleiro');tab.replaceChildren();
  const ocupada=new Map();
  lados.forEach((l,lado)=>l.pecas.forEach((p,i)=>{if(p.casa!=null){const m=T.noMapa(p.casa,lado);ocupada.set(`${m.cx},${m.cy}`,{lado,i});}}));
  for(let cy=T.linhas[0];cy<=T.linhas[1];cy++)for(let cx=T.colunas[0];cx<=T.colunas[1];cx++){
   const lado=cy>=13?0:1,casa=T.casaDaTile(cx,cy,lado);
   if(casa==null){tab.append(el('div','tile vazio'));continue;}
   const b=el('button',`tile casa lado${lado}${cy===13?' frente':''}`);b.type='button';b.dataset.lado=String(lado);b.dataset.casa=String(casa);b.dataset.cx=String(cx);b.dataset.cy=String(cy);
   b.tabIndex=focoCasa===`${lado}:${casa}`?0:-1;
   const quem=ocupada.get(`${cx},${cy}`);
   b.setAttribute('aria-label',rotuloCasa(lado,casa,quem));
   if(quem){const p=lados[quem.lado].pecas[quem.i];b.append(sprite(p.pk,'sprite peca'));if(p.cand){b.append(sprite(p.cand,'sprite peca cand'));b.classList.add('temcand');}
    if(fichaAberta()&&ficha.lado===quem.lado&&ficha.i===quem.i)b.classList.add('selecionada');b.classList.add('tempeca');arrastavel(b,quem.lado,quem.i);}
   b.addEventListener('click',()=>{if(Date.now()<ignorarCliqueAte)return;focoCasa=`${lado}:${casa}`;clicarCasa(lado,casa,quem,b);});
   b.addEventListener('focus',()=>{focoCasa=`${lado}:${casa}`;});
   tab.append(b);
  }
  for(const lado of [0,1]){
   const banco=$(lado?'bancoB':'bancoA');banco.replaceChildren();banco.dataset.banco=String(lado);
   lados[lado].pecas.forEach((p,i)=>{if(p.casa!=null)return;const b=el('button','pecabanco');b.type='button';b.append(sprite(p.pk),el('span',null,nomeDe(p.pk)));
    if(p.cand)b.append(el('span','muted',` ou ${nomeDe(p.cand)}`));
    if(fichaAberta()&&ficha.lado===lado&&ficha.i===i)b.classList.add('selecionada');
    b.setAttribute('aria-label',`${resumo(p.pk)}, no banco. Abrir a ficha; depois, clique numa casa para posicionar`);
    b.addEventListener('click',()=>{if(Date.now()>=ignorarCliqueAte)abrirFicha(lado,i,'pk',b);});arrastavel(b,lado,i);banco.append(b);});
   if(!banco.children.length)banco.append(el('span','muted small','Banco vazio'));
   $(lado?'contaB':'contaA').textContent=`${lados[lado].pecas.length} de ${MAX_TIME}${lados[lado].jogador?` · time do ${lados[lado].jogador}`:''}`;
  }
  voltarFoco(k);
 }
 // Clique numa casa: com a ficha de um Pokémon do mesmo lado aberta, ele vai para a casa (trocando com quem estiver
 // lá); sem ficha, a casa ocupada abre a ficha, e a vazia do seu lado abre "Adicionar Pokémon".
 function clicarCasa(lado,casa,quem,origemEl){
  if(fichaAberta()&&ficha.lado===lado&&!(quem&&quem.i===ficha.i)){
   const ps=lados[lado].pecas,p=ps[ficha.i],outra=quem?ps[quem.i]:null;
   if(outra)outra.casa=p.casa;p.casa=casa;aviso('');atualizar();return;
  }
  if(quem){abrirFicha(quem.lado,quem.i,'pk',origemEl);return;}
  if(lado!==0)return;
  if(lados[0].pecas.length<MAX_TIME)abrirDialogo({tipo:'novo',lado:0,casa},origemEl);else aviso('O time já tem 5 Pokémon. Tire um para adicionar outro.');
 }
 // Setas: andam pelas casas do tabuleiro (uma só casa entra no Tab).
 function teclasTabuleiro(e){
  const at=e.target.closest?.('.tile.casa');if(!at)return;
  const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];if(!d)return;e.preventDefault();
  let x=Number(at.dataset.cx),y=Number(at.dataset.cy);
  for(let n=0;n<10;n++){x+=d[0];y+=d[1];const prox=$('tabuleiro').querySelector(`.tile.casa[data-cx="${x}"][data-cy="${y}"]`);if(prox){at.tabIndex=-1;prox.tabIndex=0;prox.focus();return;}}
 }
 function automatica(lado){
  const ps=lados[lado].pecas,casas=T.automaticas(ps.map(p=>p.casa),ps.map(p=>alcanceDe(p.pk)));
  ps.forEach((p,i)=>p.casa=casas[i]);atualizar();
 }

 // ---- arrastar (mouse ou dedo): do banco para uma casa, de casa para casa (troca com quem estiver lá) e de volta ao
 // banco, sempre no mesmo lado. Sem arrastar, o clique abre a ficha. Um dedo por vez.
 let arrasto=null,ignorarCliqueAte=0;
 function arrastavel(node,lado,i){node.addEventListener('pointerdown',e=>{if(e.button!==0||arrasto)return;arrasto={lado,i,x:e.clientX,y:e.clientY,id:e.pointerId,node,ativo:false,fantasma:null,alvo:null};});}
 // A casa ou o banco do mesmo lado embaixo do ponto (o lado vem do arrasto, que já pode ter terminado).
 function alvoDoPonto(x,y,ladoArrasto){const t=document.elementFromPoint(x,y)?.closest('[data-casa],[data-banco]');if(!t)return null;const lado=Number(t.dataset.lado??t.dataset.banco);return lado===ladoArrasto?t:null;}
 const moverFantasma=(f,x,y)=>{f.style.transform=`translate3d(${x-28}px,${y-28}px,0)`;};
 function limparArrasto(a){a.node.classList.remove('arrastando');document.body.classList.remove('arrastando-agora');a.alvo?.classList.remove('alvo');try{a.node.releasePointerCapture?.(a.id);}catch{}}
 document.addEventListener('pointermove',e=>{
  const a=arrasto;if(!a||e.pointerId!==a.id)return;
  if(!a.ativo){if(Math.hypot(e.clientX-a.x,e.clientY-a.y)<6)return;a.ativo=true;a.fantasma=sprite(lados[a.lado].pecas[a.i].pk,'fantasma');document.body.append(a.fantasma);
   a.node.classList.add('arrastando');document.body.classList.add('arrastando-agora');try{a.node.setPointerCapture?.(a.id);}catch{}}
  e.preventDefault();moverFantasma(a.fantasma,e.clientX,e.clientY);
  const alvo=alvoDoPonto(e.clientX,e.clientY,a.lado);if(alvo!==a.alvo){a.alvo?.classList.remove('alvo');alvo?.classList.add('alvo');a.alvo=alvo;}
 },{passive:false});
 document.addEventListener('pointerup',e=>{
  const a=arrasto;if(!a||e.pointerId!==a.id)return;arrasto=null;if(!a.ativo)return;
  limparArrasto(a);ignorarCliqueAte=Date.now()+350;
  const alvo=alvoDoPonto(e.clientX,e.clientY,a.lado);
  if(!alvo){
   // Soltou fora: a figura volta para onde saiu e some.
   const r=a.node.getBoundingClientRect(),f=a.fantasma;f.classList.add('volta');moverFantasma(f,r.left+r.width/2,r.top+r.height/2);
   const fim=()=>f.remove();f.addEventListener('transitionend',fim,{once:true});setTimeout(fim,260);return;
  }
  a.fantasma.remove();
  const ps=lados[a.lado].pecas,p=ps[a.i];
  if(alvo.dataset.casa==null)p.casa=null;
  else{const casa=Number(alvo.dataset.casa),outra=ps.find(x=>x!==p&&x.casa===casa);if(outra)outra.casa=p.casa;p.casa=casa;focoCasa=`${a.lado}:${casa}`;}
  atualizar();
 });
 // O arrastar nativo das imagens cancelaria o nosso.
 document.addEventListener('dragstart',e=>{if(e.target.closest?.('.tabuleiro,.banco'))e.preventDefault();});
 function cancelarArrasto(){const a=arrasto;arrasto=null;if(a){limparArrasto(a);a.fantasma?.remove();}}
 document.addEventListener('pointercancel',cancelarArrasto);

 // ---- painel da esquerda: uma coisa por vez (instruções, adicionar ou ficha). Ao fechar, o foco volta para quem abriu.
 function mostrar(id,origemEl){
  for(const x of ['p-vazio','dlg','ficha'])$(x).hidden=x!==id;
  if(id==='p-vazio'){const k=origem;origem=null;desenhar();if(k)setTimeout(()=>{const e=[...document.querySelectorAll('button')].find(b=>chaveDe(b)===k);e?.focus();},0);return;}
  if(origemEl)origem=chaveDe(origemEl);
  if(innerWidth<1200)$('cmp-painel').scrollIntoView({block:'start'});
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
  $('ficha-titulo').textContent=lado?`Ficha · ${lados[1].jogador?`time do ${lados[1].jogador}`:'adversário'}`:'Ficha · seu time';
  $('f-colar').hidden=lado!==0;
  preencherFicha();mostrar('ficha',origemEl);desenhar();
 }
 const mudou=()=>{const p=lados[ficha.lado].pecas[ficha.i];return p&&codPk({...ficha.rascunho,dono:null})!==codPk({...(p[ficha.qual]||p.pk),dono:null});};
 function preencherFicha(){
  const k=guardarFoco(),r=ficha.rascunho,e=especie(r),so=ficha.lado!==0;
  const img=sprite(r,'sprite');img.loading='eager';const topo=$('ficha-topo');topo.replaceChildren(img);
  const nome=el('div');nome.append(el('b',null,e.n),tipos(e.t),el('span','muted small',r.dono?`do ${r.dono}`:'ficha montada aqui'));topo.append(nome);
  $('f-campos').hidden=so;$('f-leitura').hidden=!so;
  if(so){const dl=$('f-leitura');dl.replaceChildren();for(const [t,v] of [['Nível',inteiro.format(r.nivel)],['Qualidade',decimal.format(r.qualidade)],['Potência',`P${r.potencia}`],['Shiny',r.shiny?'sim':'não'],['Z-Move',r.zmove?`${tipoPt(r.zmove)} (${r.fisico?'físico':'especial'})`:'nenhum']])dl.append(el('dt',null,t),el('dd',null,v));}
  else{
   const esp=$('f-especie');esp.replaceChildren();for(const id of evolucoes(ficha.base)){const o=el('option',null,central.species.get(id).n);o.value=String(id);esp.append(o);}esp.value=String(r.especie);
   $('f-nivel').value=String(r.nivel);$('f-qualidade').value=String(r.qualidade);$('f-potencia').value=String(r.potencia);$('f-shiny').checked=r.shiny;$('f-fisico').value=r.fisico?'1':'0';
   const z=$('f-zmove');z.replaceChildren();const nenhum=el('option',null,'Nenhum');nenhum.value='';z.append(nenhum);for(const t of e.t){const o=el('option',null,`Z-Move ${tipoPt(t)}`);o.value=t;z.append(o);}z.value=e.t.includes(r.zmove)?r.zmove:'';
   $('f-fisico').disabled=!z.value;
  }
  const tb=$('f-stats');tb.replaceChildren();const s=statsDe(r);
  ORDEM.forEach((key,i)=>{
   const tr=el('tr');tr.append(el('td',null,ROTULOS[i]),el('td',null,String(e.b[i])));
   if(so)tr.append(el('td',null,String(r.ivs[i])),el('td',null,r.refino[i]?`+${r.refino[i]}`:'—'));
   else{
    const iv=el('input');iv.type='number';iv.min='1';iv.max='32';iv.step='1';iv.value=String(r.ivs[i]);iv.setAttribute('aria-label',`IV de ${ROTULOS[i]}`);
    iv.addEventListener('change',()=>{r.ivs[i]=Math.max(1,Math.min(32,Math.round(Number(iv.value))||1));preencherFicha();});
    const ref=passo(r.refino[i],key==='speed',`Refino de ${ROTULOS[i]}`,v=>{r.refino[i]=v;preencherFicha();});
    const c1=el('td'),c2=el('td');c1.append(iv);c2.append(ref);tr.append(c1,c2);
   }
   tr.append(el('td','num',s?inteiro.format(s[key]):'—'));tb.append(tr);
  });
  const nv=nivelPvp(r.nivel),sl=statsDe(r,nv);
  $('f-luta').textContent=sl?`Na luta: nível ${inteiro.format(nv)} do PvP · HP de combate ${inteiro.format(Math.round(sl.hp*12*1.5))} (HP × 12 × 1,5 do tabuleiro) · alcance ${T.alcance(e.b)}${T.alcance(e.b)===1?' (corpo a corpo)':''}`:'';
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
  botao('Tirar do time',()=>{guardarDesfazer(`${nomeDe(p.pk)} tirado do time.`);lados[ficha.lado].pecas.splice(ficha.i,1);ficha=null;mostrar('p-vazio');atualizar();});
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
  modo(adversarios?'lista':'ficha');listar();mostrar('dlg',origemEl);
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
  else{const r=daFicha($('dlg-texto').value);if(r.erro){mostrarErro(r.erro);return;}pk=r.pk;}
  const alvo=dlgAlvo,ps=lados[alvo.lado].pecas;
  if(alvo.tipo==='novo'){if(ps.length>=MAX_TIME){mostrarErro('O time já tem 5 Pokémon.');return;}ps.push({pk,cand:null,casa:alvo.casa??null});lados[alvo.lado].jogador=null;}
  else if(alvo.tipo==='trocar'){guardarDesfazer(`${nomeDe(ps[alvo.i].pk)} trocado por ${nomeDe(pk)}.`);ps[alvo.i].pk=pk;}
  else if(alvo.tipo==='cand')ps[alvo.i].cand=pk;
  mostrar('p-vazio');atualizar();
 }
 function mostrarErro(t){const e=$('dlg-erro');e.textContent=t;e.hidden=false;}

 // ---- times do top 100
 function carregarTime(lado,indice){
  const j=adversarios?.jogadores?.[indice];if(!j)return;
  if(lados[lado].pecas.length)guardarDesfazer(`${lado?'Time adversário':'Seu time'} trocado pelo time do ${j.nick}.`);
  lados[lado].pecas=j.time.slice(0,MAX_TIME).map(pk=>({pk:doTop(pk,j.nick),cand:null,casa:null}));
  lados[lado].jogador=j.nick;if(fichaAberta()&&ficha.lado===lado){ficha=null;mostrar('p-vazio');}atualizar();
 }

 // ---- endereço: o confronto inteiro depois do "#"
 function decPk(s){
  const c=String(s||'').split('-');if(c.length<9)return null;
  const n=x=>Number(x),ivs=c[5].split('_').map(Number),ref=c[6].split('_').map(Number);
  const pk={especie:n(c[0]),nivel:n(c[1]),potencia:n(c[2]),qualidade:n(c[3]),shiny:c[4]==='1',ivs,refino:ref,zmove:/^[A-Z]{3,10}$/.test(c[7])?c[7]:null,fisico:c[8]==='1',dono:c.slice(9).join('-').slice(0,40)||null};
  const ok=central.species.has(pk.especie)&&Number.isInteger(pk.nivel)&&pk.nivel>=1&&pk.nivel<=9999&&pk.potencia>=1&&pk.potencia<=5&&pk.qualidade>=.8&&pk.qualidade<=1.8&&ivs.length===6&&ivs.every(v=>Number.isInteger(v)&&v>=1&&v<=32)&&ref.length===6&&ref.every(v=>Number.isInteger(v)&&v>=0&&v<=9999);
  return ok?pk:null;
 }
 const codLado=l=>l.pecas.map(p=>[p.casa??'',codPk(p.pk),p.cand?codPk(p.cand):''].join('~')).join('!');
 function decLado(s){return String(s||'').split('!').filter(Boolean).slice(0,MAX_TIME).map(t=>{const [c,a,b]=t.split('~'),pk=decPk(a);if(!pk)return null;const casa=c===''?null:Number(c);return {pk,cand:b?decPk(b):null,casa:Number.isInteger(casa)&&casa>=0&&casa<30?casa:null};}).filter(Boolean);}
 function gravarEndereco(){
  const p=new URLSearchParams();if(lados[0].pecas.length)p.set('a',codLado(lados[0]));if(lados[1].pecas.length)p.set('b',codLado(lados[1]));if(lados[1].jogador)p.set('j',lados[1].jogador);
  try{history.replaceState(null,'',location.pathname+location.search+(p.toString()?'#'+p.toString():''));}catch{}
 }
 function lerEndereco(){
  const p=new URLSearchParams(location.hash.slice(1));
  lados[0].pecas=decLado(p.get('a'));lados[1].pecas=decLado(p.get('b'));lados[1].jogador=(p.get('j')||'').slice(0,40)||null;
  // Só uma casa com Candidato, nenhum Candidato no adversário e nenhuma casa repetida no mesmo lado.
  let comCand=false;for(const x of lados[0].pecas){if(x.cand&&comCand)x.cand=null;if(x.cand)comCand=true;}
  for(const x of lados[1].pecas)x.cand=null;
  for(const l of lados){const usadas=new Set();for(const x of l.pecas){if(x.casa!=null&&usadas.has(x.casa))x.casa=null;if(x.casa!=null)usadas.add(x.casa);}}
 }

 // ---- simular
 const pronto=()=>[0,1].every(l=>lados[l].pecas.length&&lados[l].pecas.every(p=>p.casa!=null));
 function praLuta(pk,casa){
  const e=especie(pk),nv=nivelPvp(pk.nivel);
  return {nome:e.n,especie:e.id,casa,alcance:T.alcance(e.b),nivel:nv,nivelReal:pk.nivel,stats:statsDe(pk,nv),ivSpeed:pk.ivs[5],baseSpeed:e.b[5],tipos:e.t,golpes:e.m||[],zmove:pk.zmove,fisico:pk.fisico};
 }
 function fimDaSimulacao(){$('prog').hidden=true;$('cancelar').hidden=true;$('simular').disabled=!pronto();}
 function simular(){
  if(!pronto())return;
  const timeB=lados[1].pecas.map(p=>praLuta(p.pk,p.casa)),cand=lados[0].pecas.findIndex(p=>p.cand);
  const versoes=cand<0?[{rotulo:'Seu time',troca:null}]:[{rotulo:nomeDe(lados[0].pecas[cand].pk),troca:'pk'},{rotulo:nomeDe(lados[0].pecas[cand].cand),troca:'cand'}];
  const times=versoes.map(v=>lados[0].pecas.map((p,i)=>i===cand&&v.troca==='cand'?p.cand:p.pk));
  const confrontos=versoes.map((v,k)=>({rotulo:v.rotulo,a:times[k].map((pk,i)=>praLuta(pk,lados[0].pecas[i].casa)),b:timeB}));
  if(!worker){worker=new Worker('../js/luta-worker.js');worker.onerror=()=>{fimDaSimulacao();avisoSim('A simulação falhou. Tente de novo.');worker?.terminate();worker=null;};}
  const id=++simId;worker.onmessage=e=>receber(e.data,id,{versoes,cand,times,adversario:lados[1].pecas.map(p=>p.pk)});
  $('prog').hidden=false;$('prog').value=0;$('cancelar').hidden=false;$('simular').disabled=true;avisoSim(`Simulando ${inteiro.format(LUTAS*confrontos.length)} lutas…`);$('veredito').replaceChildren();
  worker.postMessage({t:'simular',id,n:LUTAS,confrontos});
 }
 function receber(m,id,ctx){
  if(m.id!==id)return;
  if(m.t==='progresso'){$('prog').value=m.total?m.feitas/m.total:0;return;}
  fimDaSimulacao();
  if(m.t==='cancelado'){avisoSim('Simulação cancelada.');return;}
  if(m.t==='fim'){avisoSim('');ultimo={...ctx,resultados:m.resultados,versao:0,aba:0,ordem:'dano'};veredito();}
 }
 // Margem de 95% da % de vitória.
 const margem=(v,n)=>{const p=v/n;return 1.96*Math.sqrt(p*(1-p)/n)*100;};
 function chave(rotulo,opcoes,atual,muda){const sw=el('div','switch');sw.setAttribute('role','group');sw.setAttribute('aria-label',rotulo);
  for(const [v,t] of opcoes){const b=el('button',null,t);b.type='button';b.setAttribute('aria-pressed',String(v===atual));b.addEventListener('click',()=>muda(v));sw.append(b);}return sw;}
 function veredito(){
  const k=guardarFoco(),{resultados,cand}=ultimo,box=$('veredito');box.replaceChildren();
  resultados.forEach(r=>{
   const v=el('div','veredito'),p=r.vitoriasA/r.lutas*100;
   v.append(el('b',null,cand<0?'Seu time':`Com ${r.rotulo}`),el('span','vpct',`venceu ${pct.format(p)}% ± ${pct.format(margem(r.vitoriasA,r.lutas))}%`));
   v.append(el('span','muted small',`${inteiro.format(r.lutas)} lutas · ${inteiro.format(Math.round(r.duracaoMedia))} s em média · sobra ${pct.format(r.hpSobraA*100)}% do HP quando vence`));
   box.append(v);
  });
  box.append(painelPokemon());
  if(cand>=0){const a=ultimo.times[0][cand],b=ultimo.times[1][cand],d=el('details','glossary');d.append(el('summary',null,`${nomeDe(a)} × ${nomeDe(b)}, stat a stat`),tabelaStats(a,b));box.append(d);}
  voltarFoco(k);
 }
 // Números por Pokémon (média das lutas), como o painel do fim da partida no jogo.
 function painelPokemon(){
  const box=el('div','porpk'),r=ultimo.resultados[ultimo.versao];
  if(ultimo.resultados.length>1)box.append(chave('Versão do time',ultimo.resultados.map((x,k)=>[k,`Com ${x.rotulo}`]),ultimo.versao,v=>{ultimo.versao=v;veredito();}));
  const barra=el('div','porpkbar');
  barra.append(chave('Lado',[[0,'Seu time'],[1,'Adversário']],ultimo.aba,v=>{ultimo.aba=v;veredito();}),chave('Ordenar por',[['dano','Dano'],['recebido','Recebido'],['abates','Abates']],ultimo.ordem,v=>{ultimo.ordem=v;veredito();}));
  box.append(barra);
  const lado=ultimo.aba===0?r.porPokemon.a:r.porPokemon.b,pks=ultimo.aba===0?ultimo.times[ultimo.versao]:ultimo.adversario;
  const totDano=lado.reduce((s,x)=>s+x.dano,0)||1,totRec=lado.reduce((s,x)=>s+x.recebido,0)||1;
  const linhas=lado.map((x,i)=>({...x,pk:pks[i]})).sort((a,b)=>b[ultimo.ordem]-a[ultimo.ordem]);
  for(const x of linhas){
   const card=el('div','pkcard'),cab=el('div','pkcab');cab.append(sprite(x.pk));
   const nome=el('div','pknome'),titulo=el('b',null,nomeDe(x.pk));if(x.pk.shiny)titulo.append(el('span','addon shiny','shiny'));
   nome.append(titulo,el('span','muted small',`Nv ${inteiro.format(x.pk.nivel)} · caiu em ${pct.format(x.caiu*100)}% das lutas`));cab.append(nome);
   if(x.tipoRecebido){const w=el('span','pktipo');w.append(el('span','muted small',`levou ${pct.format(x.tipoRecebido.pct*100)}% do dano de`),tipoTag(x.tipoRecebido.tipo));cab.append(w);}
   cab.append(el('span','pkabates',`${decimal.format(x.abates)} abates`));card.append(cab);
   const linha=(rot,v,tot,cls)=>{const l=el('div','pklinha'),f=el('span',`pkfill ${cls}`),trilho=el('span','pktrilho');f.style.width=`${Math.round(v/tot*100)}%`;trilho.append(f);l.append(el('span',`pkval ${cls}`,`${rot} ${compacto.format(v)}`),trilho,el('span','muted small',`${pct.format(v/tot*100)}%`));return l;};
   card.append(linha('Dano',x.dano,totDano,'dano'),linha('Recebido',x.recebido,totRec,'rec'));box.append(card);
  }
  box.append(el('p','muted small','Médias por luta. A barra é a fatia de cada um no total do time.'));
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
 function timesDoTop(){return topCache??=(adversarios?.jogadores||[]).map(j=>j.time.map(pk=>praLuta(doTop(pk,j.nick),null)));}
 function secao(box,titulo,texto,aberta=true){const d=el('details','fsec');d.open=fraqAberta.get(titulo)??aberta;d.addEventListener('toggle',()=>fraqAberta.set(titulo,d.open));d.append(el('summary',null,titulo));if(texto)d.append(el('p','muted small',texto));box.append(d);return d;}
 function desenharFraquezas(){
  const box=$('fraq');if(box.hidden)return;const k=guardarFoco();box.replaceChildren();
  box.append(chave('Contra quem',[['adv','Este adversário'],['top','Top 100'],['sim','Na simulação']],fraqModo,v=>{fraqModo=v;desenharFraquezas();}));
  const fim=()=>voltarFoco(k);
  if(fraqModo==='sim'){box.append(el('p','muted','Aguardando o motor de luta ser conferido: aqui vai aparecer o dano que o seu time realmente recebeu de cada tipo nas lutas simuladas.'));return fim();}
  if(!lados[0].pecas.length){box.append(el('p','muted','Monte o seu time para ver as fraquezas dele.'));return fim();}
  const cand=lados[0].pecas.findIndex(p=>p.cand);
  if(cand>=0)box.append(chave('Versão do time',[[0,`Com ${nomeDe(lados[0].pecas[cand].pk)}`],[1,`Com ${nomeDe(lados[0].pecas[cand].cand)}`]],fraqVersao,v=>{fraqVersao=v;desenharFraquezas();}));else fraqVersao=0;
  const meu=lados[0].pecas.map((p,i)=>praLuta(i===cand&&fraqVersao===1?p.cand:p.pk,p.casa));
  let advTime=null,P;
  if(fraqModo==='adv'){if(!lados[1].pecas.length){box.append(el('p','muted','Escolha o adversário para ver as fraquezas contra ele, ou veja contra o Top 100.'));return fim();}advTime=lados[1].pecas.map(p=>praLuta(p.pk,p.casa));P=F.pressao(advTime);}
  else{const tops=timesDoTop();if(!tops.length){box.append(el('p','muted','Times do top 100 indisponíveis agora.'));return fim();}P=F.pressaoMedia(tops);}
  // 1. Fraquezas
  const s1=secao(box,'Fraquezas',fraqModo==='adv'?`Contra o time ${lados[1].jogador?`do ${lados[1].jogador}`:'adversário'}: quanto do dano dele vem de cada tipo, e quem do seu time sofre.`:'Contra a média dos times do top 100.');
  for(const c of F.fraquezas(meu,P).slice(0,8)){
   const row=el('div','frow'),cab=el('div','fcab');cab.append(tipoTag(c.tipo),el('b',null,`${pct.format(c.pct*100)}%`));
   const bar=el('span','pktrilho'),fill=el('span','pkfill fbar');fill.style.width=`${Math.round(c.pct*100)}%`;bar.append(fill);cab.append(bar);
   cab.append(el('span',c.fracos?'fruim':'muted small',`${c.fracos}/${meu.length} fracos${c.duplos?` (${c.duplos} ×5,5)`:''}`));row.append(cab);
   const det=[];if(c.resistem)det.push(`${c.resistem} resistem`);if(c.imunes)det.push(`${c.imunes} imune${c.imunes>1?'s':''}`);
   if(c.maior&&fraqModo==='adv')det.push(`maior fonte: ${golpePt(c.maior.nome)} do ${c.maior.de} (${pct.format(c.maior.p/P.total*100)}% do total)`);
   if(det.length)row.append(el('div','muted small',det.join(' · ')));
   const quem=c.quem.filter(q=>q.d!=='imune'&&q.d>=1);if(quem.length)row.append(el('div','small fruim',`Fracos: ${quem.map(q=>`${q.nome} ${degrau(q.d)}`).join(', ')}`));
   const prot=el('div','fprot');prot.append(el('span','muted small','Protegem: '));for(const t of c.protegem.slice(0,7))prot.append(tipoTag(t));row.append(prot);
   s1.append(row);
  }
  // 2. Físico × especial
  const fis=P.fisico/(P.total||1),s2=secao(box,'Físico × especial',`O dano ${fraqModo==='adv'?'dele':'do top 100'} é ${pct.format(fis*100)}% físico (ATK) e ${pct.format((1-fis)*100)}% especial (SP.ATK).`);
  const fe=el('div','febar'),ff=el('span','feF'),fsp=el('span','feE');ff.style.width=`${Math.round(fis*100)}%`;fsp.style.width=`${Math.round((1-fis)*100)}%`;fe.append(ff,fsp);s2.append(fe);
  const advs=fraqModo==='adv'?[advTime]:timesDoTop();
  const res=meu.map(p=>{const lista=advs.map(t=>F.resistencia([p],t)[0]);return {...lista[0],vida:lista.reduce((s,x)=>s+x.vida,0)/lista.length};});
  const minV=Math.min(...res.map(r=>r.vida));
  const t=el('table','cmp fetab'),th=el('thead'),hr=el('tr'),tb=el('tbody');for(const x of ['','Físico','Especial','Aguenta*']){const c=el('th',null,x);c.scope='col';hr.append(c);}th.append(hr);t.append(th,tb);
  for(const r of res){const tr=el('tr'),nome=el('td');nome.append(el('div',null,r.nome));if(r.pior){const pior=el('div','fpior');pior.append(el('span','muted small','pior contra '),tipoTag(r.pior.tipo),el('span','muted small',r.pior.fisico?' físico':' especial'));nome.append(pior);}
   tr.append(nome,el('td',null,compacto.format(r.hpDef)),el('td',null,compacto.format(r.hpSpDef)),el('td',r.vida===minV?'fruim':null,`${decimal.format(r.vida)} s`));tb.append(tr);}
  const w=el('div','cmpscroll');w.append(t);s2.append(w,el('p','muted small','Físico = HP × DEF; Especial = HP × SP.DEF (quanto maior, mais aguenta). * Segundos que ele aguenta se o time adversário inteiro batesse só nele, com os golpes que tem.'));
  // 3. Cobertura
  const s3=secao(box,'Cobertura',fraqModo==='adv'?'Os seus golpes contra cada Pokémon dele.':'Os seus golpes contra os Pokémon do top 100.');
  if(fraqModo==='adv'){const cov=F.cobertura(meu,advTime),comSE=cov.filter(c=>c.melhor?.d>=1).length;s3.append(el('p',null,`${comSE} de ${cov.length} com resposta super efetiva.`));
   for(const c of cov){const l=el('div','fcov');l.append(el('b',null,c.nome));for(const tp of c.tipos)l.append(tipoTag(tp));
    l.append(el('span',c.melhor?.d>=1?'fbom small':'muted small',c.melhor?` ${c.melhor.d>=1?'tem':'não tem'} super efetivo · melhor: ${golpePt(c.melhor.golpe)} (${c.melhor.de}) ×${decimal.format(F.MULT[c.melhor.d])}`:' sem golpe'));s3.append(l);}}
  else{const todos=timesDoTop().flat(),cov=F.cobertura(meu,todos);s3.append(el('p',null,`${pct.format(cov.filter(c=>c.melhor?.d>=1).length/(cov.length||1)*100)}% dos ${inteiro.format(cov.length)} Pokémon do top 100 levam golpe super efetivo do seu time.`));}
  // 4. Mapa dos 18 tipos
  const s4=secao(box,'Mapa dos 18 tipos','Golpe recebido × quantos do seu time são fracos, resistem ou são imunes.',false);
  const t4=el('table','cmp fmapa'),h4=el('thead'),r4=el('tr'),b4=el('tbody');for(const x of ['Golpe','Fracos','Resistem','Imunes']){const c=el('th',null,x);c.scope='col';r4.append(c);}h4.append(r4);t4.append(h4,b4);
  for(const c of F.mapa(meu)){const tr=el('tr'),td=el('td');td.append(tipoTag(c.tipo));tr.append(td,el('td',c.fracos?'fruim':'muted',`${c.fracos}/${meu.length}`),el('td',null,String(c.resistem)),el('td',null,String(c.imunes)));b4.append(tr);}
  s4.append(t4);
  box.append(el('p','muted small',`Estimativa pelos golpes de cada espécie numa luta de ${F.D} s, com a tabela de tipos do PokeIdle (×2,5 e ×5,5; imunidade só faz o golpe não ser usado). Não considera quem bate em quem nem as casas; isso fica para a simulação.`));
  fim();
 }

 function atualizar(){
  desenhar();gravarEndereco();desenharFraquezas();$('simular').disabled=!pronto();
  avisoSim(pronto()?'':lados[0].pecas.length&&lados[1].pecas.length?'Posicione todos os Pokémon dos dois lados para simular.':'Monte os dois times para simular.');
 }
 async function carregarAdversarios(){
  try{const r=await fetch('adversarios.json',{cache:'no-cache'});if(!r.ok)throw Error(r.status);adversarios=await r.json();}catch{adversarios=null;$('advinfo').textContent='Times do top 100 indisponíveis agora; dá para colar fichas.';return;}
  for(const id of ['advjog','meunick'])for(const [i,j] of adversarios.jogadores.entries()){const o=el('option',null,`${j.posicao}º ${j.nick}`);o.value=String(i);$(id).append(o);}
  $('advinfo').textContent=`Top ${adversarios.jogadores.length} do Ranqueado da semana, lido em ${new Date(adversarios.lidoEm).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}.`;
  if(lados[1].jogador){const i=adversarios.jogadores.findIndex(j=>j.nick===lados[1].jogador);if(i>=0)$('advjog').value=String(i);}
  desenharFraquezas();
 }
 function start(){
  central=PokeIdleCentral.create(window);lerEndereco();
  $('advjog').addEventListener('change',e=>{if(e.target.value!=='')carregarTime(1,Number(e.target.value));});
  $('meunick').addEventListener('change',e=>{if(e.target.value!=='')carregarTime(0,Number(e.target.value));e.target.value='';});
  $('addA').addEventListener('click',e=>{if(lados[0].pecas.length>=MAX_TIME)aviso('O time já tem 5 Pokémon. Tire um para adicionar outro.');else abrirDialogo({tipo:'novo',lado:0,casa:null},e.currentTarget);});
  $('autoA').addEventListener('click',()=>automatica(0));$('autoB').addEventListener('click',()=>automatica(1));
  $('simular').addEventListener('click',simular);
  $('cancelar').addEventListener('click',()=>worker?.postMessage({t:'cancelar',id:simId}));
  $('tabuleiro').addEventListener('keydown',teclasTabuleiro);
  $('dlg-fechar').addEventListener('click',()=>mostrar('p-vazio'));$('ficha-fechar').addEventListener('click',()=>{ficha=null;mostrar('p-vazio');});
  $('desfazer-botao').addEventListener('click',()=>{if(!desfazerEstado)return;const s=JSON.parse(desfazerEstado);lados[0].pecas=s[0].pecas;lados[0].jogador=s[0].jogador;lados[1].pecas=s[1].pecas;lados[1].jogador=s[1].jogador;desfazerEstado=null;$('desfazer').hidden=true;ficha=null;mostrar('p-vazio');atualizar();});
  for(const [aba,mostra] of [['aba-sim','cmp-sim'],['aba-fraq','fraq']])$(aba).addEventListener('click',()=>{for(const [a,m] of [['aba-sim','cmp-sim'],['aba-fraq','fraq']]){$(a).setAttribute('aria-pressed',String(a===aba));$(m).hidden=m!==mostra;}desenharFraquezas();});
  $('dlg-modo-lista').addEventListener('click',()=>modo('lista'));$('dlg-modo-ficha').addEventListener('click',()=>modo('ficha'));
  $('dlg-busca').addEventListener('input',listar);$('dlg-ok').addEventListener('click',confirmar);$('dlg-sel').addEventListener('dblclick',confirmar);
  for(const id of ['f-especie','f-nivel','f-qualidade','f-potencia','f-shiny','f-zmove','f-fisico'])$(id).addEventListener('change',lerCamposFicha);
  $('ficha-titular').addEventListener('click',()=>abrirFicha(ficha.lado,ficha.i,'pk'));$('ficha-cand').addEventListener('click',()=>abrirFicha(ficha.lado,ficha.i,'cand'));
  $('f-usar').addEventListener('click',()=>{const r=daFicha($('f-texto').value);if(r.erro){$('f-erro').textContent=r.erro;$('f-erro').hidden=false;return;}
   $('f-erro').hidden=true;ficha.rascunho=r.pk;ficha.base=r.pk.especie;$('f-colar').open=false;preencherFicha();});
  // Esc: cancela o arrasto ou fecha o painel, devolvendo o foco para quem o abriu.
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(arrasto){cancelarArrasto();return;}if(!$('dlg').hidden||fichaAberta()){ficha=null;mostrar('p-vazio');}});
  atualizar();carregarAdversarios();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
