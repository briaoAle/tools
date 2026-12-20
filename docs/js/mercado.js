// Mercado na página principal (pedido de 26/11/2026; nova estrutura na revisão de 30/11/2026: os dados de tendência à vista,
// não só o atalho). Sem ficha: "Mercado agora", com o mercado shiny e o normal e as cadeias que mais vendem. Com ficha: o
// mercado da cadeia evolutiva do Pokémon colado (no grupo dele, shiny ou normal), com um gráfico pequeno dos últimos 30 dias.
// Gemas por venda = Gemas vendidas ÷ quantidade de vendas; a variação compara os últimos 7 dias com os 7 anteriores. O
// gráfico completo de cada cadeia fica em mercado.html. Usa as vendas que a página já leu (precos.json); nada novo é
// publicado. Todo texto entra por textContent.
(function(){
 'use strict';
 const DIA=86400000,SEMANA=7*DIA,MIN_VENDAS=5,FUSO=3*3600000,GRUPO=3,TOPO=8;
 const SVG='http://www.w3.org/2000/svg';
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const svg=(tag,attrs,text)=>{const e=document.createElementNS(SVG,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text!=null)e.textContent=text;return e;};
 // Formatadores criados uma vez (07/12/2026), como em app.js: toLocaleString monta um novo a cada chamada. O texto é o mesmo.
 const NUM=new Intl.NumberFormat('pt-BR'),DIA_MES=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit'});
 const gems=n=>NUM.format(Math.round(n));
 // Semana atual (a) e anterior (b) de um grupo: {n, gemas}.
 function semanas(vendas,fim,filtro){
  const a={n:0,gemas:0},b={n:0,gemas:0};
  for(const v of vendas){
   if(!(v.at>fim-2*SEMANA&&v.at<=fim)||!(v.price>0)||!filtro(v))continue;
   const lado=v.at>fim-SEMANA?a:b;lado.n++;lado.gemas+=v.price;
  }
  return {a,b};
 }
 // Variação contra a semana anterior; sem vendas suficientes nas duas, nada (um número de poucas vendas engana).
 function variacao(a,b,valor){
  if(a.n<MIN_VENDAS||b.n<MIN_VENDAS)return null;
  const va=valor(a),vb=valor(b);return vb>0?va/vb-1:null;
 }
 const porDia=s=>s.gemas/7,porVenda=s=>s.n?s.gemas/s.n:0;
 function textoVariacao(v){
  if(v==null)return {texto:'–',cls:'muted',titulo:`Menos de ${MIN_VENDAS} vendas numa das semanas`};
  const p=Math.round(v*100);
  return {texto:(p>0?'+':p<0?'−':'')+Math.abs(p)+'%',cls:p>=5?'up':p<=-5?'down':'flat',titulo:'Comparado com os 7 dias anteriores'};
 }
 function varSpan(v){const t=textoVariacao(v),s=el('span','mktvar '+t.cls,t.texto);if(t.titulo)s.title=t.titulo;return s;}
 // Um número grande com o rótulo embaixo e a variação ao lado.
 function stat(valor,rotulo,v){
  const box=el('div','mktstat'),linha=el('div','mktstatnum');linha.append(el('b',null,valor));if(v!==undefined)linha.append(varSpan(v));
  box.append(linha,el('span','muted small',rotulo));return box;
 }
 function grupo(titulo,g){
  const box=el('div','mktgroup');box.append(el('h3',null,titulo));
  const stats=el('div','mktstats');stats.append(stat(gems(porDia(g.a)),'Gemas vendidas por dia',variacao(g.a,g.b,porDia)),stat(gems(porVenda(g.a)),'Gemas por venda, em média',variacao(g.a,g.b,porVenda)));
  box.append(stats);return box;
 }
 // Sprite da cadeia, como na lista da página de Tendências (revisão visual de 30/11/2026); sem imagem, um "?".
 const SPRITES='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';let central=null;
 function sprite(id,shiny){
  try{central??=window.PokeIdleCentral.create(window);}catch(e){}
  const sid=central?.spriteId?.(id),img=el('img','sprite small');img.alt='';img.loading='lazy';
  // A PokeAPI às vezes falha uma imagem (02/12/2026: Furious Scizor com "?" no Mercado): tenta de novo duas vezes, com espera,
  // antes do "?".
  const url=sid?`${SPRITES}${shiny?'shiny/':''}${sid}.png`:null;let tentativas=0;
  img.onerror=()=>{if(url&&tentativas<2){const n=++tentativas;setTimeout(()=>{img.src=`${url}?r=${n}`;},n*1500);return;}img.replaceWith(el('span','nosprite small','?'));};
  if(url)img.src=url;else queueMicrotask(img.onerror);
  return img;
 }
 const linkCadeia=(c,shiny)=>`../tendencias/#c=${c}&s=${shiny?1:0}`;
 let alvo=null,vendas=null,fim=0,cadeiaAtual=null,listaShiny=true;

 // As cadeias que mais vendem (Gemas vendidas por dia na última semana), com a variação contra a semana anterior.
 function topCadeias(shiny){
  const m=new Map();
  for(const v of vendas){
   if((v.shiny===true)!==shiny||!(v.price>0)||!(v.at>fim-2*SEMANA&&v.at<=fim))continue;
   if(!m.has(v.family))m.set(v.family,{family:v.family,name:v.familyName||v.name,a:{n:0,gemas:0},b:{n:0,gemas:0}});
   const c=m.get(v.family),lado=v.at>fim-SEMANA?c.a:c.b;lado.n++;lado.gemas+=v.price;
  }
  return [...m.values()].filter(c=>c.a.n).sort((x,y)=>y.a.gemas-x.a.gemas).slice(0,TOPO);
 }
 function tabelaTop(){
  const box=el('div','mkttop'),head=el('div','mkttophead'),sw=el('div','switch');sw.setAttribute('role','group');sw.setAttribute('aria-label','Grupo das cadeias');
  for(const [rot,val]of [['Shiny',true],['Não shiny',false]]){const b=el('button',null,rot);b.type='button';b.setAttribute('aria-pressed',String(listaShiny===val));b.addEventListener('click',()=>{listaShiny=val;desenhar();[...alvo.querySelectorAll('.mkttop .switch button')].find(x=>x.textContent===rot)?.focus();});sw.append(b);}
  head.append(el('h3',null,'Cadeias que mais vendem'),sw);box.append(head);
  const t=el('table','mkt'),tr=el('tr'),thead=el('thead'),tbody=el('tbody');
  for(const [txt,cls]of [['Cadeia',''],['Gemas/dia','num'],['Por venda','num'],['7 dias','num']]){const th=el('th',cls||null,txt);th.scope='col';tr.append(th);}
  thead.append(tr);t.append(thead,tbody);
  for(const c of topCadeias(listaShiny)){
   const row=el('tr'),nome=el('td'),a=el('a','mktwho');a.href=linkCadeia(c.family,listaShiny);a.append(sprite(c.family,listaShiny),el('span',null,c.name));nome.append(a);
   const v=el('td','num');v.append(varSpan(variacao(c.a,c.b,porDia)));
   row.append(nome,el('td','num',gems(porDia(c.a))),el('td','num',gems(porVenda(c.a))),v);tbody.append(row);
  }
  const wrap=el('div','tablewrap');wrap.append(t);box.append(wrap,el('p','muted small','Gemas/dia: Gemas vendidas por dia na última semana. 7 dias: variação contra a semana anterior.'));
  return box;
 }
 // Grupos de 3 dias inteiros (horário de Brasília) nos últimos 30 dias, como em mercado.html: {de, ate, n, gemas}.
 const diaDe=at=>Math.floor((at-FUSO)/DIA);
 function serie(filtro){
  const d1=diaDe(fim)-1,grupos=Math.floor((d1-diaDe(fim-30*DIA))/GRUPO),pts=[];
  for(let g=grupos-1;g>=0;g--){const ate=d1-g*GRUPO;pts.push({de:ate-GRUPO+1,ate,n:0,gemas:0});}
  for(const v of vendas){if(!(v.price>0)||!filtro(v))continue;const d=diaDe(v.at);const p=pts.find(x=>d>=x.de&&d<=x.ate);if(p){p.n++;p.gemas+=v.price;}}
  return pts;
 }
 const rotuloDia=d=>{const x=new Date(d*DIA+FUSO);return Number.isNaN(x.getTime())?'Invalid Date':DIA_MES.format(x);};
 // Gráfico pequeno: Gemas por venda (linha cheia, escala da esquerda) e vendas por dia (tracejada, escala própria).
 let alturaGrafico=null;
 function mini(pts){
  // Cada linha na sua escala, do menor ao maior valor do período (com folga), para a variação aparecer.
  // Altura pedida pela página (PokeIdleMercado.altura): o viewBox acompanha a largura real, para o texto e os pontos não deformarem.
  const cs=getComputedStyle(alvo),larg=Math.min(520,alvo.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight));
  const W=400,H=alturaGrafico&&larg>0?Math.round(W*alturaGrafico/larg):150,L=8,R=392,T=12,B=H-26,faixa=xs=>{const lo=Math.min(...xs),hi=Math.max(...xs),f=(hi-lo)*.15||Math.max(1,hi*.1);return [Math.max(0,lo-f),hi+f];};
  const [m0,m1]=faixa(pts.filter(p=>p.n).map(p=>p.gemas/p.n).concat(pts.some(p=>p.n)?[]:[0])),[n0,n1]=faixa(pts.map(p=>p.n/GRUPO));
  const X=i=>L+(pts.length<2?0:i/(pts.length-1))*(R-L),Y1=v=>B-(v-m0)/(m1-m0)*(B-T),Y2=v=>B-(v-n0)/(n1-n0)*(B-T);
  const s=svg('svg',{viewBox:`0 0 ${W} ${H}`,class:'trendchart mini',role:'img','aria-label':'Gemas por venda e vendas por dia nos últimos 30 dias, de 3 em 3 dias'});
  s.append(svg('line',{x1:L,x2:R,y1:B,y2:B,class:'grid'}));
  const media=pts.map((p,i)=>p.n?`${X(i).toFixed(1)},${Y1(p.gemas/p.n).toFixed(1)}`:null).filter(Boolean).join(' ');
  if(media)s.append(svg('polyline',{points:media,class:'serie media'}));
  s.append(svg('polyline',{points:pts.map((p,i)=>`${X(i).toFixed(1)},${Y2(p.n/GRUPO).toFixed(1)}`).join(' '),class:'serie qtd'}));
  pts.forEach((p,i)=>{if(!p.n)return;const c=svg('circle',{cx:X(i),cy:Y1(p.gemas/p.n),r:3,class:'ponto media'});c.append(svg('title',{},`${rotuloDia(p.de)} a ${rotuloDia(p.ate)}: ${gems(p.gemas/p.n)} Gemas por venda, ${p.n} venda${p.n>1?'s':''}`));s.append(c);});
  if(pts.length)s.append(svg('text',{x:L,y:H-4,class:'axis'},rotuloDia(pts[0].de)),svg('text',{x:R,y:H-4,'text-anchor':'end',class:'axis'},rotuloDia(pts.at(-1).ate)));
  return s;
 }
 function desenhar(){
  if(!alvo)return;
  const nodes=[];
  if(cadeiaAtual){
   const c=cadeiaAtual,filtro=v=>v.family===c.family&&(v.shiny===true)===c.shiny,g=semanas(vendas,fim,filtro);
   nodes.push(el('h2',null,`Mercado de ${c.name} ${c.shiny?'shiny':'não shiny'}`),el('p','muted small','A cadeia evolutiva inteira. Últimos 7 dias, comparados com os 7 anteriores.'));
   if(!g.a.n&&!g.b.n)nodes.push(el('p','muted','Nenhuma venda desta cadeia nos últimos 14 dias.'));
   else{
    const stats=el('div','mktstats');stats.append(stat(gems(porDia(g.a)),'Gemas vendidas por dia',variacao(g.a,g.b,porDia)),stat(gems(porVenda(g.a)),'Gemas por venda, em média',variacao(g.a,g.b,porVenda)),stat(gems(g.a.n),'vendas na semana'));
    const legenda=el('ul','legend chartkey');for(const [cls,txt]of [['media','Gemas por venda'],['qtd','Vendas por dia']]){const li=el('li');li.append(el('i','swatch '+cls),txt);legenda.append(li);}
    nodes.push(stats,el('h3',null,'Últimos 30 dias'),legenda,mini(serie(filtro)));
   }
   const a=el('a','mktlink','Ver o gráfico completo e outros Pokémon');a.href=linkCadeia(c.family,c.shiny);const p=el('p','mktfoot');p.append(a);nodes.push(p);
  }else{
   nodes.push(el('h2',null,'Mercado agora'),el('p','muted small','Últimos 7 dias, comparados com os 7 anteriores.'));
   const grupos=el('div','mktgroups');grupos.append(grupo('Shiny',semanas(vendas,fim,v=>v.shiny===true)),grupo('Não shiny',semanas(vendas,fim,v=>v.shiny!==true)));
   nodes.push(grupos,tabelaTop());
   const a=el('a','mktlink','Ver todas as cadeias');a.href='../tendencias/';const p=el('p','mktfoot');p.append(a);nodes.push(p);
  }
  alvo.replaceChildren(...nodes);alvo.hidden=false;
 }
 // secao: a seção; lista: vendas de precos.json (PokeIdleCentral.vendas); horario: leitura (geradoEm).
 function render(secao,lista,horario){
  if(!secao||!Array.isArray(lista)||!(horario>0))return;
  alvo=secao;vendas=lista;fim=horario;desenhar();
 }
 // O Pokémon colado (resultado do preço): mostra a cadeia dele; null tira.
 function cadeia(r){
  const nova=r&&r.familyId!=null?{family:r.familyId,shiny:r.shiny===true,name:(typeof r.family==='string'?r.family:null)||r.name||'?'}:null;
  if(JSON.stringify(nova)===JSON.stringify(cadeiaAtual))return;
  cadeiaAtual=nova;desenhar();
 }
 // Altura do gráfico em px (null volta ao padrão), para o cartão do Mercado ficar da altura do cartão do preço.
 function altura(px){px=px>0?Math.round(px):null;if(px===alturaGrafico)return;alturaGrafico=px;desenhar();}
 window.PokeIdleMercado={render,cadeia,semanas,variacao,altura};
})();
