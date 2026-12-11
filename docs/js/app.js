// Página do Precificador: lê precos.json, a ficha colada e os Adicionais marcados, e mostra o preço.
// Todo texto da ficha entra na página só por textContent.
(function(){
 'use strict';
 const P=window.PokeIdlePvePricing,$=id=>document.getElementById(id);
 const SPRITES='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 // Formatadores criados uma vez (07/12/2026): toLocaleString monta um formatador novo a cada chamada, e o gráfico de vendas
 // formata milhares de números e datas a cada troca no Simular (era a maior parte do travamento). O texto é o mesmo.
 const NUM=new Intl.NumberFormat('pt-BR'),DATA=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 const gems=n=>NUM.format(Math.round(n));
 // Data inválida: o formatador lança erro; toLocaleString escrevia "Invalid Date" (revisão de 07/12/2026).
 const when=at=>{const d=new Date(at);return Number.isNaN(d.getTime())?'Invalid Date':DATA.format(d);};
 let central=null,rows=null,precos=null;

 // Aviso de entrada (02/12/2026): janela sobre a página escurecida, na primeira visita; fechar (Entendi, Esc ou clique
 // fora) grava a marca neste navegador. Trocar o "v1" da chave faz o aviso voltar para todos (use quando o texto mudar).
 const BOAS_VINDAS_KEY='precificador-boasvindas-v1';
 (()=>{const box=$('boasvindas'),ok=$('boasvindas-ok');if(!box||!ok||typeof box.showModal!=='function')return;
  let visto=false;try{visto=localStorage.getItem(BOAS_VINDAS_KEY)==='1';}catch{}
  if(visto)return;
  box.addEventListener('close',()=>{try{localStorage.setItem(BOAS_VINDAS_KEY,'1');}catch{}document.documentElement.classList.remove('travado');});
  ok.addEventListener('click',()=>box.close());
  // Clique no fundo escuro (cai no próprio dialog, fora do retângulo do conteúdo), só com o botão esquerdo.
  box.addEventListener('click',e=>{if(e.target!==box||e.button!==0)return;const r=box.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close();});
  document.documentElement.classList.add('travado');box.showModal();})();

 // Sprite da PokeAPI; se falhar, um marcador "?" fica no lugar e um clique tenta de novo.
 function sprite(speciesId,shiny,small){
  const id=central.spriteId(speciesId),img=el('img','sprite'+(small?' small':''));img.alt='';img.loading='lazy';
  const missing=()=>{const mark=el('button','nosprite'+(small?' small':''),'?');mark.type='button';mark.title='Imagem indisponível · clique para tentar de novo';mark.setAttribute('aria-label',mark.title);
   mark.onclick=()=>{if(id){img.src=`${SPRITES}${shiny?'shiny/':''}${id}.png?${Date.now()}`;mark.replaceWith(img);}};img.replaceWith(mark);};
  // Antes do "?" (que ainda deixa tentar com um clique), duas tentativas automáticas com espera: a PokeAPI às vezes falha (02/12/2026).
  let tentativas=0;img.onerror=()=>{if(id&&tentativas<2){const n=++tentativas;setTimeout(()=>{img.src=`${SPRITES}${shiny?'shiny/':''}${id}.png?r=${n}`;},n*1500);return;}missing();};
  if(id)img.src=`${SPRITES}${shiny?'shiny/':''}${id}.png`;else queueMicrotask(missing);
  return img;
 }
 const TIPO_PT={NORMAL:'NORMAL',FIRE:'FOGO',WATER:'ÁGUA',ELECTRIC:'ELÉTRICO',GRASS:'PLANTA',ICE:'GELO',FIGHTING:'LUTADOR',POISON:'VENENO',GROUND:'TERRA',FLYING:'VOADOR',PSYCHIC:'PSÍQUICO',BUG:'INSETO',ROCK:'PEDRA',GHOST:'FANTASMA',DRAGON:'DRAGÃO',DARK:'SOMBRIO',STEEL:'AÇO',FAIRY:'FADA'};
 // Tipos em português, como no Comparador (01/12/2026); a classe continua pelo nome do jogo (type-ROCK).
 function types(list){const box=el('div','types');for(const t of list||[]){const type=String(t).toUpperCase();box.append(el('span','type type-'+type.replace(/[^A-Z]/g,''),TIPO_PT[type]||type));}return box;}
 // Etiquetas do que entrou no preço (shiny e Adicionais marcados), para não esquecer de conferir ao trocar de Pokémon.
 function tags(r){
  const box=el('div','tags');
  for(const p of r.parts)box.append(el('span','addon',p.label));
  return box;
 }
 // No celular o resultado fica abaixo do formulário: rola até ele se estiver fora da tela.
 // Nova estrutura (revisão de 30/11/2026): o resultado só aparece depois de precificar; com um preço na tela, a ficha vira uma
 // barra fina no topo (o nome do Pokémon e "Trocar ficha") e o preço fica ao lado do mercado da cadeia.
 function compact(name){const on=name!=null;$('form').classList.toggle('compact',on);$('form').querySelector('.fichabar').hidden=!on;if(on)$('fichanome').textContent=name;}
 // A troca acontece na hora e cada bloco anima a partir de onde estava (FLIP, Web Animations): a ficha muda de tamanho até a
 // barra, o mercado desliza para o lugar novo e o que aparece entra com um fade. Curto, só posição, tamanho e opacidade, e sem
 // depender do ajuste de animações do sistema (pedido do dono). Sem element.animate, muda direto.
 const EASE='cubic-bezier(.2,0,0,1)',BLOCOS=['form','resultcard','mercado','charts'];
 const visivel=e=>e&&!e.hidden&&e.getClientRects().length>0;
 function transicao(fn){
  const antes=new Map(BLOCOS.map(id=>[id,visivel($(id))?$(id).getBoundingClientRect():null]));
  // Clique rápido no meio de outra troca: a animação anterior é cancelada antes de medir o destino (senão ele sai com o
  // tamanho no meio da animação e o bloco pula no fim).
  if(Element.prototype.getAnimations)for(const id of BLOCOS)for(const x of [$(id),...$(id).children])for(const an of x.getAnimations())an.cancel();
  fn();
  if(!Element.prototype.animate)return Promise.resolve();
  for(const id of BLOCOS){
   const e=$(id),a=antes.get(id);if(!visivel(e))continue;const b=e.getBoundingClientRect();
   if(!a){e.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:280,easing:EASE});continue;}
   const dx=a.left-b.left,dy=a.top-b.top,mudou=Math.abs(a.width-b.width)>2||Math.abs(a.height-b.height)>2;
   if(mudou)e.animate([{width:a.width+'px',height:a.height+'px',overflow:'hidden'},{width:b.width+'px',height:b.height+'px',overflow:'hidden'}],{duration:320,easing:EASE});
   if(Math.abs(dx)>1||Math.abs(dy)>1)e.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:320,easing:EASE,composite:'add'});
   if(mudou)for(const c of e.children)c.animate([{opacity:0},{opacity:1}],{duration:200,delay:60,easing:EASE,fill:'backwards'});
  }
  return Promise.resolve();
 }
 function show(nodes,below=[],extras=[]){const box=$('result'),wide=$('charts');$('resultcard').hidden=false;$('layout').classList.add('hasresult');box.replaceChildren(el('h2','sr','Preço em Gemas'),...nodes);
  $('extras').replaceChildren(...extras);
  wide.replaceChildren(...below);wide.hidden=!below.length;encaixar();
}
 // No celular o resultado fica abaixo: rola até ele se estiver fora da tela (depois de a ficha virar barra ou não).
 const revelar=()=>{const box=$('resultcard');if(box.getBoundingClientRect().top>innerHeight*.6)box.scrollIntoView({block:'start'});};
 // Erro da ficha (revisão de 02/12/2026): a mensagem fica embaixo da caixa da ficha, ligada a ela (aria-invalid e
 // aria-describedby), e o cartão do preço some, em vez de uma caixa vermelha longe da ficha.
 function error(text){
  $('resultcard').hidden=true;$('charts').hidden=true;$('layout').classList.remove('hasresult');$('extras').replaceChildren();
  compact(null);try{window.PokeIdleMercado?.cadeia(null);}catch(e){}
  const m=$('fichaerro'),f=$('ficha');m.textContent=text;m.hidden=false;f.setAttribute('aria-invalid','true');f.setAttribute('aria-describedby','fichaerro');$('aviso').textContent=text;
 }
 function semErro(){$('fichaerro').hidden=true;$('ficha').removeAttribute('aria-invalid');$('ficha').removeAttribute('aria-describedby');}

 // Dispersão das vendas reais da cadeia evolutiva deste Pokémon (mesmo shiny, 30 dias): preço sem os Adicionais (escala log, no eixo vertical) ×
 // Poder (PvE, o que o cálculo compara: IV, qualidade e potência, no Nv 100, escala log) ou × Nota da Calculadora (0 a 10
 // dentro da espécie, escala linear), no eixo horizontal, escolhido no seletor. As linhas cruzam neste Pokémon: Preço justo e o valor dele.
 // Faixa verde = a faixa de preço (metade central das vendas parecidas). Nada projetado: só o que vendeu.
 // SEM filtro de nível (decisão de 03/11/2026): entram vendas de todos os níveis da cadeia evolutiva; o eixo é o PvE ou a nota.
 const SVG='http://www.w3.org/2000/svg',MIN_GEMS=2,MAX_LEVEL=10000;
 const svg=(tag,attrs,text)=>{const e=document.createElementNS(SVG,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text!=null)e.textContent=text;return e;};
 // Legenda de cores acima de um gráfico: [classe da amostra, texto].
 const chartKey=items=>{const list=el('ul','legend chartkey');for(const [cls,text]of items){const item=el('li');item.append(el('i','swatch '+cls),text);list.append(item);}return list;};
 const NOTA2=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 const METRICS={
  nota:{button:'Por nota',axis:'Nota (0 a 10)',mine:'a Nota deste Pokémon',near:'Nota parecida',of:x=>x.nota,from:3.5,fmt:v=>NOTA2.format(v),up:'nota maior',down:'nota menor',more:'com nota maior',less:'com nota menor'},
  pve:{button:'Por PvE',axis:'PvE',mine:'o PvE deste Pokémon',near:'PvE parecido',of:x=>x.pve,from:0,fmt:v=>gems(v),up:'mais forte',down:'mais fraco',more:'mais fortes',less:'mais fracas'}};
 // Gráfico abre em "Por nota" (04/11/2026); sem Nota na ficha, em "Por poder".
 let chartMode='nota',grouped=false;
 function scatter(r,all,m,lo,hi,grouped){
  const mine=m.of(r),known=all.filter(x=>Number.isFinite(m.of(x))),sales=known.filter(x=>m.of(x)>=m.from),hidden=known.length-sales.length;
  if(sales.length<3)return [el('p','small muted',`Poucas vendas ${chainOf(r).of}${r.shiny?' shiny':''} com ${m.axis.toLowerCase()} para mostrar num gráfico.`)];
  // Eixos (invertidos em 05/11/2026): o eixo vertical fica colado à esquerda, em 0 (Poder) ou 3,5 (Nota): vendas com nota abaixo de
  // 3,5 ficam fora (contadas no texto); vai até a venda mais alta; o eixo horizontal passa no meio, no Preço justo
  // (preço em escala log, mesma distância dos dois lados). A linha amarela tracejada é a Nota ou o Poder deste Pokémon (conforme o eixo), onde cair.
  const prices=sales.map(x=>x.base),lb=Math.log(r.base),devs=prices.map(v=>Math.abs(Math.log(v)-lb)).sort((a,b)=>a-b),dp=1.06*Math.max(.1,devs[Math.floor((devs.length-1)*.98)]||0,Math.abs(Math.log(lo)-lb),Math.abs(Math.log(hi)-lb));
  // O eixo do preço cobre 98% das vendas (centrado no Preço justo): as mais extremas ficam na borda, em círculo vazado.
  const outside=prices.filter(v=>Math.abs(Math.log(v)-lb)>dp).length;
  const vals=[...sales.map(m.of),mine],c0=Math.min(m.from,mine),top=Math.max(...vals),p0=Math.min(lb,Math.max(Math.log(MIN_GEMS),lb-dp)),p1=lb+dp,v0=c0,v1=top+(top-c0)*.06||c0+1;
  // No celular o desenho é mais estreito (revisão visual de 30/11/2026): o SVG encolhe menos e o texto fica legível.
  const W=innerWidth<600?380:560,H=320,L=72,R=W-8,T=24,B=276,X=v=>L+(v-v0)/(v1-v0)*(R-L),Y=v=>B-(Math.min(p1,Math.max(p0,Math.log(v)))-p0)/(p1-p0)*(B-T);
  const chart=svg('svg',{viewBox:`0 0 ${W} ${H}`,class:'scatter'+(sales.length>150?' dense':''),role:'img'}),cx=X(mine),cy=Y(r.base);
  const yh=Math.max(T,Y(hi)),yl=Math.min(B,Y(lo));
  chart.append(svg('rect',{class:'band',x:L,y:yh,width:R-L,height:Math.max(1,yl-yh)}),svg('rect',{class:'frame',x:L,y:T,width:R-L,height:B-T}));
  chart.append(svg('line',{class:'axisline',x1:L,x2:R,y1:cy,y2:cy}));
  // "Agrupar": grade de 24 × 14 quadrados; a cor fica mais forte com mais vendas no quadrado (raiz da contagem) e a
  // cor é verde quando o meio do quadrado está dentro da faixa de preço. Cada quadrado resume as suas vendas.
  if(grouped){const CW=(R-L)/24,CH=(B-T)/14,cells=new Map();
   for(const s of sales){const i=Math.min(23,Math.max(0,Math.floor((X(m.of(s))-L)/CW))),j=Math.min(13,Math.max(0,Math.floor((B-Y(s.base))/CH))),k=i+':'+j;
    if(!cells.has(k))cells.set(k,{i,j,list:[]});cells.get(k).list.push(s);}
   const most=Math.max(...[...cells.values()].map(c=>c.list.length)),mid=a=>{const v=[...a].sort((x,y)=>x-y);return v[v.length>>1];};
   for(const c of cells.values()){const n=c.list.length,ps=c.list.map(s=>s.base),vs=c.list.map(m.of),price=Math.exp(p0+(c.j+.5)*CH/(B-T)*(p1-p0));
    const cell=svg('rect',{class:'cell'+(price>=lo&&price<=hi?' in':''),x:L+c.i*CW+.5,y:B-(c.j+1)*CH+.5,width:CW-1,height:CH-1,rx:1.5,'fill-opacity':(.2+.8*Math.sqrt(n/most)).toFixed(2)});
    cell.append(svg('title',{},`${n} ${n===1?'venda':'vendas'} · ${gems(Math.min(...ps))} a ${gems(Math.max(...ps))} Gemas (mediana ${gems(mid(ps))}) · ${m.axis} ${m.fmt(Math.min(...vs))} a ${m.fmt(Math.max(...vs))}`));chart.append(cell);}}
  else for(const s of [...sales].sort((a,b)=>a.at-b.at)){const dot=svg('circle',{class:'sale'+(s.base>=lo&&s.base<=hi?' in':'')+(Math.abs(Math.log(s.base)-lb)>dp?' over':''),cx:X(m.of(s)),cy:Y(s.base),r:4});
   dot.append(svg('title',{},`${s.name}: ${gems(s.base)} Gemas sem Adicionais · PvE ${gems(s.pve)}${Number.isFinite(s.nota)?' · nota '+METRICS.nota.fmt(s.nota):''} · Nv ${gems(s.level)} · ${when(s.at)}`));chart.append(dot);}
  // Por cima dos pontos: tracejado amarelo = o valor deste Pokémon; o ponto amarelo fica no Preço justo dele.
  chart.append(svg('line',{class:'mine',x1:cx,x2:cx,y1:T,y2:B}));
  const me=svg('circle',{class:'me',cx,cy,r:6});me.append(svg('title',{},`Este Pokémon: ${m.axis} ${m.fmt(mine)} · Preço justo ${gems(r.base)} Gemas`));chart.append(me);
  // Rótulos: preço à esquerda (Preço justo em duas linhas, no meio); embaixo, as pontas do eixo somem se encostarem no valor amarelo.
  const under=B+16,tw=t=>t.length*6.6,mineText=m.fmt(mine),lowText=m.fmt(v0),highText=m.fmt(v1);
  chart.append(svg('text',{class:'axis',x:L-6,y:T+10,'text-anchor':'end'},gems(Math.exp(p1))),svg('text',{class:'axis',x:L-6,y:B,'text-anchor':'end'},gems(Math.exp(p0))),
   svg('text',{class:'fairlabel',x:L-6,y:cy-2,'text-anchor':'end'},'Preço justo'),svg('text',{class:'fairlabel',x:L-6,y:cy+12,'text-anchor':'end'},gems(r.base)),
   svg('text',{class:'minelabel',x:Math.min(W-tw(mineText)/2,cx),y:under,'text-anchor':'middle'},mineText),
   svg('text',{class:'axisname',x:(L+R)/2,y:H-6,'text-anchor':'middle'},m.axis+' →'),
   svg('text',{class:'axisname',x:L,y:12},'↑ Preço (Gemas, sem Adicionais)'));
  if(cx-L>=tw(lowText)+tw(mineText)/2+6)chart.append(svg('text',{class:'axis',x:L,y:under},lowText));
  if(R-cx>=tw(highText)+tw(mineText)/2+6)chart.append(svg('text',{class:'axis',x:R,y:under,'text-anchor':'end'},highText));
  const above=sales.filter(s=>m.of(s)>mine),cheapAbove=above.filter(s=>s.base<r.base).length,below=sales.filter(s=>m.of(s)<mine),dearBelow=below.filter(s=>s.base>r.base).length;
  chart.setAttribute('aria-label',`${sales.length} vendas ${chainOf(r).of}${r.shiny?' shiny':''} por preço e ${m.axis}; ${above.length} ${m.more} que este, ${cheapAbove} delas mais baratas que o Preço justo`);
  return [chartKey([['dot-mine','Este Pokémon'],['line-fair','Preço justo'],['in','Faixa de preço']]),chart];
 }
 function familyChart(r){
  const all=rows.filter(x=>x.family===r.familyId&&x.shiny===r.shiny);
  if(all.length<3)return null;
  const addons=r.median-r.base,lo=Math.max(MIN_GEMS,r.low-addons),hi=Math.max(lo,r.high-addons);
  const box=el('div','chartbody'),bar=el('div','switch');bar.setAttribute('role','group');bar.setAttribute('aria-label','Eixo horizontal do gráfico');
  const buttons={},group=el('button','toggle','Agrupar');group.type='button';group.title='Juntar as vendas em quadrados: a cor mostra quantas há em cada um';
  group.addEventListener('click',()=>{grouped=!grouped;draw(chartMode);});
  const draw=mode=>{chartMode=mode;for(const [k,b]of Object.entries(buttons))b.setAttribute('aria-pressed',String(k===mode));group.setAttribute("aria-pressed",String(grouped));box.replaceChildren(...scatter(r,all,METRICS[mode],lo,hi,grouped));};
  for(const [k,m]of Object.entries(METRICS)){const b=el('button',null,m.button);b.type='button';
   if(k==='nota'&&!Number.isFinite(r.nota)){b.disabled=true;b.title='A ficha colada não tem a Nota da Calculadora';}
   b.addEventListener('click',()=>draw(k));buttons[k]=b;bar.append(b);}
  // Eixo e agrupamento são escolhas diferentes: um separador vertical entre eles (04/11/2026).
  const tools=el("div","charttools");tools.append(bar,el('span','tooldiv'),group);
  draw(chartMode==='nota'&&!Number.isFinite(r.nota)?'pve':chartMode);
  const noNota=Number.isFinite(r.nota)?[]:[el('p','small muted','"Por nota" desligado: a ficha colada não tem a linha "Nota da Calculadora".')];
  // A barra (Por nota | Por poder | Agrupar) vai no cabeçalho do gráfico, ao lado do título (render).
  return [tools,box,...noNota];
 }
 // Teste contra vendas passadas (precos.json → teste): onde o preço pago caiu em relação à faixa, em todas as espécies.
 const pct=x=>Math.round(x*100);
 function generic(t,heading){
  const bands=[['out',t.abaixo,'abaixo da faixa'],['in',t.dentroDaFaixa,'dentro da faixa'],['out',t.acima,'acima da faixa']];
  const stack=el('div','stack');stack.setAttribute('role','img');stack.setAttribute('aria-label','Onde o preço pago caiu: '+bands.map(([,x,label])=>`${pct(x)}% ${label}`).join(', '));
  const legend=el('ul','legend');
  for(const [cls,x,label]of bands){const seg=el('div','seg '+cls);seg.style.flexGrow=String(x);seg.title=`${pct(x)}% das vendas ${label}`;stack.append(seg);
   const li=el('li');li.append(el('i','swatch '+cls),el('b',null,pct(x)+'%'),' '+label);legend.append(li);}
  return [el(heading,null,'Onde o preço pago caiu (teste com todas as espécies)'),stack,legend];
 }
 // Auditoria (fechada), em camadas para o jogador comum: um resumo de 4 linhas, "Como calculamos" e "Quão bem isso
 // funcionou" (os dois fechados). Os números vêm do resultado e de precos.json (teste e confianca).
 const listText=x=>x.length>1?`${x.slice(0,-1).join(', ')} e ${x.at(-1)}`:x[0];
 // A cadeia sempre leva o nome do Pokémon da ficha, mas reúne todas as formas: as vendas são agrupadas sob a última evolução.
 let parents=null;
 const depth=id=>{if(!parents){parents=new Map();for(const [i,e]of central.species)for(const k of e.evo||[])if(!parents.has(k))parents.set(k,i);}let d=0;while(parents.has(id)&&d<9){id=parents.get(id);d++;}return d;};
 const megaBaseOf=id=>{const e=central.species.get(id),b=e?.megaBase??(id>=3000&&id<4000&&/^Mega /i.test(e?.n||'')?id-3000:null);return central.species.has(b)?b:null;};
 function chainOf(r){
  const sold=rows.filter(x=>x.family===r.familyId&&x.shiny===r.shiny),e=central.species.get(r.speciesId),isMega=megaBaseOf(r.speciesId)!=null;
  depth(r.speciesId);
  const hasChain=isMega||central.megas.has(r.speciesId)||parents.has(r.speciesId)||(e?.evo||[]).some(id=>central.species.has(id));
  const byId=new Map();for(const x of sold)if(!byId.has(x.speciesId))byId.set(x.speciesId,x);
  const forms=[...byId.values()].sort((a,b)=>Number(a.mega)-Number(b.mega)||depth(a.speciesId)-depth(b.speciesId)||a.name.localeCompare(b.name)).map(x=>x.name);
  const kind=r.shiny?'shiny':'não shiny',of=hasChain?`da cadeia de ${r.family||r.name}`:`de ${r.name}`;
  const branch=!isMega&&central.finals(r.speciesId,false).length>1;
  const formsText=!hasChain?`Contam as vendas de ${r.name}.`:!forms.length?`A cadeia de ${r.name} não teve vendas ${kind} nos últimos 30 dias.`:`A cadeia de ${r.name} reúne vendas ${kind} de ${listText(forms)}.${sold.some(x=>x.mega)?' Nas vendas de Mega, o valor da pedra é descontado antes da comparação.':''}`;
  const power=isMega?`O PvE é calculado como ${r.family}, sem a Mega, no Nv 100. O valor da Mega é somado no fim, como um Adicional.`
   :branch?`O PvE é calculado como ${r.family}, a evolução mais forte para esta ficha, no Nv 100, e a cadeia fica só com as vendas ligadas a ${r.family}.`
   :r.name!==r.family?`O PvE é calculado como ${r.family}, a última evolução, no Nv 100.`:'O PvE é calculado no Nv 100.';
  const notaMix=forms.length>1?' A Nota de cada venda é a da forma vendida, e a mesma ficha pode ter Nota maior depois de evoluir.':'';
  return {hasChain,of,forms,formsText,powerText:`${power} A Nota e o nível são os da ficha.${notaMix}`,notaMix};
 }
 const li=text=>el('li',null,text);
 function confidence(t,r){
  const details=el('details');details.append(el('summary',null,'Como o preço e a confiança são calculados?'));
  const ch=chainOf(r),share=Math.round((r.weight||0)*100),c=r.confidence,u=r.uncertain||{},story=r.available?priceStory(r):null;
  const para=(lead,text)=>{const p=el('p');p.append(el('b',null,lead+' '),text);return p;};
  details.append(
   para(`Preço justo: ${gems(r.median)} Gemas.`,`É o valor do meio das vendas parecidas, ajustadas para a ficha deste Pokémon, com os Adicionais somados.${story?' '+story:''} A faixa de preço, os dois valores nas pontas da barra, é a metade central dessas vendas.${t?.dentroDaFaixa?` No teste com vendas novas, ${pct(t.dentroDaFaixa)}% saíram dentro da faixa: o número é outro porque ali conta o que aconteceu depois, não as vendas usadas no cálculo.`:''}`),
   para('Quais vendas contam?',`${ch.formsText} Só entram os últimos 30 dias, e shiny só se compara com shiny. Pesam mais as vendas de PvE, Nota e nível parecidos e as mais recentes. Com poucas vendas parecidas ${ch.of}, entram outras espécies, com bem menos peso: primeiro as com os mesmos dois tipos, depois com um tipo em comum, depois todas.`),
   para('PvE, Nota e nível.',ch.powerText),
   para('Peso neste preço.',`${share}% do cálculo vem das ${gems(r.familyCount)} vendas ${ch.of}; os outros ${100-share}% vêm das demais vendas. É o peso no cálculo, não a quantidade de vendas.`));
  if(c)details.append(c.few?para('Confiança baixa.',`Há poucas vendas parecidas ${ch.of} para medir quantas vezes o motor acertou. Use o preço só como referência.`):c.grupo?para(`Confiança ${c.percent}%.`,`Há poucas vendas Mega parecidas ${ch.of} para medir o acerto nesta família. O número é o acerto do motor na última semana nas Megas do mesmo grupo: o Preço justo deve acertar (ficar a até 25% do valor pago) cerca de ${c.percent} em cada 100 vezes.`):para(`Confiança ${c.percent}%.`,`Pelas vendas parecidas ${ch.of} dos últimos 30 dias e pelo acerto do motor na última semana em vendas do mesmo grupo, o Preço justo deve acertar (ficar a até 25% do valor pago) cerca de ${c.percent} em cada 100 vezes.`));
  // Parte técnica, no mesmo dropdown.
  const how=[el('h4',null,'Detalhes técnicos'),
   para('Pesos.','Uma venda de duas semanas atrás vale metade de uma de hoje. Uma venda com PvE 19% diferente, ou com Nota 0,35 diferente, também vale metade.'),
   para('Referência do mercado.','Todas as vendas do mesmo tipo (shiny ou não) formam uma curva de quanto o mercado paga por PvE, Nota e nível. A Nota é a que mais pesa; o nível quase não muda o preço até o Nv 100 e sobe depois. De cada venda entra só o quanto ela saiu acima ou abaixo dessa curva, e não o preço: é assim que outra espécie ajuda sem copiar o preço dela.'),
   // Correção do grupo da ficha (shiny ou não, desde 18/11/2026); precos.json antigo traz só a única.
   ...((cb=>cb?[para('Correção.',`Nas vendas ${r.shiny?'shiny':'não shiny'} dos últimos ${precos.correcao.dias} dias, o cálculo saía em média ${pct(Math.abs(Math.exp(cb)-1))}% ${cb>0?'acima':'abaixo'} do valor pago. Esse desvio já vem descontado dos três números.`)]:[])(r.correcao??precos.correcao?.bias)),
   para('Adicionais.','Cada um conta 10 unidades do item (fragmentos de Z-Move ou AoE, pedras Mega) pela mediana do menor anúncio do dia. O valor sai de cada venda antes da comparação e volta no fim, pelo preço de hoje.'),
   para('Adicional incerto.',`O jogo mostra o AoE e o Z-Move de hoje, não os da venda. Na dúvida, o valor deles não é descontado, para o cálculo errar para cima.${u.family?` Aqui, ${gems(u.family)} das ${gems(r.familyCount)} vendas ${ch.of} estão nesse caso.`:''}`),
   para('Refino.','Os Pokémon são comparados sem refino: uma venda refinada conta como se não tivesse refino.')];
  how.push(para('De onde vem a confiança?',`Cada venda passada foi precificada só com as vendas anteriores a ela. A Confiança é a porcentagem dessas vendas, da mesma cadeia e com o mesmo shiny, em que o Preço justo ficou a até 25% do valor pago. Pesam mais as vendas mais parecidas e mais recentes, como no preço, e o resultado sai de 10 em 10. Com menos de ${precos.confianca?.minVendas??5} vendas equivalentes, ela não é medida.`));
  details.append(...how);
  const proof=[];
  if(t?.precificadas){
   const times=t.erroMediano.toLocaleString('pt-BR',{maximumFractionDigits:1}),list=el('ul');
   list.append(li(`${pct(t.dentroDaFaixa)}% saíram dentro da faixa de preço.`),li(`${pct(t.ate25)}% saíram a até 25% do Preço justo (mais ou menos 1 em cada ${Math.round(1/t.ate25)}).`),
    li(`Em metade das vendas, o preço pago ficou a até ${times} vez do Preço justo, para mais ou para menos.`),
    li(Math.abs(t.vies)<.01?'Em geral, o Preço justo ficou alinhado ao valor pago (já com a correção).':t.vies>0?`Em geral, o Preço justo ficou ${pct(t.vies)}% acima do valor pago.`:`Em geral, o Preço justo ficou ${pct(-t.vies)}% abaixo do valor pago.`));
   proof.push(el('p',null,`Calculamos o preço de ${gems(t.vendas)} vendas reais, cada uma usando só as vendas que aconteceram antes dela, como se fosse a primeira vez:`),list,...generic(t,'h5'),
    el('p',null,'O que isso quer dizer: o mercado é feito por jogadores e varia muito; dois Pokémon quase iguais podem sair por preços bem diferentes no mesmo dia. Use a faixa de preço, não só o número do meio.'));
  }
  const cal=precos.confianca,rows=(cal?.conferencia?.faixas||[]).filter(f=>f.vendas>=30);
  if(rows.length){
   const mine=c&&rows.find(f=>f.confianca===c.percent);
   proof.push(el('h5',null,'A confiança acerta?'),el('p',null,`Comparamos o que a Confiança dizia, em cada venda, com o que aconteceu nos ${cal.conferencia.dias} últimos dias.${mine?` Quando dizemos ${mine.confianca}%, na prática ${pct(mine.acerto)}% das vendas ficaram a até 25% do Preço justo.`:''}`));
   const tb=el('table'),head=el('tr'),body=el('tbody');tb.append(el('thead'),body);tb.tHead.append(head);
   for(const h of ['Confiança dita','Vendas','Saíram a até 25%'])head.append(el('th',null,h));
   for(const f of rows){const tr=el('tr');tr.append(el('td',null,f.confianca+'%'),el('td',null,gems(f.vendas)),el('td',null,pct(f.acerto)+'%'));body.append(tr);}
   const wrap=el('div','tablewrap');wrap.append(tb);proof.push(wrap,el('p','small muted','Faixas com menos de 30 vendas ficam de fora (amostra pequena).'));
  }
  proof.push(el('p','small muted',`Vendas lidas em ${when(Date.parse(precos.geradoEm))}.`));
  details.append(...proof);
  return details;
 }

 // Vendas da cadeia evolutiva que mais pesaram no preço (até 30), com a Proximidade de cada uma (nível, Poder, Nota, data e Mega; 100% = idêntica
 // e vendida hoje). Abre pela Proximidade,
 // com 10 linhas e "Mostrar mais". Ordenação pelo cabeçalho: 1º clique do maior para o menor, 2º inverte.
 const share=x=>!Number.isFinite(x)?'–':x>=.001?(x*100).toLocaleString('pt-BR',{maximumFractionDigits:x>=.1?0:1})+'%':'< 0,1%';
 // Tempo até vender de cada venda (30/11/2026), em duas colunas: "À venda por" é da criação do anúncio vendido até a venda
 // (precos.json, esperaTotal, com as mudanças de preço dentro dele; anúncio tirado e feito de novo conta do novo); "Último
 // preço" é do último preço do anúncio até a venda (espera). Sem dado: vendas de antes de 25/11 ou anúncios que o Coletor não
 // viu.
 // Até 90 min em minutos; depois horas (uma casa abaixo de 10 h) e dias, sem ",0".
 const dec=x=>x.toFixed(1).replace(/\.0$/,'').replace('.',',');
 const espera=m=>m==null?'–':m<90?`${Math.max(1,m)} min`:m<48*60?`${m<600?dec(m/60):Math.round(m/60)} h`:`${dec(m/1440)} dias`;
 const plural=(n,um,varios)=>`${n} ${n===1?um:varios}`;
 // Sem tempo total, diz o porquê: venda de antes do registro dos anúncios ou anúncio não visto.
 let registroDesde=Infinity;
 function totalCell(c){
  // Último preço conhecido mas início antes do registro: o total é pelo menos o último preço.
  if(c.esperaTotal==null)return c.espera!=null?el('td',null,'≥ '+espera(c.espera)):el('td','muted',c.at<registroDesde?'sem registro':'não visto');
  const td=el('td',null,espera(c.esperaTotal));
  if(c.edicoes>0)td.title=plural(c.edicoes,'mudança de preço','mudanças de preço')+' neste anúncio';
  return td;
 }
 let esperaDe=null;
 function salesTable(comps,showForm,labelId){
  if(!esperaDe){esperaDe=new Map();for(const x of rows){if(x.espera!=null&&x.at<registroDesde)registroDesde=x.at;const k=x.at+'|'+x.price+'|'+x.speciesId;esperaDe.set(k,esperaDe.has(k)?null:{espera:x.espera??null,esperaTotal:x.esperaTotal??null,edicoes:x.edicoes??null,primeiroPreco:x.primeiroPreco??null});}}
  comps=comps.map(c=>({...c,espera:null,esperaTotal:null,edicoes:null,primeiroPreco:null,...esperaDe.get(c.at+'|'+c.price+'|'+c.speciesId)}));
  const cols=[{key:'closeness',label:'Parecida com a sua'},{key:'price',label:'Gemas'},{key:'level',label:'Nível'},{key:'nota',label:'Nota'},{key:'pve',label:'PvE'},{key:'at',label:'Data'},{key:'esperaTotal',label:'À venda por'},{key:'espera',label:'Último preço'}];
  showForm=showForm&&new Set(comps.map(c=>c.name)).size>1;
  let sort={key:'closeness',dir:'desc'},open=false;const FIRST=10,abre=dadosDaVenda(showForm);
  const table=el('table','sales'),head=el('tr'),body=el('tbody'),more=el('button','toggle');table.append(el('thead'),body);table.tHead.append(head);more.type='button';
  more.addEventListener('click',()=>{open=!open;draw();});
  function draw(){
   // A coluna Observação só aparece quando alguma venda da lista completa tem observação: assim ela não some ao ordenar.
   const sign=sort.dir==='asc'?1:-1,list=[...comps].sort((a,b)=>{const x=a[sort.key],y=b[sort.key];return (x==null||y==null?(x==null)-(y==null):(x-y)*sign)||b.at-a.at;}),hasObs=comps.some(c=>c.uncertain||c.zmove||c.aoe),obsHead=el('th','obs','Observação');obsHead.scope='col';
   const formHead=el('th','name','Forma');formHead.scope='col';
   head.replaceChildren(...(showForm?[formHead]:[]),...cols.map(c=>{const th=el('th');th.scope='col';const b=el('button',null,c.label);b.type='button';if(sort.key===c.key){const arrow=el('span',null,sort.dir==='asc'?' ↑':' ↓');arrow.setAttribute('aria-hidden','true');b.append(arrow);}
    if(sort.key===c.key)th.setAttribute('aria-sort',sort.dir==='asc'?'ascending':'descending');
    if(c.key==='price')th.title='Valor pago na venda, com os Adicionais dela (pelo preço daquele dia)';
    if(c.key==='pve')th.title='PvE sem Adicionais, no Nv 100 e na última evolução. Por isso costuma ser diferente do Poder que a ficha mostra, calculado no nível e na forma atuais.';
    if(c.key==='esperaTotal')th.title='Tempo da criação do anúncio até a venda, contando as mudanças de preço dentro dele (um anúncio tirado e feito de novo conta do novo). Só existe para vendas a partir de 25/11, quando os anúncios passaram a ser registrados.';
    if(c.key==='espera')th.title='Tempo do último preço do anúncio até a venda. Muito menor que "À venda por" quer dizer que o preço mudou pouco antes de vender, o que pode ser venda combinada.';
    if(c.key==='closeness')th.title='O quanto esta venda se parece com o seu Pokémon em nível, PvE, Nota, data e por ser Mega ou não (100% = idêntica e vendida hoje). Não olha o preço pago.';
    b.onclick=()=>{sort=sort.key===c.key?{key:c.key,dir:sort.dir==='asc'?'desc':'asc'}:{key:c.key,dir:'desc'};draw();};th.append(b);return th;}),...(hasObs?[obsHead]:[]));
   body.replaceChildren(...list.slice(0,open?list.length:FIRST).map(c=>{
    const tr=el('tr'),price=el('td','paid',gems(c.price));
    // A linha abre os dados da venda (mouse, toque, Enter ou Espaço). Arrastar para selecionar texto não abre.
    if(abre){tr.className='abre';tr.tabIndex=0;tr.setAttribute('aria-haspopup','dialog');
     tr.addEventListener('click',e=>{if(!String(getSelection()))abre(c,tr,e.pointerType==='touch');});
     tr.addEventListener('keydown',e=>{if(e.target!==tr||(e.key!=='Enter'&&e.key!==' '))return;e.preventDefault();abre(c,tr,false);});}
    // Observação numa coluna própria: Z-Move e AoE da venda e o Adicional incerto (o refino é explicado na auditoria, não aqui).
    const obs=el('td','obs'),marks=[],late='O jogo mostra o AoE e o Z-Move que o Pokémon tem hoje: esta venda foi lida depois e eles podem ter sido aplicados pelo comprador';
    for(const [on,label]of [[c.zmove,'Z-Move'],[c.aoe,'AoE']])if(on){const m=el('span',c.uncertain?'warn':null,label+(c.uncertain?' (incerto)':''));m.title=c.uncertain?late:'A venda tinha este Adicional; o valor dele já está somado em Gemas';marks.push(m);}
    if(c.uncertain&&!c.zmove&&!c.aoe){const m=el('span','warn','Adicional incerto');m.title='A cotação dos Adicionais desta venda é de outro dia';marks.push(m);}
    marks.forEach((m,i)=>{if(i)obs.append(' · ');obs.append(m);});
    if(showForm)tr.append(el('td','name',c.name));
    tr.append(el('td',null,share(c.closeness)),price,el('td',null,gems(c.level)),el('td',null,Number.isFinite(c.nota)?METRICS.nota.fmt(c.nota):'–'),el('td',null,Number.isFinite(c.pve)?gems(c.pve):'–'),el('td',null,when(c.at)),totalCell(c),el('td',null,espera(c.espera)));if(hasObs)tr.append(obs);return tr;}));
   more.hidden=list.length<=FIRST;more.setAttribute('aria-expanded',String(open));more.textContent=open?'Mostrar menos':`Mostrar mais (${list.length-FIRST})`;
  }
  if(labelId)table.setAttribute('aria-labelledby',labelId);
  // O que cada coluna quer dizer, visível também no celular (o title dos cabeçalhos só aparece com mouse).
  const help=el('details','sub colhelp'),items=el('ul','summary small');help.append(el('summary',null,'O que significa cada coluna'),items);
  for(const [t,d] of [['Parecida com a sua','o quanto a venda se parece com o seu Pokémon em nível, PvE, Nota, data e por ser Mega ou não (100% = idêntica e vendida hoje). Não olha o preço pago.'],
   ['Gemas','valor pago, com os Adicionais da venda (pelo preço daquele dia).'],
   ['PvE','sem Adicionais, no Nv 100 e na última evolução; por isso difere do Poder da ficha.'],
   ['À venda por','da criação do anúncio até a venda, contando as mudanças de preço dentro dele. Se o vendedor tirou o anúncio e anunciou de novo, conta do anúncio novo. Registrado desde 25/11: antes disso aparece "sem registro"; "≥" quando o 1º anúncio é de antes do registro; "não visto" é anúncio que não chegou a ser lido.'],
   ['Último preço','do último preço do anúncio até a venda. Bem menor que "À venda por" quer dizer que o preço mudou pouco antes de vender, o que pode ser venda combinada.'],
   ['Observação','Z-Move e AoE que a venda tinha (já somados em Gemas). "Incerto": a venda foi lida depois e eles podem ter sido aplicados pelo comprador, ou a cotação dos Adicionais é de outro dia.']]){
   const li=el('li');li.append(el('b',null,t+': '),d);items.append(li);}
  draw();const wrap=el('div','tablewrap');wrap.append(table);const box=el('div'),hist=anunciosDasVendas(comps,showForm);box.append(wrap,more,...(hist?[hist]:[]),help);return box;
 }
 // Dados de uma venda (04/12/2026, pedido do usuário): clicar numa linha da tabela abre uma tela com o que a linha já diz e
 // a história do anúncio daquela venda, quando registrada (abertura, trocas de preço, diferença, tempos). Um diálogo por
 // tabela, preenchido a cada abertura; ao fechar, o foco volta para a linha.
 function dadosDaVenda(showForm){
  if(typeof HTMLDialogElement!=='function')return null;
  let dialog=null,title,corpo,linha=null;
  return (c,tr,toque)=>{
   if(!dialog){dialog=el('dialog','news venda');dialog.tabIndex=-1;const head=el('div','newshead'),close=el('button','newsclose','Fechar');close.type='button';title=el('h2');corpo=el('div');
    title.id='venda-titulo-'+Math.random().toString(36).slice(2);dialog.setAttribute('aria-labelledby',title.id);head.append(title,close);dialog.append(head,corpo);
    close.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('click',e=>{if(e.target!==dialog||e.button!==0)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});
    dialog.addEventListener('close',()=>{document.documentElement.classList.remove('travado');if(linha?.isConnected)linha.focus();});document.body.append(dialog);}
   linha=tr;title.textContent=showForm?'Venda de '+c.name:'Dados da venda';
   const lista=pares=>{const dl=el('dl','vdados');for(const [t,d,cls] of pares)dl.append(el('dt',null,t),el('dd',cls||null,d));return dl;};
   const obs=[c.zmove&&'Z-Move',c.aoe&&'AoE'].filter(Boolean).join(' · ')+(c.uncertain?(c.zmove||c.aoe?' (incerto)':'Adicional incerto'):'');
   const partes=[lista([['Gemas pagas',gems(c.price),'paid'],['Vendido em',when(c.at)],['Nível',gems(c.level)],['Nota',Number.isFinite(c.nota)?METRICS.nota.fmt(c.nota):'–'],['PvE',Number.isFinite(c.pve)?gems(c.pve):'–'],
    ['Parecida com a sua',share(c.closeness)],...(obs?[['Observação',obs,c.uncertain?'warn':null]]:[])]),el('h3',null,'Anúncio')];
   if(c.esperaTotal==null&&c.espera==null)partes.push(el('p','muted small',c.at<registroDesde?'Venda de antes do registro dos anúncios (25/11).':'O anúncio desta venda não chegou a ser lido.'));
   else{const ab=c.esperaTotal!=null?when(c.at-c.esperaTotal*60000):null,d=c.primeiroPreco>0?c.price/c.primeiroPreco-1:null,pares=[];
    if(c.primeiroPreco>0&&ab){pares.push(['Abriu por',gems(c.primeiroPreco)],['Anunciado em',ab]);}else if(ab)pares.push(['Anunciado em',ab]);
    if(c.edicoes!=null)pares.push(['Trocas de preço',c.edicoes?String(c.edicoes):'nenhuma']);
    if(d!=null)pares.push(['Diferença até a venda',Math.abs(d)<.005?'igual':(d>0?'+':'−')+Math.round(Math.abs(d)*100)+'%']);
    pares.push(['À venda por',c.esperaTotal!=null?espera(c.esperaTotal):'≥ '+espera(c.espera)],['No último preço',espera(c.espera)]);partes.push(lista(pares));
    if(c.esperaTotal==null)partes.push(el('p','muted small','Abertura do anúncio não registrada: o tempo à venda é pelo menos este.'));
    else if(!(c.primeiroPreco>0))partes.push(el('p','muted small','Preço de abertura só para anúncios desde 30/11.'));}
   corpo.replaceChildren(...partes);
   document.documentElement.classList.add('travado');dialog.showModal();if(toque)dialog.focus();};
 }
 // Anúncios destas vendas (04/12/2026, pedido do usuário): tela à parte com a história do anúncio de cada venda parecida:
 // preço e data de abertura, quantas trocas de preço, preço e data da venda. Só vendas com o anúncio registrado desde a
 // abertura (precos.json: primeiroPreco, esperaTotal, edicoes; anúncios desde 30/11). Sem nenhuma, o botão não aparece.
 function anunciosDasVendas(comps,showForm){
  const list=comps.filter(c=>c.primeiroPreco>0&&c.esperaTotal!=null&&c.edicoes!=null).sort((a,b)=>b.at-a.at);if(!list.length||typeof HTMLDialogElement!=='function')return null;
  const btn=el('button','toggle',`Anúncios destas vendas (${list.length})`);btn.type='button';btn.setAttribute('aria-haspopup','dialog');
  let dialog=null;
  btn.addEventListener('click',()=>{
   if(!dialog){dialog=el('dialog','news anuncios');const head=el('div','newshead'),title=el('h2',null,'Anúncios destas vendas'),close=el('button','newsclose','Fechar');close.type='button';
    title.id='anuncios-titulo-'+Math.random().toString(36).slice(2);dialog.setAttribute('aria-labelledby',title.id);head.append(title,close);
    const table=el('table','sales'),tr=el('tr'),body=el('tbody');table.append(el('thead'),body);table.tHead.append(tr);
    for(const [t,cls] of [...(showForm?[['Forma','name']]:[]),['1º preço'],['Trocas'],['Vendeu por'],['Diferença'],['Anunciado em'],['Vendido em']]){const th=el('th',cls||null,t);th.scope='col';tr.append(th);}
    for(const c of list){const row=el('tr'),d=c.price/c.primeiroPreco-1,dif=el('td',null,Math.abs(d)<.005?'igual':(d>0?'+':'−')+Math.round(Math.abs(d)*100)+'%');
     if(showForm)row.append(el('td','name',c.name));
     row.append(el('td',null,gems(c.primeiroPreco)),el('td',null,c.edicoes?String(c.edicoes):'nenhuma'),el('td','paid',gems(c.price)),dif,el('td',null,when(c.at-c.esperaTotal*60000)),el('td',null,when(c.at)));body.append(row);}
    const wrap=el('div','tablewrap');wrap.append(table);
    dialog.append(head,el('p','muted small','Cada linha é o anúncio de uma venda parecida: por quanto abriu, quantas vezes o preço foi trocado e por quanto vendeu. Só anúncios registrados desde a abertura (a partir de 30/11).'),wrap);
    close.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('click',e=>{if(e.target!==dialog||e.button!==0)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});
    dialog.addEventListener('close',()=>{document.documentElement.classList.remove('travado');btn.focus();});document.body.append(dialog);}
   document.documentElement.classList.add('travado');dialog.showModal();});
  return btn;
 }

 // Números da ficha ao lado da sprite, os mesmos dos tooltips do gráfico e da tabela de vendas.
 function sheetStats(r){const box=el('div','sheetstats small'),item=(label,value,title)=>{const s=el('span');if(label)s.append(el('i',null,label+' '));s.append(el('b',null,value));if(title)s.title=title;box.append(s);};
  if(Number.isFinite(r.nota))item('Nota',METRICS.nota.fmt(r.nota));if(Number.isFinite(r.pve))item('Poder no PvE',gems(r.pve),'Sem Adicionais, no Nv 100 e na última evolução');
  if(Number.isInteger(r.potencia))item('','P'+r.potencia,'Potência');if(Number.isFinite(r.quality))item('Qualidade',r.quality.toLocaleString('pt-BR',{maximumFractionDigits:2}));if(r.ivSum)item('IV',String(r.ivSum));
  return box;}
 // Preço por nível (04/11/2026): a mesma ficha em outros níveis (priceSheet.byLevel), para o usuário ver quanto ganha
 // upando antes de vender. Nível em escala log; faixa de preço em volta da linha; o ponto amarelo é o nível atual.
 function levelChart(r){
  // Só o Pokémon (sem Adicionais): é a parte que muda ao upar; os Adicionais somam o mesmo em qualquer nível.
  const add=r.median-r.base,pts=(r.byLevel||[]).map(p=>({...p,low:Math.max(MIN_GEMS,p.low-add),median:Math.max(MIN_GEMS,p.median-add),high:Math.max(MIN_GEMS,p.high-add)}));if(pts.length<3)return [];
  // Mesmo tamanho e margens do gráfico de vendas ao lado (scatter), para os quadros ficarem alinhados.
  const W=innerWidth<600?380:560,H=320,L=72,R=W-8,T=24,B=276,lx0=Math.log(pts[0].level),lx1=Math.log(pts.at(-1).level),top=Math.max(...pts.map(p=>p.high))*1.05;
  const X=lv=>L+(Math.log(lv)-lx0)/(lx1-lx0||1)*(R-L),Y=v=>B-v/top*(B-T);
  const chart=svg('svg',{viewBox:`0 0 ${W} ${H}`,class:'scatter levels',role:'img'});
  chart.append(svg('rect',{class:'frame',x:L,y:T,width:R-L,height:B-T}));
  chart.append(svg('polygon',{class:'band',points:[...pts.map(p=>`${X(p.level)},${Y(p.high)}`),...[...pts].reverse().map(p=>`${X(p.level)},${Y(p.low)}`)].join(' ')}));
  chart.append(svg('polyline',{class:'line',points:pts.map(p=>`${X(p.level)},${Y(p.median)}`).join(' ')}));
  const now=pts.find(p=>p.current),drop=pts.find(p=>p.drop);
  chart.setAttribute('aria-label',`Preço do Pokémon sem Adicionais por nível, do Nv ${gems(pts[0].level)} ao Nv ${gems(pts.at(-1).level)}. No Nv ${gems(now.level)}: ${gems(now.median)} Gemas.`);
  // Rótulos do eixo sem sobrepor (04/11/2026): o nível atual e o da hunt sempre; 100, 1.000 e o último só se couberem.
  // Largura estimada pelo número de letras (12 px); perto da borda o texto alinha para dentro.
  const placed=[],label=(p,text,cls)=>{const w=text.length*6.6,x=X(p.level),a=x-w/2<L-8?'start':x+w/2>W-2?'end':'middle',x0=a==='start'?x:a==='end'?x-w:x-w/2;
   if(placed.some(([b0,b1])=>x0<b1+6&&x0+w>b0-6))return;placed.push([x0,x0+w]);chart.append(svg('text',{class:cls||'',x,y:B+16,'text-anchor':a},text));};
  for(const p of pts){const dot=svg('circle',{class:p.current?'me':'pt',cx:X(p.level),cy:Y(p.median),r:p.current?6:3.5});dot.append(svg('title',null,`Nv ${gems(p.level)}: Pokémon ${gems(p.median)} Gemas sem Adicionais (${gems(p.low)} a ${gems(p.high)})`));chart.append(dot);
  }
  label(now,'Nv '+gems(now.level),'minelabel');if(drop&&!drop.current)label(drop,`Nv ${gems(drop.level)} (hunt)`);
  for(const lv of [100,1000,pts.at(-1).level,pts[0].level]){const p=pts.find(x=>x.level===lv);if(p&&!p.current&&!p.drop)label(p,gems(lv));}
  chart.append(svg('text',{x:L-6,y:B,'text-anchor':'end'},'0'),svg('text',{x:L-6,y:T+10,'text-anchor':'end'},gems(Math.round(top))));
  chart.append(svg('text',{class:'axisname',x:(L+R)/2,y:H-6,'text-anchor':'middle'},'Nível →'),svg('text',{class:'axisname',x:L,y:12},'↑ Pokémon (Gemas)'));
  return [el('h4',null,'Preço por nível'),chartKey([['dot-mine','Nível atual'],['line-ok','Preço justo'],['in','Faixa de preço']]),chart];
 }
 // "Como chegamos ao preço" (as vendas da cadeia evolutiva que mais pesaram, média ponderada pelo peso em escala log, com o nível e a Nota delas, contra este Pokémon).
 function priceStory(r){
  // A causa só é citada quando a diferença (nível 1,5× ou Nota 0,15) puxa para o mesmo lado do resultado. Peso da cadeia evolutiva
  // e correção do viés ficam na auditoria; o que a coluna Gemas mostra fica no título dela.
  const comps=r.available?(r.comps||[]).filter(x=>x.share>0&&x.base>0):[],W=comps.reduce((t,x)=>t+x.share,0);
  if(W>0){
   const avg=f=>Math.exp(comps.reduce((t,x)=>t+x.share*Math.log(f(x)),0)/W),paid=Math.round(avg(x=>x.base)),lv=Math.round(avg(x=>x.level));
   const nn=comps.filter(x=>Number.isFinite(x.nota)),NW=nn.reduce((t,x)=>t+x.share,0),nota=NW>0?nn.reduce((t,x)=>t+x.share*x.nota,0)/NW:null;
   const mine=Number.isFinite(r.notaPreco)?r.notaPreco:Number.isFinite(r.nota)?r.nota:null,hasNota=nota!=null&&mine!=null;
   const side=r.base>paid*1.05?1:r.base<paid/1.05?-1:0,lvSide=r.level>=lv*1.5?1:r.level<=lv/1.5?-1:0,notaSide=hasNota&&Math.abs(mine-nota)>=.15?Math.sign(mine-nota):0;
   const causes=[...(side&&lvSide===side?[side>0?'nível mais alto':'nível mais baixo']:[]),...(side&&notaSide===side?[side>0?'Nota maior':'Nota menor']:[])];
   const fmt=(l,n)=>`Nv ${gems(l)}${hasNota?` e Nota ${METRICS.nota.fmt(n)}`:''}`;
   const g=n=>`${gems(n)} ${Math.round(n)===1?'Gema':'Gemas'}`,one=comps.length===1;
   // Sem causa citada e preço diferente da média: a diferença vem do Poder e das outras vendas da comparação.
   const link=causes.length?`, ou seja, tem ${causes.join(' e ')}, então estimamos`:side?'; pelo PvE dele e pelas outras vendas da comparação, estimamos':'; estimamos';
   return `${one?`A venda ${chainOf(r).of} mais parecida saiu por`:`As vendas ${chainOf(r).of} mais parecidas saíram, em média, por`} ${g(paid)} (sem Adicionais), com ${fmt(lv,nota)}. Este Pokémon tem ${fmt(r.level,mine)}${link} ${g(r.base)}.`;
  }
  return null;
 }
 function whyList(r){
  const box=el('div','why whybox small');
  if(r.missing?.length){const m=r.missing,list=m.length>1?`${m.slice(0,-1).join(', ')} e ${m.at(-1)}`:m[0];box.append(el('p','warn',`${m.length>1?'Adicionais':'Adicional'} sem cotação: ${list} ${m.length>1?'ficaram':'ficou'} fora do total.`));}
  return box;
 }
 // Chance de vender em 24 h (02/12/2026): precos.json → tempoVenda, refeito a cada exportação com os anúncios guardados (por
 // faixa da razão preço do anúncio ÷ Preço justo, para shiny sem Mega e para Mega shiny, quantos anúncios e quantos venderam em
 // 24 h). Só shiny (03/12/2026): a Mega normal não tem grupo e não mostra o número.
 // O valor de uma razão é interpolado entre os meios das faixas (escala log), só com faixas de 30 anúncios ou mais.
 const MIN_ANUNCIOS=30;
 const grupoVenda=r=>!r.shiny?null:(r.parts||[]).some(p=>p.id===P.MEGA||p.id===P.MEGA_SHINY)?'mega':'shiny';
 function chanceVenda(r,valor){
  const tv=precos?.tempoVenda,g=tv?.grupos?.[grupoVenda(r)];if(!g||!(r.median>0)||!(valor>0))return null;
  const E=tv.faixas,meio=i=>i===0?E[0]*E[0]/E[1]:i===E.length?E.at(-1)*E.at(-1)/E.at(-2):Math.sqrt(E[i-1]*E[i]);
  const pts=g.anuncios.map((n,i)=>n>=MIN_ANUNCIOS?[Math.log(meio(i)),g.venderam[i]/n]:null).filter(Boolean);if(pts.length<2)return null;
  const x=Math.log(valor/r.median);if(x<=pts[0][0])return pts[0][1];if(x>=pts.at(-1)[0])return pts.at(-1)[1];
  for(let i=1;i<pts.length;i++)if(x<=pts[i][0]){const [a,pa]=pts[i-1],[b,pb]=pts[i];return pa+(pb-pa)*(x-a)/(b-a);}
  return null;
 }
 // Régua do preço (02/12/2026, escolhida pelo usuário entre as variações da revisão visual): um eixo só, de uma ponta
 // à outra da faixa de preço (escala log; as pontas mostram só os dois valores, sem nome, decisão de 04/12/2026). A cor do trilho e a escala embaixo dele mostram quantos anúncios a esse preço venderam em 24 h
 // (precos.json → tempoVenda): mais verde, mais venderam; as marcas dizem onde a parte passa por 70%, 60%… A Confiança é o
 // anel ao lado do Preço justo. Sem curva (Pokémon normal), trilho no verde de sempre e sem escala. Sem texto explicativo.
 const pct100=p=>Math.round(p*100)+'%';
 // Balão da barra (04/12/2026): entre os anúncios abertos naquela faixa de preço que venderam (tempoVenda → vendidos,
 // baixaram, horas), quantos baixaram o preço antes e o tempo típico até vender. Só com 10 vendidos ou mais na faixa.
 const MIN_VENDIDOS=10,horasTxt=h=>h<1?'menos de 1 h':h<48?Math.round(h)+' h':Math.round(h/24)+' dias';
 function extrasEm(r,valor){const tv=precos.tempoVenda,g=tv.grupos[grupoVenda(r)];if(!g?.vendidos)return null;
  let i=0;while(i<tv.faixas.length&&valor/r.median>=tv.faixas[i])i++;const n=g.vendidos[i];return n>=MIN_VENDIDOS&&g.horas[i]!=null?{baixaram:g.baixaram[i]/n,horas:g.horas[i]}:null;}
 const chances=r=>{const c={low:chanceVenda(r,r.low),median:chanceVenda(r,r.median),high:chanceVenda(r,r.high)};return c.median==null?null:c;};
 // Cor de um preço: do cinza (menor parte medida do grupo) ao verde (maior), entre as faixas com 30 anúncios ou mais.
 function corEm(r,v){const g=precos.tempoVenda.grupos[grupoVenda(r)],m=g.anuncios.map((n,i)=>n>=MIN_ANUNCIOS?g.venderam[i]/n:null).filter(x=>x!=null);
  const lo=Math.min(...m),hi=Math.max(...m),k=hi>lo?Math.max(0,Math.min(1,(chanceVenda(r,v)-lo)/(hi-lo))):1;return `color-mix(in srgb, var(--ok) ${Math.round(k*100)}%, var(--line))`;}
 // Esconde rótulos da escala que se encostam, na ordem de prioridade (pontas, Preço justo, marcas do meio).
 function semColisao(itens){for(const e of itens)e.hidden=false;const vis=[];
  for(const e of itens){const a=e.getBoundingClientRect();if(vis.some(b=>a.left<b.right+6&&a.right>b.left-6))e.hidden=true;else vis.push(a);}}
 // Balão da barra: preço do ponto, parte de quem abriu nele e vendeu em 24 h e, entre os vendidos da faixa, quantos baixaram o preço e o tempo típico.
 // Mouse, toque e teclado (setas, Home, End; Esc fecha). O leitor de tela recebe o mesmo texto pelo aria-valuetext.
 function balao(r,track,span){
  const pop=el('div','vp-pop'),cur=el('i','vp-cur');pop.hidden=cur.hidden=true;pop.setAttribute('role','tooltip');track.append(cur,pop);
  track.tabIndex=0;track.setAttribute('role','slider');track.setAttribute('aria-valuemin',Math.round(r.low));track.setAttribute('aria-valuemax',Math.round(r.high));
  let k=span>0?Math.log(r.median/r.low)/span:.5;
  const mostra=()=>{const v=r.low*Math.exp(span*k),c=chanceVenda(r,v),x=extrasEm(r,v);pop.replaceChildren();
   const fala=[gems(v)+' Gemas'],linha=(b,t,dito=b)=>{pop.append(el('b',null,b),el('span',null,t));fala.push(dito+' '+t);};
   pop.append(el('strong',null,gems(v)+' Gemas'));if(c!=null)linha(pct100(c),'de quem anunciou a esse preço vendeu em 24 h');
   if(x){linha(pct100(x.baixaram),'baixaram o preço antes de vender');linha(horasTxt(x.horas).replace('menos de','<'),'tempo típico até vender',horasTxt(x.horas));}else{pop.append(el('small',null,'Poucas vendas para medir quantos baixaram o preço e o tempo.'));fala.push('poucas vendas para medir quantos baixaram o preço e o tempo');}
   track.setAttribute('aria-valuenow',Math.round(v));track.setAttribute('aria-valuetext',fala.join(', '));
   pop.hidden=cur.hidden=false;cur.style.left=k*100+'%';
   const w=track.clientWidth,pw=pop.offsetWidth;pop.style.left=Math.min(w-pw/2,Math.max(pw/2,k*w))+'px';};
  const some=()=>{pop.hidden=cur.hidden=true;},de=e=>{const b=track.getBoundingClientRect();k=Math.min(1,Math.max(0,(e.clientX-b.left)/b.width));mostra();};
  track.addEventListener('pointermove',de);track.addEventListener('pointerdown',de);
  track.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch'&&document.activeElement!==track)some();});
  track.addEventListener('focus',()=>{if(track.matches(':focus-visible'))mostra();});track.addEventListener('blur',some);
  track.addEventListener('keydown',e=>{const d={ArrowLeft:-.04,ArrowDown:-.04,ArrowRight:.04,ArrowUp:.04}[e.key];
   if(e.key==='Escape'){some();return;}if(e.key==='Home')k=0;else if(e.key==='End')k=1;else if(d)k=Math.min(1,Math.max(0,k+d));else return;e.preventDefault();mostra();});
 }
 function gauge(r){
  const ch=chances(r),span=Math.log(r.high/r.low),at=v=>span>0?Math.min(100,Math.max(0,Math.log(v/r.low)/span*100)):50;
  const box=el('div','vp'),c=r.confidence;
  // Preço justo grande, com o anel da Confiança ao lado do número (como o "± 3%" do Simulador). A cor do anel segue o nível.
  const main=el('div','vp-main'),num=el('div','vp-num');num.append(el('b',null,gems(r.median)));
  if(c){const nivel=c.few||c.percent<20?'low':c.percent<60?'mid':'high',ring=el('span','vp-ring '+nivel),s=svg('svg',{viewBox:'0 0 20 20',width:20,height:20,'aria-hidden':'true'}),R=7.5,L=2*Math.PI*R;
   s.append(svg('circle',{class:'fundo',cx:10,cy:10,r:R}),svg('circle',{class:'arco',cx:10,cy:10,r:R,'stroke-dasharray':`${L*(c.few?.08:c.percent/100)} ${L}`,transform:'rotate(-90 10 10)'}));
   const t=el('span','vp-ringtxt');t.append(el('small',null,'confiança'),el('b',null,c.few?'baixa':c.percent+'%'));ring.append(s,t);num.append(ring);}
  main.append(el('span','vp-lbl','Preço justo'),num);
  const ends=el('div','vp-ends'),fim=k=>{const d=el('div'),n=el('div','vp-num');n.append(el('b',null,gems(r[k])));d.append(n);return d;};
  // Legenda entre as pontas (04/12/2026): diz o que os dois valores são, sem nome para cada um. O traço liga a frase aos
  // dois preços. No celular some o "parecidas" (CSS). Com pouco espaço saem primeiro os traços (um toco de 8 px parecia
  // hífen) e, se nem assim couber (números de 7 dígitos), a frase. O trilho já diz a faixa ao leitor de tela.
  const meio=el('span','vp-mid'),frase=el('span',null,'metade das vendas');frase.append(el('i',null,' parecidas'));meio.append(frase);meio.setAttribute('aria-hidden','true');
  ends.append(fim('low'),meio,fim('high'));
  new ResizeObserver(()=>{const f=frase.offsetWidth,w=meio.clientWidth;meio.style.visibility=f+16>w?'hidden':'';meio.classList.toggle('curto',f+48>w);}).observe(meio);
  const track=el('div','vp-track'),mark=el('i','vp-mark');mark.style.left=at(r.median)+'%';track.append(mark);track.setAttribute('role','img');
  track.setAttribute('aria-label',`Preço justo ${gems(r.median)} Gemas, entre ${gems(r.low)} e ${gems(r.high)}`+(ch?`. Anúncios a esse preço que venderam em 24 h: ${pct100(ch.low)}, ${pct100(ch.median)} e ${pct100(ch.high)}.`:'.'));
  box.append(main,ends,track);
  // Sem curva (Pokémon normal: o tempo de venda é só de shiny e Mega, decisão de 02/12/2026), o trilho fica no verde do
  // padrão do site, mais forte na marca e apagando nas pontas, sem escala.
  if(!ch)track.style.background=`linear-gradient(90deg, var(--line), var(--ok) ${at(r.median)}%, var(--line))`;
  if(ch){const stops=[];for(let i=0;i<=24;i++)stops.push(`${corEm(r,r.low*Math.exp(span*i/24))} ${(i/24*100).toFixed(1)}%`);
   track.style.background=`linear-gradient(90deg, ${stops.join(', ')})`;
   // Escala: as duas pontas e o Preço justo sempre; entre eles, onde a parte passa por múltiplos de 10% (ou 5, 2, 1% se a faixa for estreita).
   const sc=el('div','vp-scale'),lo=Math.min(ch.low,ch.high),hi=Math.max(ch.low,ch.high);
   const passo=[.1,.05,.02,.01].find(p=>{let n=0;for(let t=Math.ceil(lo/p+1e-9)*p;t<hi-1e-9;t+=p)n++;return n>=2;})||.01;
   const N=240,amostra=[...Array(N+1)].map((_,i)=>[i/N*100,chanceVenda(r,r.low*Math.exp(span*i/N))]);
   const ondeCruza=t=>{for(let i=1;i<=N;i++){const [x0,p0]=amostra[i-1],[x1,p1]=amostra[i];if((p0-t)*(p1-t)<=0&&p0!==p1)return x0+(x1-x0)*(p0-t)/(p0-p1);}return null;};
   const marca=(x,txt,cls)=>{const m=el('span','vp-tick'+(cls?' '+cls:''),txt);m.style.left=x+'%';sc.append(m);return m;};
   const pontas=[marca(0,pct100(ch.low),'ponta ini'),marca(100,pct100(ch.high),'ponta fim')],aqui=marca(at(r.median),pct100(ch.median),'atual'),meio=[];
   const usados=new Set([pct100(ch.low),pct100(ch.high),pct100(ch.median)]);
   for(let t=Math.ceil(lo/passo+1e-9)*passo;t<hi-1e-9;t+=passo){const x=ondeCruza(t);if(x!=null&&x>0&&x<100&&!usados.has(pct100(t)))meio.push(marca(x,pct100(t)));}
   const gv=precos.tempoVenda.grupos[grupoVenda(r)],novo=!!gv.vendidos;
   box.append(sc,el('div','vp-leg',novo?'quem anunciou a esse preço e vendeu em 24 h · percorra a barra para ver mais':'anúncios a esse preço que venderam em 24 h'));
   if(novo)balao(r,track,span);
   new ResizeObserver(()=>semColisao([...pontas,aqui,...meio])).observe(track);}
  // O Preço justo fica centrado sobre a marca sem passar das bordas.
  // O rótulo e o número ficam centrados sobre a marca (o anel da Confiança fica pendurado à direita, fora da conta), sem
  // passar das bordas: na ponta direita, o número recua o bastante para o anel caber.
  // Medido pela régua e pela posição do próprio número: vale com o número no fluxo normal (celular) ou na coluna da direita
  // da grade do cartão (computador), onde ele não passa da borda esquerda da coluna.
  new ResizeObserver(()=>{const t=track.getBoundingClientRect();if(!t.width)return;main.style.left='0px';
   const m=main.getBoundingClientRect(),w=m.width,x0=m.left+w/2,ring=main.querySelector('.vp-ring'),rw=ring?ring.offsetWidth+8:0;
   main.style.left=Math.max(x0+w/2,Math.min(t.right-w/2-rw,t.left+t.width*at(r.median)/100))-x0+'px';}).observe(track);
  return box;
 }
 const dataCurta=d=>{const [a,m,dia]=String(d).split('-');return `${dia}/${m}`;};
 // Ficha no padrão do Simulador (02/12/2026): Nota com a barra de 10 partes ao lado da sprite e os números em caixas, com a
 // faixa do jogo (1 a 5: cinza, verde, azul, roxo, amarelo), pela mesma régua do aviso do bot (fichaDoAviso.cjs).
 const FAIXAS_QUALIDADE=[[0.8,0.9,5],[0.9,1.0,5],[1.0,1.1,34.03846],[1.1,1.2,20],[1.2,1.3,10],[1.3,1.4,10],[1.4,1.5,10],[1.5,1.6,5],[1.7,1.8,0.67308],[1.8,1.8,0.28846]];
 const faixa=(v,cortes)=>cortes.reduce((n,c)=>v>=c?n+1:n,1);
 function percentilQualidade(q){const v=Math.min(1.8,Math.max(0.8,q));let soma=0;
  for(const [min,max,chance] of FAIXAS_QUALIDADE){if(v<min)break;if(v>=max){soma+=chance;continue;}soma+=chance*(v-min)/(max-min);break;}
  return Math.min(1,Math.max(0,soma/100));}
 function fichaCaixas(r){
  const box=el('div','pf'),topo=el('div','pftopo'),linha=el('div','pflinha'),cx=el('div','fcaixas'),nota=el('div','fnota');
  // Nota da ficha ou, sem ela, a calculada pela página (notaOf); sem nenhuma (lendário), só a sprite.
  const n=Number.isFinite(r.notaPreco)?r.notaPreco:Number.isFinite(r.nota)?r.nota:null;
  // A sprite é um bloco próprio, de tamanho fixo (pedido de 02/12/2026); a Nota vai para as caixas, com a bolinha da faixa.
  nota.append(sprite(r.speciesId,r.shiny,false));
  const caixa=(rot,val,f,title)=>{const c=el('div','fcaixa',rot);c.append(el('b',null,val));if(f)c.dataset.faixa=String(f);if(title)c.title=title;cx.append(c);};
  if(n!=null){caixa('Nota',METRICS.nota.fmt(n),faixa(n,[3.5,5.5,7,8.5]),Number.isFinite(r.nota)?null:'Calculada pela página: a ficha não trouxe a Nota');cx.lastChild.classList.add('fnotacx');}
  if(Number.isFinite(r.pve))caixa('Poder no PvE',gems(r.pve),null,'Sem Adicionais, no Nv 100 e na última evolução');
  if(Number.isInteger(r.potencia)&&r.potencia>=1&&r.potencia<=5)caixa('Potência','P'+r.potencia,r.potencia);
  if(Number.isFinite(r.quality))caixa('Qualidade',r.quality.toLocaleString('pt-BR',{maximumFractionDigits:2}),faixa(percentilQualidade(r.quality),[.44,.74,.94,.99]));
  if(r.ivSum)caixa('IV',`${r.ivSum} / 192`,faixa((Math.round(r.ivSum)-6)/186,[.5,.7,.85,.95]));
  linha.append(types(r.types));const t=tags(r);if(t.childNodes.length)linha.append(t);
  topo.append(el('h3',null,`${r.name}${r.shiny?' shiny':''} · Nv ${gems(r.level)}`),linha);
  box.append(nota,topo,cx);return box;
 }
 // Preço e Mercado com a mesma altura (02/12/2026): no computador, o gráfico do Mercado ocupa a diferença entre os dois cartões,
 // de 0,75× a 1,3× a altura normal; o que passar disso vai para os espaços (app.css). Mede sem esticar (classe medindo).
 function encaixar(){
  const M=window.PokeIdleMercado,lay=$('layout'),card=$('resultcard'),mk=$('mercado');if(!M?.altura)return;
  if(!matchMedia('(min-width:821px)').matches||card.hidden||mk.hidden){M.altura(null);return;}
  const alto=e=>{const f=[...e.children].filter(c=>c.getClientRects().length).at(-1);return f?f.getBoundingClientRect().bottom-e.getBoundingClientRect().top+parseFloat(getComputedStyle(e).paddingBottom):0;};
  lay.classList.add('medindo');M.altura(null);const padrao=mk.querySelector('svg.trendchart')?.getBoundingClientRect().height;
  // Duas passadas: a segunda corrige o arredondamento do viewBox.
  if(padrao)for(let i=0;i<2;i++){const h=mk.querySelector('svg.trendchart').getBoundingClientRect().height,alvo=Math.max(.75*padrao,Math.min(1.3*padrao,h+alto(card)-alto(mk)));if(Math.abs(alvo-h)<1)break;M.altura(alvo);}
  lay.classList.remove('medindo');
 }
 {let pend=0;addEventListener('resize',()=>{cancelAnimationFrame(pend);pend=requestAnimationFrame(encaixar);});}
 function render(r){
  try{window.PokeIdleMercado?.cadeia(r);}catch(e){}
  const nodes=[],extras=[];
  nodes.push(fichaCaixas(r));
  // Confiança sem medida (09/11/2026): sem preço até a pessoa pedir; depois, o preço com "Confiança baixa".
  const hidden=r.available&&r.confidence?.few&&!fewOpen,weak=r.confidence&&(r.confidence.few||r.confidence.percent<20),lowNote=()=>el('p','note small warn','Confiança baixa: use o preço só como referência.');
  if(!r.available)nodes.push(el('p','aviso','Poucas vendas para comparar este Pokémon.'));
  else if(hidden){const go=el('button','toggle fewbtn','Quero mesmo assim');go.type='button';go.addEventListener('click',()=>{fewOpen=true;compute();});nodes.push(el('p','note','Poucas vendas para medir.'),go);}
  else{
   // A Confiança fica no anel ao lado do Preço justo (o anel diz "baixa"; sem frase repetida, pedido de 02/12/2026).
   const row=el('div','pricerow');row.append(gauge(r));nodes.push(row);
   // Piso por forma (20/11/2026): a forma evoluída não sai mais barata que a anterior com a mesma ficha.
   if(r.piso)nodes.push(el('p','small',`Preço igual ao desta ficha como ${r.piso.name}: a forma evoluída não sai mais barata que a anterior.`));
   // Piso por nível (24/11/2026): no Simular, um nível maior não sai mais barato que um nível menor da mesma ficha.
   if(r.pisoNivel)nodes.push(el('p','small',`Preço igual ao desta ficha no Nv ${gems(r.pisoNivel)}: um nível maior não sai mais barato.`));
   // Composição com uma linha por parte, no mesmo formato do bloco Simular: rótulo à esquerda e valor à direita.
   // Composição só com Adicionais (revisão de 30/11/2026): sem eles, a linha "Pokémon" só repetia o Preço justo.
   if(r.parts.length){const box=el('fieldset','compose'),parts=el('ul','parts'),li=el('li'),value=el('div','partvalue');
   value.append(el('b',null,gems(r.base)));li.append(el('span','partname','Pokémon'),value);parts.append(li);
   for(const p of r.parts)parts.append(addonRow(p));
   box.append(el('legend',null,'Composição'),parts,el('p','muted small partnote','O valor por unidade vem da última cotação lida. Clique nele para trocar.'));extras.push(box);}
  }
  const why=whyList(r);
  if(!r.available&&weak)nodes.push(lowNote());
  if(why.childNodes.length){why.classList.add('whybox');why.tabIndex=0;why.setAttribute('aria-label','Adicionais sem cotação');nodes.push(why);}
  if(hidden){show(nodes,[],extras);return;}
  // Layout (04/11/2026): a ficha e o preço lado a lado; gráficos, auditoria e vendas embaixo, em largura total.
  const below=[];
  // O gráfico da espécie fica sempre à vista; sem vendas suficientes dela, o gráfico geral do teste.
  // Os dois gráficos lado a lado (no celular, um embaixo do outro); auditoria e tabela de vendas abaixo deles.
  if(r.available){const chart=familyChart(r),left=el('div','chartcol'),right=el('div','chartcol'),levels=levelChart(r),row=el('div',levels.length?'chartrow':null);
   const head=(title,tools)=>{const h=el('div','charthead');h.append(el('h4',null,title));if(tools)h.append(tools);return h;};
   if(chart){const [tools,...rest]=chart;left.append(head(`Vendas ${chainOf(r).of}`,tools),...rest);}else if(precos.teste?.precificadas){const all=el('div','chartfallback');all.append(...generic(precos.teste,'h4'));left.append(all);}
   row.append(left);if(levels.length){const [,...rest]=levels;right.append(head('Preço por nível'),...rest);row.append(right);}
   below.push(row);}
  if(r.comps?.length){{const h=el("h4",'saleshead',`Vendas ${chainOf(r).of} que mais pesaram no preço`);h.id='saleshead';below.push(h);}
   // Cadeia evolutiva com pouco peso (04/11/2026): avisa que o preço veio de outras espécies, para a tabela não parecer a base dele.
   if((r.weight||0)<.1)below.push(el('p','small muted',`Só ${pct(r.weight||0)<1?'menos de 1':pct(r.weight||0)}% do preço vem destas vendas ${chainOf(r).of}: o resto vem de outras espécies, primeiro as com os mesmos tipos.`));
   below.push(salesTable(r.comps,chainOf(r).hasChain,'saleshead'));}
  // Auditoria por último na página (04/11/2026), depois dos gráficos e da tabela de vendas.
  if(r.available)below.push(confidence(precos.teste,r));
  if(below.length)below.unshift(el('h2','sr','Vendas e preço por nível'));
  show(nodes,below,extras);
 }

 // O mesmo Pokémon: espécie, nível, potência, qualidade, shiny e IVs. Colar outro desmarca Z-Move e AoE.
 // Mega não tem caixa: vem da espécie da ficha ("Mega Starmie").
 const ADDONS=['zmove','aoe'];let pricedKey=null,fewOpen=false;
 const keyOf=s=>s.nome?JSON.stringify([s.nome,s.level,s.potencia,s.quality,s.shiny,s.ivs]):null;
 function pasted(){
  const key=keyOf(PokeIdleFicha.parse($('ficha').value));
  if(!key||!pricedKey||key===pricedKey||!ADDONS.some(id=>$(id).checked))return;
  for(const id of ADDONS)$(id).checked=false;$('reset').hidden=false;
 }
 // Nota da ficha (ou calculada, se a ficha não tiver) e a melhor nota entre as últimas evoluções, sem Mega.
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const speciesOf=sheet=>[...central.species.values()].find(s=>norm(s.n)===norm(sheet.nome));
 // Nota que vai para o preço (04/11/2026: a Curva do mercado e o peso das vendas parecidas usam a Nota).
 function notaOf(sheet){if(Number.isFinite(sheet.nota))return sheet.nota;const e=speciesOf(sheet);const v=e?PokeIdleNota.create(central.species).nota(e.id,sheet):null;return Number.isFinite(v)?v:null;}
 function notaLock(sheet){
  const e=speciesOf(sheet);if(!e)return null;
  const N=PokeIdleNota.create(central.species),now=notaOf(sheet);
  if(!Number.isFinite(now)||now>=PokeIdleNota.MIN)return null;
  const finals=central.finals(e.id,false),best=Math.max(now,...finals.map(f=>N.nota(f.id,sheet)??-1));
  if(best>=PokeIdleNota.MIN)return null;
  const fmt=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:2});
  return `Nota ${fmt(now)}: abaixo de 3,5${finals.some(f=>f.id!==e.id)?` e nem na última evolução chega a 3,5 (no máximo ${fmt(best)})`:''}. O precificador não calcula preço para Pokémon com nota abaixo de 3,5.`;
 }
 // Simular (06/11/2026): a mesma ficha numa evolução à frente ou num nível maior, pelo mesmo cálculo de uma ficha colada.
 // Só para a frente: quem já evoluiu ou upou não volta. A Nota é a calculada para a forma; a Mega soma a pedra.
 function formsAhead(e){const out=[],seen=new Set(),visit=id=>{const s=central.species.get(id);if(!s||seen.has(id))return;seen.add(id);out.push(s);for(const k of s.evo||[])visit(k);for(const m of central.megas.get(id)||[])visit(m);};visit(e.id);return out;}
 function setupSim(sheet,keep){
  const e=speciesOf(sheet),select=$('simforma'),level=$('simnivel');
  $('sim').hidden=!e||!(sheet.level>0);if($('sim').hidden)return;
  const forms=formsAhead(e),chosen=keep&&select.value?select.value:String(e.id);
  select.replaceChildren(...forms.map(f=>{const o=el('option',null,f.n);o.value=String(f.id);return o;}));
  select.value=chosen;$('simformabox').hidden=forms.length<2;
  level.min=String(sheet.level);level.max=String(Math.max(MAX_LEVEL,sheet.level));if(!keep)level.value=String(sheet.level);
 }
 function simulated(sheet){
  const e=speciesOf(sheet);if(!e||$('sim').hidden)return null;
  const form=central.species.get(Number($('simforma').value))||e,typed=Math.round(Number($('simnivel').value))||sheet.level,level=Math.max(sheet.level,Math.min(Math.max(MAX_LEVEL,sheet.level),typed));
  $('simnivel').value=String(level);
  const same=form.id===e.id&&level===sheet.level;$('simlimpar').hidden=same;if(same)return null;
  return {...sheet,nome:form.n,level,nota:form.id===e.id?sheet.nota:PokeIdleNota.create(central.species).nota(form.id,sheet)};
 }
 function clearSim(){$('simforma').value=String(speciesOf(lastSheet).id);$('simnivel').value=String(lastSheet.level);compute();}
 // A URL guarda a ficha precificada, para copiar e divulgar; a simulação não entra. Com erro, fica sem ficha. replaceState não dispara hashchange.
 function setLink(sheet){
  const hash=sheet?'#'+PokeIdleFicha.toLink(sheet,{zMove:$('zmove').checked,aoe:$('aoe').checked}):'';
  try{history.replaceState(null,'',location.pathname+location.search+hash);}catch{}
 }
 function price(event){
  event.preventDefault();
  $('sim').hidden=true;setLink(null);
  const text=$('ficha').value;if(!text.trim())return error('Cole o texto do botão "Copiar p/ ChatGPT" da ficha.');
  const sheet=PokeIdleFicha.parse(text);
  if(!sheet.nome)return error('Não encontrei a espécie no texto. Use o botão "Copiar p/ ChatGPT" da ficha e cole o texto inteiro.');
  const keep=keyOf(sheet)===pricedKey;pricedKey=keyOf(sheet);$('reset').hidden=true;fewOpen=false;
  // Trava de nota (03/11/2026): abaixo de 3,5 só precifica se a última evolução chegar a 3,5 (Mega não conta).
  const lock=notaLock(sheet);if(lock)return error(lock);
  lastSheet=sheet;setupSim(sheet,keep);if(compute())setLink(sheet);
 }
 // Preço por unidade dos Adicionais digitado pelo usuário (itemId → Gemas), guardado neste navegador: vale só para os
 // Adicionais deste Pokémon; as vendas comparadas continuam com o preço do item no dia de cada venda.
 const ITEM_KEY='precificador-adicionais-v1';let lastSheet=null;
 const loadItems=()=>{try{const v=JSON.parse(localStorage.getItem(ITEM_KEY)||'{}');return v&&typeof v==='object'?v:{};}catch{return {};}};
 const saveItems=v=>{try{localStorage.setItem(ITEM_KEY,JSON.stringify(v));}catch{}};
 function setItem(id,unit){const v=loadItems();if(unit>0)v[id]=unit;else delete v[id];saveItems(v);compute();}
 function compute(){
  if(!lastSheet)return false;
  const sim=simulated(lastSheet),sheet=sim||lastSheet,simFrom=sim?{name:speciesOf(lastSheet).n,id:speciesOf(lastSheet).id,level:lastSheet.level}:null;
  // O tipo do Z-Move não muda o preço (o fragmento é o mesmo): vai um tipo qualquer e a linha mostra só "Z-Move".
  try{const r=P.priceSheet(central,{...sheet,nota:notaOf(sheet),tmElemental:$('zmove').checked?'NORMAL':null,tmAoe:$('aoe').checked},{rows,itemPrices:precos.itens,currentItems:loadItems(),now:Date.parse(precos.geradoEm),bias:precos.correcao?.bias,correcao:precos.correcao,minLevel:sim&&sim.level>lastSheet.level?lastSheet.level:undefined});
   render({...r,simFrom,nota:sheet.nota,notaPreco:notaOf(sheet),potencia:sheet.potencia,quality:sheet.quality,ivSum:Object.values(sheet.ivs||{}).reduce((s,v)=>s+v,0),parts:r.parts.map(p=>/^Z-Move/.test(p.label)?{...p,label:'Z-Move'}:p),missing:(r.missing||[]).map(l=>/^Z-Move/.test(l)?'Z-Move':l)});}
  catch(e){error(e.message);return false;}
  semErro();compact(`${speciesOf(lastSheet)?.n||lastSheet.nome}${lastSheet.shiny?' shiny':''} · Nv ${gems(lastSheet.level)}`);revelar();
  $('aviso').textContent=$('result').querySelector('.vp-main .vp-num b')?`Preço justo: ${$('result').querySelector('.vp-main .vp-num b').textContent} Gemas.`:$('result').textContent.slice(0,200);
  return true;
 }
 // Linha de um Adicional com o preço por unidade editável (Enter ou sair do campo recalcula; "cotação" volta ao do dia).
 function addonRow(p){
  const li=el('li','sub'),value=el('div','partvalue'),input=el('input','unit');input.type='number';input.min='1';input.step='1';input.inputMode='numeric';
  input.value=p.unit!=null?String(Math.round(p.unit)):'';input.setAttribute('aria-label',`Preço de 1 unidade de ${p.label}, em Gemas`);
  const mine=Number(loadItems()[p.id])>0;input.title=mine?'Seu valor (guardado neste navegador)':`Cotação de ${p.quote!=null?gems(p.quote):'?'} Gemas por unidade`;
  const apply=()=>{const v=Math.round(Number(input.value));if(v>0&&v!==Math.round(p.unit||0))setItem(p.id,v);};
  input.addEventListener('change',apply);input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});
  value.append(`${p.quantity} ×`,input,'=',el('b',null,p.total!=null?gems(p.total):'sem cotação'));
  if(mine){const back=el('button','link','cotação');back.type='button';back.title=`Voltar à última cotação lida (${p.quote!=null?gems(p.quote):'?'})`;back.addEventListener('click',()=>setItem(p.id,0));value.append(back);}
  li.append(el('span','partname',p.label),value);return li;
 }
 // Link com a ficha na URL: preenche a ficha e os Adicionais e segue o caminho normal do botão Precificar.
 function openLink(){
  const link=PokeIdleFicha.fromLink(location.hash);if(!link)return;
  $('ficha').value=link.text;$('zmove').checked=link.zMove;$('aoe').checked=link.aoe;$('go').click();
 }
 async function start(){
  // Transição (revisão de 30/11/2026): a troca de layout ao precificar e ao trocar a ficha anima (a ficha encolhe até a barra, o
  // preço aparece e o mercado vai para o lado), em vez de a tela mudar de uma vez. Sem a API no navegador, muda direto.
  $('form').addEventListener('submit',e=>{e.preventDefault();transicao(()=>price(e));});$('ficha').addEventListener('input',pasted);$('ficha').addEventListener('input',semErro);
  // Marcar ou desmarcar Z-Move/AoE com o preço desta ficha na tela recalcula na hora e atualiza o link (revisão de 02/12/2026:
  // antes o preço ficava o mesmo, com "Sem Adicionais", até clicar em Precificar de novo).
  for(const id of ADDONS)$(id).addEventListener('change',()=>{$('reset').hidden=true;
   if(lastSheet&&!$('resultcard').hidden&&keyOf(PokeIdleFicha.parse($('ficha').value))===pricedKey&&compute())setLink(lastSheet);});
  $('simforma').addEventListener('change',compute);$('simnivel').addEventListener('change',compute);$('simlimpar').addEventListener('click',clearSim);
  $('simnivel').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();compute();}});
  $('trocar').addEventListener('click',()=>{transicao(()=>compact(null)).then(()=>{const t=$('ficha');t.focus();t.select();});});
  try{
   const response=await fetch('../precos.json',{cache:'no-cache'});if(!response.ok)throw Error(response.status);
   precos=await response.json();rows=PokeIdleCentral.linhas(precos);central=PokeIdleCentral.create(window);
   $('status').textContent=`Vendas lidas em ${when(Date.parse(precos.geradoEm))} · ${gems(rows.length)} vendas dos últimos ${precos.janelaDias} dias.`;
   $('go').disabled=false;
   try{window.PokeIdleMercado?.render($('mercado'),PokeIdleCentral.vendas(precos),Date.parse(precos.geradoEm));}catch(e){}
   openLink();addEventListener('hashchange',openLink);
  }catch(e){$('status').textContent='Não foi possível carregar as vendas. Recarregue a página.';$('status').classList.add('warn');}
 }
 start();
})();
