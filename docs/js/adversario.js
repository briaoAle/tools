// Escolha do adversário e precisão (proposta de 03/12/2026). Só o Top 100: chave "Um jogador | Faixa do ranking".
// Um jogador: campo por nick com autocomplete no padrão combobox do APG (input role=combobox, listbox,
// aria-activedescendant; setas, Enter, Esc e Tab). Faixa: atalhos Top 10 e Top 100 e um intervalo livre, até o 2.500º
// do ranking do mês e com no máximo 100 adversários (05/12/2026).
// Precisão: Rápida / Normal / Precisa = 500 / 1.000 / 10.000 lutas por adversário, com a margem e o tempo. O tempo
// vem da velocidade medida neste PC (cada simulação, guardada no navegador); antes da primeira, uma estimativa.
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
 const dec1=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}),inteiro=new Intl.NumberFormat('pt-BR');
 const EASE='cubic-bezier(.2,0,0,1)';
 const api=()=>window.PokeIdleAdversario;
 const entra=(node,dy=-4)=>node.animate?.([{opacity:0,transform:`translateY(${dy}px)`},{opacity:1,transform:'none'}],{duration:140,easing:EASE});
 let jogadores=[],modo='um',faixa={de:1,ate:100};

 // ---- precisão. Margem de 95% perto de 50%: 1,96 × √(0,25 ÷ lutas). O tempo vem da velocidade medida neste PC; antes
 // da primeira simulação, uma estimativa (3.030 lutas/s), com "pode demorar mais".
 const NIVEIS=[{nome:'Rápida',lutas:500},{nome:'Normal',lutas:1000},{nome:'Precisa',lutas:10000}].map(n=>({...n,margem:196*Math.sqrt(.25/n.lutas)}));
 let nivel=1;const CHAVE_VEL='simulador-lutas-por-seg';
 const velocidade=(()=>{try{const v=Number(localStorage.getItem(CHAVE_VEL));if(v>0)return {porSeg:v,medida:true};}catch{}return {porSeg:3030,medida:false};})();
 // Fitas do link (Histórico simulador, 03/12/2026): a opção Fitas só aparece quando o link traz alguma.
 let fitas=null;
 // Com Candidatos, o Simular joga vários times (05/12/2026): o tempo e o total de lutas contam todos.
 let times=1;
 // Na faixa, sem o time de quem está simulando (04/12/2026): o Simulador diz quem ficou de fora (api().fora).
 const infoFaixa=()=>api()?.faixaInfo?.()||{n:0,estado:'ok',lido:null};
 const nAdversarios=()=>{if(modo==='um')return 1;if(modo==='fitas')return fitas?.length||1;const i=infoFaixa();return i.estado==='carregando'?faixa.ate-faixa.de+1:i.n||1;};
 function tempo(lutas){const s=lutas/velocidade.porSeg;if(s<1)return '< 1 s';if(s<60)return `~${Math.round(s)} s`;return `~${dec1.format(Math.round(s/6)/10)} min`;}
 const margemTxt=n=>`± ${dec1.format(n.margem)}`;
 const notaTxt=()=>velocidade.medida?'Margem perto de 50% · tempo medido neste PC.':'Margem perto de 50% · tempo estimado, pode demorar mais.';
 function botoesNiveis(compacto){
  const sw=el('div',`switch niveis${compacto?' compacta':''}`);sw.setAttribute('role','group');sw.setAttribute('aria-label','Precisão');
  NIVEIS.forEach((n,i)=>{const b=el('button');b.type='button';b.dataset.nivel=String(i);b.setAttribute('aria-pressed',String(i===nivel));
   b.append(el('b',null,n.nome));if(!compacto)b.append(el('small',null,`${margemTxt(n)} · ${tempo(n.lutas*nAdversarios()*times)}`));
   b.setAttribute('aria-describedby','prec-nota');b.addEventListener('click',()=>escolherNivel(i));sw.append(b);});
  return sw;
 }
 function escolherNivel(i){if(i===nivel)return;nivel=i;api()?.lutas(NIVEIS[i].lutas);desenharPrecisao();}
 // A precisão no bloco do adversário: os três níveis e, do escolhido, a margem e o tempo.
 function desenharPrecisao(){
  const box=$('precisao');if(!box)return;const n=NIVEIS[nivel],foco=document.activeElement?.dataset?.nivel??null;
  box.replaceChildren();
  const total=n.lutas*nAdversarios()*times,info=el('p','muted small precinfo',`${times>1?`${inteiro.format(times)} times seus${nAdversarios()>1?` × ${inteiro.format(nAdversarios())} adversários`:''} · ${inteiro.format(total)} lutas · `:''}Margem ${margemTxt(n)} pts · ${tempo(total)}${velocidade.medida?'':' · pode demorar mais'}`);info.id='prec-nota';info.title=notaTxt();
  box.append(el('span','precrot','Precisão'),botoesNiveis(true),info);
  if(foco!=null)box.querySelector(`[data-nivel="${foco}"]`)?.focus({preventScroll:true});
 }

 // ---- chave do modo
 function mostrarModo(m,avisar=true){
  const paineis={um:$('adv-um'),faixa:$('adv-faixa'),fitas:$('adv-fitas')},trocou=modo!==m;modo=m;
  for(const [k,b] of [['um','modo-um'],['faixa','modo-faixa'],['fitas','modo-fitas']]){$(b).setAttribute('aria-pressed',String(m===k));paineis[k].hidden=m!==k;}
  if(trocou)entra(paineis[m]);
  if(avisar){if(m==='um')api()?.umJogador();else if(m==='fitas')api()?.usarFitas();else aplicarFaixa();}
  desenharPrecisao();
 }

 // ---- Um jogador: combobox com lista filtrada
 const inp=$('advbusca'),pop=$('advpop'),lista=$('advlista'),vazio=$('advvazio'),pos=$('advpos'),status=$('advstatus'),combo=inp.closest('.combo');
 let filtrados=[],ativo=-1,consulta='',atualNick='',atualPos=null;
 function filtrar(q){
  consulta=norm(q);if(!consulta)return jogadores.map((j,i)=>({j,i,k:-1}));
  const r=[];jogadores.forEach((j,i)=>{const k=norm(j.nick).indexOf(consulta);if(k>=0)r.push({j,i,k});});
  return r.sort((a,b)=>(a.k>0)-(b.k>0)||a.j.posicao-b.j.posicao);// primeiro quem começa com o texto, depois pela posição
 }
 function desenharLista(){
  lista.replaceChildren();
  filtrados.forEach((x,n)=>{
   const li=el('li');li.id=`advop-${x.i}`;li.setAttribute('role','option');li.setAttribute('aria-selected','false');
   const nick=el('span','advop-nick'),t=x.j.nick;
   if(x.k>=0){const q=consulta.length;nick.append(t.slice(0,x.k),el('mark',null,t.slice(x.k,x.k+q)),t.slice(x.k+q));}else nick.textContent=t;
   li.append(el('span','advop-pos',`${x.j.posicao}º`),nick);
   li.addEventListener('pointerdown',e=>e.preventDefault());// o foco fica no campo
   li.addEventListener('click',()=>escolher(x));
   li.addEventListener('pointermove',()=>{if(ativo!==n)marcar(n,false);});
   lista.append(li);
  });
  vazio.hidden=filtrados.length>0;vazio.textContent=filtrados.length?'':`Nenhum jogador do top 100 com “${inp.value.trim()}”.`;
  status.textContent=consulta?(filtrados.length?`${filtrados.length} ${filtrados.length===1?'jogador':'jogadores'}`:'Nenhum jogador'):'';
 }
 function marcar(n,rolar=true){
  ativo=n;[...lista.children].forEach((li,k)=>{li.setAttribute('aria-selected',String(k===n));if(k===n)li.dataset.highlighted='';else delete li.dataset.highlighted;});
  const li=lista.children[n];if(li){inp.setAttribute('aria-activedescendant',li.id);if(rolar)li.scrollIntoView({block:'nearest'});}else inp.removeAttribute('aria-activedescendant');
 }
 const aberto=()=>!pop.hidden;
 function abrir(){if(aberto())return;pop.hidden=false;inp.setAttribute('aria-expanded','true');combo.dataset.popupOpen='';entra(pop);}
 function fechar(){if(!aberto())return;pop.hidden=true;inp.setAttribute('aria-expanded','false');delete combo.dataset.popupOpen;ativo=-1;inp.removeAttribute('aria-activedescendant');}
 function mostrarPos(p){pos.hidden=p==null;pos.textContent=p==null?'':`${p}º`;combo.classList.toggle('compos',p!=null);}
 function escolher(x){atualNick=x.j.nick;atualPos=x.j.posicao;inp.value=x.j.nick;mostrarPos(x.j.posicao);fechar();status.textContent=`${x.j.posicao}º ${x.j.nick} escolhido`;api()?.jogador(x.i);}
 function listarAgora(){filtrados=filtrar(inp.value);desenharLista();}
 inp.addEventListener('input',()=>{mostrarPos(null);listarAgora();if(!inp.value.trim()){fechar();return;}abrir();marcar(filtrados.length?0:-1);});
 inp.addEventListener('click',()=>{if(aberto())return;listarAgora();abrir();const i=filtrados.findIndex(x=>x.j.nick===inp.value);marcar(i);if(inp.value)inp.select();});
 // O toque ou clique em qualquer ponto da lista não tira o foco do campo (no Safari é o mousedown que decide).
 pop.addEventListener('mousedown',e=>e.preventDefault());
 // Saiu do campo sem escolher: o texto digitado some e o campo volta a dizer quem é o adversário do tabuleiro.
 inp.addEventListener('blur',()=>{fechar();if(inp.value!==atualNick||pos.hidden!==(atualPos==null)){inp.value=atualNick;mostrarPos(atualNick?atualPos:null);status.textContent='';}});
 inp.addEventListener('keydown',e=>{
  const n=filtrados.length;
  if(e.key==='ArrowDown'){e.preventDefault();if(!aberto()){listarAgora();abrir();if(!e.altKey)marcar(n?0:-1);return;}if(n)marcar(Math.min(n-1,ativo+1));}
  else if(e.key==='ArrowUp'){e.preventDefault();if(!aberto()){listarAgora();abrir();marcar(n-1);return;}if(n)marcar(Math.max(0,ativo-1));}
  else if(e.key==='Enter'){if(aberto()&&ativo>=0){e.preventDefault();escolher(filtrados[ativo]);}}
  else if(e.key==='Escape'){if(aberto()){e.preventDefault();e.stopPropagation();fechar();}else if(inp.value){e.preventDefault();e.stopPropagation();inp.value='';mostrarPos(null);}}
  else if(e.key==='Tab')fechar();
 });

 // ---- Faixa do ranking
 const de=$('faixa-de'),ate=$('faixa-ate'),atalhos=[...document.querySelectorAll('#adv-faixa [data-de]')];
 const MAX_POS=2500,MAX_FAIXA=100;
 const limita=v=>Math.min(MAX_POS,Math.max(1,Math.round(Number(v))||1));
 function marcarAtalhos(){for(const b of atalhos)b.setAttribute('aria-pressed',String(Number(b.dataset.de)===Number(de.value)&&Number(b.dataset.ate)===Number(ate.value)));}
 function rotulo(){const {de:a,ate:b}=faixa;
  if(a===1&&(b===10||b===100))return {rot:`Top ${b}`,frase:`o Top ${b}`};
  if(a===b)return {rot:`${a}º`,frase:`o ${a}º`};return {rot:`${a}º ao ${b}º`,frase:`os times do ${a}º ao ${b}º`};}
 // Quantos times entram na faixa (quem estava sem time montado fica de fora), na nota de cima do tabuleiro.
 function contar(){const {n,estado}=infoFaixa();
  const base=!jogadores.length?'Na faixa, cada time fica na posição automática.':estado==='carregando'?'Buscando os times dessa faixa…':estado==='erro'?'Não deu para buscar os times acima do 100º agora.':n===0?'Nenhum jogador dessa faixa estava com time montado.':n===1?'1 time, na posição automática.':`${n} times, cada um na posição automática.`;
  $('advnota-texto').textContent=base;}
 // origem: o campo que a pessoa mexeu. Faixa com mais de 100 posições: o outro campo acompanha (trava de 100 adversários).
 function aplicarFaixa(origem){
  let a=limita(de.value),b=limita(ate.value);
  // O campo mexido manda (300 em "do" com "ao 100" vira 300 a 399, não 100 a 199); sem campo, as pontas trocam de lado.
  if(a>b){if(origem===de)b=Math.min(MAX_POS,a+MAX_FAIXA-1);else if(origem===ate)a=Math.max(1,b-MAX_FAIXA+1);else [a,b]=[b,a];}
  if(b-a>=MAX_FAIXA){if(origem===ate)a=b-MAX_FAIXA+1;else b=a+MAX_FAIXA-1;}
  de.value=String(a);ate.value=String(b);faixa={de:a,ate:b};marcarAtalhos();
  api()?.faixa({de:a,ate:b,...rotulo()});contar();desenharPrecisao();
 }
 for(const b of atalhos)b.addEventListener('click',()=>{de.value=b.dataset.de;ate.value=b.dataset.ate;aplicarFaixa();});
 for(const i of [de,ate]){i.addEventListener('input',marcarAtalhos);i.addEventListener('change',()=>aplicarFaixa(i));i.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();aplicarFaixa(i);}});}

 $('modo-um').addEventListener('click',()=>{if(modo!=='um')mostrarModo('um');});
 $('modo-faixa').addEventListener('click',()=>{if(modo!=='faixa')mostrarModo('faixa');});
 $('modo-fitas').addEventListener('click',()=>{if(modo!=='fitas')mostrarModo('fitas');});
 // Quem são as Fitas e de onde veio o seu time (a extensão põe no link o seu time da Fita mais recente).
 function iniciarFitas(){
  fitas=api()?.fitas?.()||null;if(!fitas)return;
  const data=ms=>{const d=new Date(ms);return `${d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})} às ${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`;};
  const n=fitas.length,recente=Math.max(...fitas.map(f=>f.em));
  $('fitas-info').textContent=`${n} ${n===1?'Fita':'Fitas'}, cada adversário na Formação real da luta. O seu time é o da Fita mais recente (${data(recente)}).`;
  $('modo-fitas').hidden=false;mostrarModo('fitas',false);
 }
 // Os times acima do 100º chegaram (ou não deu para buscar): a contagem e o tempo mudam.
 document.addEventListener('pi-faixa',()=>{if(modo==='faixa')contar();desenharPrecisao();});
 document.addEventListener('pi-adversarios',e=>{jogadores=e.detail||[];if(modo==='faixa')contar();desenharPrecisao();});
 // O comparador pode trocar o adversário por fora (endereço, clique numa linha do resultado): o campo acompanha.
 // A velocidade de cada simulação terminada (lutas por segundo neste PC): o tempo das opções passa a ser medido.
 document.addEventListener('pi-velocidade',e=>{const v=e.detail?.porSeg;if(!(v>0))return;velocidade.porSeg=velocidade.medida?(velocidade.porSeg+v)/2:v;velocidade.medida=true;
  try{localStorage.setItem(CHAVE_VEL,String(Math.round(velocidade.porSeg)));}catch{}desenharPrecisao();});
 document.addEventListener('pi-estado',e=>{const {modo:m,jogador,faixa:f}=e.detail;
  {const t=Math.max(1,e.detail.times||1);if(t!==times){times=t;desenharPrecisao();}}
  if(m==='adv'&&modo!=='um')mostrarModo('um',false);
  if(m==='top'&&e.detail.fonte==='fitas'){if(modo!=='fitas')mostrarModo('fitas',false);return;}
  if(m==='top'){if(f&&document.activeElement!==de&&document.activeElement!==ate){de.value=String(f.de);ate.value=String(f.ate);faixa={de:f.de,ate:f.ate};marcarAtalhos();}if(modo!=='faixa')mostrarModo('faixa',false);contar();}
  if(m==='adv'){const j=jogadores.find(x=>x.nick===jogador);atualNick=jogador||'';atualPos=j?j.posicao:e.detail.posicao??null;if(document.activeElement!==inp){inp.value=atualNick;mostrarPos(atualPos);}}});
 jogadores=api()?.jogadores()||[];
 iniciarFitas();
 desenharPrecisao();
})();
