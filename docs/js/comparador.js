// Comparador (01/12/2026): duas fichas coladas, os stats de cada uma pela regra que a própria ficha do jogo descreve
// (catalogo/pve-power.js) e quanto cada uma aguenta contra golpes físicos e especiais, no nível da ficha ou num mesmo
// nível para as duas. Golpes, Z-Move e luta simulada ficam para depois da análise do Ranqueado.
(function(){
 'use strict';
 const SPRITES='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
 const STATS=[['hp','HP'],['atk','ATK'],['def','DEF'],['spAtk','SP.ATK'],['spDef','SP.DEF'],['speed','SPD']];
 const $=id=>document.getElementById(id);
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const inteiro=new Intl.NumberFormat('pt-BR'),compacto=new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1}),pct=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1});
 const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
 // Estado dos controles: a tabela é refeita a cada mudança, então o que a pessoa escolheu fica aqui, não no DOM.
 let central=null,mesmoNivel=true,nivelDigitado=null;

 function sprite(speciesId,shiny){
  const id=central.spriteId(speciesId),img=el('img','sprite small');img.alt='';img.loading='lazy';
  img.onerror=()=>img.replaceWith(el('span','nosprite small','?'));
  if(id)img.src=`${SPRITES}${shiny?'shiny/':''}${id}.png`;else queueMicrotask(img.onerror);
  return img;
 }
 function types(list){const box=el('div','types');for(const t of list||[]){const type=String(t).toUpperCase();box.append(el('span','type type-'+type.replace(/[^A-Z]/g,''),type));}return box;}

 // Ficha colada → {sheet, especie} ou {erro}. Vazio → null.
 function ler(texto){
  if(!texto.trim())return null;
  const sheet=PokeIdleFicha.parse(texto);
  if(!sheet.nome)return {erro:'Não achei a espécie no texto. Copie de novo pelo botão Copiar p/ ChatGPT.'};
  const especie=[...central.species.values()].find(e=>norm(e.n)===norm(sheet.nome));
  if(!especie)return {erro:`Espécie desconhecida: ${sheet.nome}.`};
  if(!stats(sheet,especie,sheet.level))return {erro:'Faltam números na ficha (nível, potência, qualidade ou algum IV). Copie o texto inteiro.'};
  return {sheet,especie};
 }
 function stats(sheet,especie,level){
  const r=PokeIdlePvePower.calcular({...sheet,level,refino:sheet.refinoActual||{}},especie);
  return r?r.stats:null;
 }

 function quem(box,p){
  box.replaceChildren();if(!p)return;
  if(p.erro){box.append(el('p','error',p.erro));return;}
  const {sheet,especie}=p,nome=el('b',null,especie.n);
  box.append(sprite(especie.id,sheet.shiny),nome,types(especie.t),el('span','muted small',`Nv ${inteiro.format(sheet.level)}${sheet.shiny?' · shiny':''} · P${sheet.potencia}`));
 }

 // Diferença: quem tem mais e por quanto, em % sobre o menor.
 function diferenca(a,b){
  if(!(a>0&&b>0)||a===b)return {texto:'empate',vence:null};
  const vence=a>b?'A':'B',maior=Math.max(a,b),menor=Math.min(a,b);
  return {texto:`${vence} +${pct.format((maior/menor-1)*100)}%`,vence};
 }
 function linha(tbody,rotulo,a,b,fmt){
  const tr=el('tr'),d=diferenca(a,b),ca=el('td',d.vence==='A'?'win':null,fmt(a)),cb=el('td',d.vence==='B'?'win':null,fmt(b));
  tr.append(el('td',null,rotulo),ca,cb,el('td','muted',d.texto));tbody.append(tr);
 }
 function separador(tbody,texto){const tr=el('tr','sep'),td=el('td',null,texto);td.colSpan=4;tr.append(td);tbody.append(tr);}

 function render(){
  const A=ler($('fichaA').value),B=ler($('fichaB').value),out=$('resultado');
  quem($('whoA'),A);quem($('whoB'),B);
  out.replaceChildren(el('h2',null,'Comparação'));
  if(!A?.sheet||!B?.sheet){out.append(el('p','muted','Cole as duas fichas para comparar.'));return;}
  const maior=Math.max(A.sheet.level,B.sheet.level);
  // "Mesmo nível" começa no nível do mais alto dos dois; a pessoa pode digitar outro.
  const box=el('div','cmplevel'),lab=el('label','check'),mesmo=el('input');mesmo.type='checkbox';mesmo.id='mesmo';mesmo.checked=mesmoNivel;
  lab.append(mesmo,' Os dois no mesmo nível');
  const nlab=el('label',null,'Nível');nlab.htmlFor='nivel';const nivel=el('input');nivel.type='number';nivel.id='nivel';nivel.min='1';nivel.max='9999';nivel.step='1';nivel.inputMode='numeric';
  nivel.value=String(nivelDigitado??maior);nivel.disabled=!mesmo.checked;
  const nbox=el('span','cmplevel');nbox.append(nlab,nivel);box.append(lab,nbox);out.append(box);
  mesmo.addEventListener('change',()=>{mesmoNivel=mesmo.checked;render();$('mesmo').focus();});
  nivel.addEventListener('change',()=>{const v=Math.round(Number(nivel.value));nivelDigitado=v>=1&&v<=9999?v:null;render();});

  const nv=Math.round(Number(nivel.value));
  const usar=p=>mesmo.checked&&nv>=1&&nv<=9999?nv:p.sheet.level;
  const sa=stats(A.sheet,A.especie,usar(A)),sb=stats(B.sheet,B.especie,usar(B));
  const table=el('table','cmp'),thead=el('thead'),hr=el('tr'),tbody=el('tbody');
  for(const t of ['',`A · Nv ${inteiro.format(usar(A))}`,`B · Nv ${inteiro.format(usar(B))}`,'Diferença']){const th=el('th',null,t);th.scope='col';hr.append(th);}
  thead.append(hr);table.append(thead,tbody);
  for(const [k,rotulo]of STATS)linha(tbody,rotulo,sa[k],sb[k],v=>inteiro.format(v));
  separador(tbody,'Quanto aguenta');
  const hpA=sa.hp*12,hpB=sb.hp*12;
  linha(tbody,'HP de combate',hpA,hpB,v=>inteiro.format(v));
  linha(tbody,'Tanque físico',hpA*sa.def,hpB*sb.def,v=>compacto.format(v));
  linha(tbody,'Tanque especial',hpA*sa.spDef,hpB*sb.spDef,v=>compacto.format(v));
  const rolagem=el('div','cmpscroll');rolagem.append(table);out.append(rolagem);
  out.append(el('p','cmpnote','HP de combate é o HP do stat × 12. Tanque físico é o HP de combate × DEF, e Tanque especial, × SP.DEF: o dano de um golpe cai na proporção do ataque ÷ defesa, então, com o mesmo atacante, quem tem o número maior aguenta mais golpes, na mesma proporção da Diferença. Essa proporção foi medida na Guerra de Guilds; a medição no Ranqueado está em andamento.'));
  out.append(el('p','cmpnote','Golpes, Z-Move e a luta simulada entram nas próximas versões.'));
 }

 function start(){
  central=PokeIdleCentral.create(window);
  for(const id of ['fichaA','fichaB'])$(id).addEventListener('input',()=>{nivelDigitado=null;render();});
  render();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
