// Tutorial do Simulador (03/12/2026). Um tour em 9 passos (Seu time, Adversário, Tabuleiro, Simular, Melhor posição, Ficha, Candidato, Resultado, Fraquezas): um cartão sobre a página, com a área do passo marcada e o
// resto escurecido; embaixo, Anterior, Seguinte e Pular, e o passo (3/9). Nos textos, [Nome] vira um botãozinho com a
// cara do botão de verdade (só para achar o botão; não é clicável). Abre pelo "?" ao lado do título e, na primeira
// visita, por um aviso que pergunta se a pessoa quer ver (a marca fica neste navegador). Com o seu lado vazio (ou, nos passos do resultado, sem
// simulação para o tabuleiro de agora), o Simulador monta um exemplo (o 2º contra o 1º do top 100) e desfaz no fim.
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const EASE='cubic-bezier(.23,1,.32,1)';
 // Trocar o "v1" faz o aviso da primeira visita voltar para todos (quando o tutorial mudar muito).
 const CHAVE_TUTORIAL='simulador-tutorial-v1';
 const FORA=['header.top','.pagehead','#arena','footer'];
 const api=()=>window.PokeIdleTutorial;
 const visivel=e=>e&&!e.hidden&&e.getClientRects().length>0;
 const ve=(...ids)=>ids.map(i=>typeof i==='string'?document.querySelector(i):i).filter(visivel);

 let exemplo=null,desfazer=null;
 const PASSOS=[
  {titulo:'Seu time',alvo:()=>ve($('addA')?.closest('.ladobar'),'.nickbar'),
   texto:'Digite seu nick e use [Puxar meu time]. Sem time no Ranqueado, use [Adicionar] e cole as fichas do jogo.'},
  {titulo:'Adversário',alvo:()=>ve('.advbloco'),
   texto:'Escolha contra quem simular: um jogador do top 100 ou uma faixa do ranking. Na Precisão, mais lutas dão um resultado mais exato e levam mais tempo.'},
  // Com o seu lado vazio, o exemplo é montado aqui: daqui em diante Simular e Melhor posição já têm um time.
  {titulo:'Tabuleiro',time:true,alvo:()=>ve('#tabuleiro',$('addA')?.closest('.ladobar')),
   texto:'Seu time fica embaixo, o adversário em cima. Clique numa casa vazia para adicionar um Pokémon, arraste um (ou clique nele e depois na casa) para mudar de casa e use [Posicionar] para uma posição automática, montada pela característica de cada Pokémon. Quem não está numa casa fica no banco (até 25), nos cantos e abaixo do tabuleiro.'},
  {titulo:'Simular',alvo:()=>ve('#simular'),
   texto:'Roda as lutas com as regras do Ranqueado e mostra quanto seu time vence.'},
  {titulo:'Melhor posição',alvo:()=>ve('#melhorA'),
   texto:'Procura as casas em que seu time mais vence e muda o tabuleiro. Dá para desfazer.'},
  // Ficha fechada: marca a casa do Pokémon cuja ficha abre no passo seguinte.
  {titulo:'Ficha',time:true,aba:'aba-sim',alvo:()=>ve(api()?.casaFicha?.()),
   texto:'Clique num Pokémon para abrir a ficha dele. Nela você muda nível, qualidade, IV, refino e Z-Move.'},
  // Ficha aberta, escurecida como o resto; só o botão do Candidato (ou a fileira da casa, se já houver um) fica claro.
  {titulo:'Candidato',time:true,ficha:true,painel:()=>$('cmp-painel'),
   alvo:()=>ve([...document.querySelectorAll('#ficha button')].find(b=>b.textContent==='Adicionar Candidato')||$('ficha-vaga')),
   texto:()=>api()?.temCand?.()
    ?'Na ficha, a fileira "Nesta casa" mostra o titular e os Candidatos da casa. [Adicionar Candidato] põe mais um, do banco ou de uma ficha colada. O [Simular] joga todas as combinações e mostra os times do que mais vence ao que menos vence.'
    :'Na ficha, [Adicionar Candidato] põe outras opções para essa casa, do banco ou de uma ficha colada. Dá para ter Candidatos em várias casas: o [Simular] joga todas as combinações e mostra os times do que mais vence ao que menos vence.'},
  // Resultado contra uma faixa (qualquer tamanho): a tabela de times no lugar da tabela por Pokémon. Com Candidatos
  // (05/12/2026), o texto fala da lista dos times.
  {titulo:'Resultado',alvo:()=>ve('#veredito'),aba:'aba-sim',resultado:true,
   texto:()=>document.querySelector('#veredito .timestab')
    ?'Com Candidatos, a lista mostra os times do que mais vence ao que menos vence e a diferença sobre o titular. Clique num time para ver os números dele e use [Usar este time] para pôr no tabuleiro.'
    :document.querySelector('#veredito .toptab')
    ?'Sua % de vitórias contra a faixa e contra cada time. Clique num jogador da tabela para carregar o time dele.'
    :'Sua % de vitórias e, por Pokémon, o dano causado, o recebido e quanto ele cai.'},
  {titulo:'Fraquezas',alvo:()=>ve('#fraq'),aba:'aba-fraq',resultado:true,
   texto:'Os tipos de golpe que mais machucam seu time e o que trocar.'},
 ];

 let aberto=false,fichaAberta=false,passo=0,raiz,foco,card,titulo,texto,nota,ind,indLido,bAnt,bSeg,bPular,voltar=null,quadro=0,ocupado=false,sair=false,rolagem=0,extra=0,olho=null;
 // O foco fica nos botões (Seguinte de início): Enter repetido percorre o tour. O leitor de tela ouve cada passo pela
 // região viva (título, "passo 3 de 9", texto). Setas esquerda/direita também trocam de passo; Esc fecha.
 function montar(){
  raiz=el('div','tour');foco=el('div','tour-foco');foco.setAttribute('aria-hidden','true');
  card=el('section','tour-card');card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-labelledby','tour-titulo');card.setAttribute('aria-describedby','tour-texto');card.tabIndex=-1;
  const corpo=el('div','tour-corpo');corpo.setAttribute('aria-live','polite');corpo.setAttribute('aria-atomic','true');
  const cab=el('div','tour-cab');ind=el('span','tour-passo');ind.setAttribute('aria-hidden','true');indLido=el('span','sr');titulo=el('h2',null);titulo.id='tour-titulo';cab.append(titulo,indLido,ind);
  texto=el('p','tour-texto');texto.id='tour-texto';nota=el('p','tour-nota');nota.hidden=true;corpo.append(cab,texto,nota);
  const pe=el('div','tour-pe');bPular=el('button','tour-pular','Pular');bAnt=el('button',null,'Anterior');bSeg=el('button','principal','Seguinte');
  for(const b of [bPular,bAnt,bSeg])b.type='button';
  const dir=el('div','tour-nav');dir.append(bAnt,bSeg);pe.append(bPular,dir);
  card.append(corpo,pe);raiz.append(foco,card);
  // Clique no escurecido não faz nada e não tira o foco do cartão (as setas e o Enter continuam valendo).
  raiz.addEventListener('mousedown',e=>{if(!card.contains(e.target))e.preventDefault();});
  bPular.addEventListener('click',()=>fechar());bAnt.addEventListener('click',()=>ir(passo-1));bSeg.addEventListener('click',()=>passo>=PASSOS.length-1?fechar():ir(passo+1));
 }
 // [Nome] no texto vira um botãozinho; o resto, texto.
 function pintar(s){texto.replaceChildren(...String(s).split(/\[([^\]]+)\]/).map((x,i)=>i%2?el('span','tour-btn',x):x));}
 // Fecha a ficha do passo "Candidato" e devolve a página ao estado do tour (fechar a ficha solta o inert dela).
 function fecharFicha(){if(!fichaAberta)return;fichaAberta=false;const pn=$('cmp-painel');if(pn){pn.inert=false;pn.classList.remove('tour-folga');}api()?.fecharFicha?.();
  if(aberto)for(const q of FORA)for(const e of document.querySelectorAll(q))e.inert=true;}
 function teclas(e){
  if(!aberto)return;
  if(e.key==='Escape'){e.preventDefault();fechar();}
  else if(e.key==='ArrowRight'){e.preventDefault();if(passo<PASSOS.length-1)ir(passo+1);}
  else if(e.key==='ArrowLeft'){e.preventDefault();ir(passo-1);}
  else if(e.key==='Tab'){const f=[bPular,bAnt,bSeg].filter(b=>!b.disabled&&!b.hidden),i=f.indexOf(document.activeElement);if(!f.length)return;
   if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus();}else if(!e.shiftKey&&(i<0||i===f.length-1)){e.preventDefault();f[0].focus();}}
 }
 const celular=()=>innerWidth<821;
 function uniao(es){let r=null;for(const e of es){const b=e.getBoundingClientRect();r=r?{left:Math.min(r.left,b.left),top:Math.min(r.top,b.top),right:Math.max(r.right,b.right),bottom:Math.max(r.bottom,b.bottom)}:{left:b.left,top:b.top,right:b.right,bottom:b.bottom};}return r;}
 // Põe a área do passo na tela (rolar só quando pedido) e o cartão ao lado dela; no celular, o cartão fica embaixo.
 function posicionar(rolar){
  const p=PASSOS[passo],es=p.alvo(),pn=p.painel?.(),cx=pn&&visivel(pn)?pn:null;let r=uniao(es);const vw=document.documentElement.clientWidth,vh=innerHeight,cel=celular();
  if(cx)rolar=false;card.classList.toggle('folha',cel);card.classList.remove('livre');
  const ch=card.offsetHeight,cw=card.offsetWidth,M=12,G=14;
  // No celular, espaço embaixo da página do tamanho do cartão: a área do fim da página também sobe até o topo.
  if(rolar)extra=0;document.body.style.paddingBottom=cel?`${ch+24+extra}px`:cx?'160px':'';
  if(r&&rolar){const util=cel?vh-ch-2*M:vh-2*M,h=r.bottom-r.top;
   const dy=cel||h>util?r.top-M-6:r.top-(vh-h)/2;
   // Se a página acaba antes de a área chegar ao topo, o espaço embaixo cresce o que falta.
   if(cel){const falta=scrollY+dy-(document.documentElement.scrollHeight-vh);if(falta>0){extra=Math.ceil(falta);document.body.style.paddingBottom=`${ch+24+extra}px`;}}
   if(Math.abs(dy)>2){window.scrollBy({top:dy,behavior:'instant'});r=uniao(es);}}
  if(!r){foco.style.cssText='left:50%;top:50%;width:0;height:0';}
  else{const P=6;foco.style.left=`${r.left-P}px`;foco.style.top=`${r.top-P}px`;foco.style.width=`${r.right-r.left+2*P}px`;foco.style.height=`${r.bottom-r.top+2*P}px`;}
  // Com a ficha aberta, no celular o cartão fica logo acima do botão marcado; no computador, ao lado da ficha.
  if(cel){card.style.left='';card.style.top='';if(cx&&r){const ty=r.top-G-ch;if(ty>=M){card.classList.add('livre');card.style.setProperty('--ty',`${Math.round(ty)}px`);}}return;}
  // Na coluna do tabuleiro, o cartão fica à direita da coluna inteira (não cobre o botão vizinho do passo seguinte).
  const cl=(v,a,b)=>Math.max(a,Math.min(b,v)),col=es[0]?.closest('.arenaboard')?.getBoundingClientRect();let x,y;
  if(!r){x=(vw-cw)/2;y=(vh-ch)/2;}
  else if(cx){const b=cx.getBoundingClientRect();if(b.right+G+cw<=vw-M){x=b.right+G;y=cl(r.bottom+4-ch,M,vh-ch-M);}else if(b.left-G-cw>=M){x=b.left-G-cw;y=cl(r.bottom+4-ch,M,vh-ch-M);}else{x=cl(r.left,M,vw-cw-M);y=Math.max(M,r.top-G-ch);}}
  else if(col&&col.right+G+cw<=vw-M){x=col.right+G;y=cl(r.top,M,vh-ch-M);}
  else if(r.right+G+cw<=vw-M){x=r.right+G;y=cl(r.top,M,vh-ch-M);}
  else if(r.left-G-cw>=M){x=r.left-G-cw;y=cl(r.top,M,vh-ch-M);}
  else if(r.bottom+G+ch<=vh-M){y=r.bottom+G;x=cl(r.left,M,vw-cw-M);}
  else if(r.top-G-ch>=M){y=r.top-G-ch;x=cl(r.left,M,vw-cw-M);}
  else{x=vw-cw-M;y=vh-ch-M;}
  card.style.left=`${Math.round(x)}px`;card.style.top=`${Math.round(y)}px`;
 }
 const seguir=()=>{if(!aberto||quadro)return;quadro=requestAnimationFrame(()=>{quadro=0;if(aberto)posicionar(false);});};
 async function ir(n){
  if(ocupado||n<0||n>=PASSOS.length)return;ocupado=true;passo=n;const p=PASSOS[n];
  // Os passos do resultado: um exemplo quando não há simulação para o tabuleiro de agora (uma vez por tour).
  if(p.resultado&&!exemplo&&!desfazer){exemplo='montando';bSeg.disabled=bAnt.disabled=true;card.focus({preventScroll:true});texto.textContent='Montando um exemplo…';desfazer=await api()?.exemplo?.()||null;exemplo=desfazer?'sim':'nao';}
  // Passos que precisam do seu time no tabuleiro: com o seu lado vazio, o exemplo entra aqui.
  if(p.time&&api()?.ladoVazio?.()&&!desfazer){exemplo='montando';bSeg.disabled=bAnt.disabled=true;card.focus({preventScroll:true});texto.textContent='Montando um exemplo…';desfazer=await api()?.exemplo?.()||null;exemplo=desfazer?'sim':'nao';}
  // Ficha: fecha ao sair do passo; ao entrar, abre (fica sob o escurecimento, com o botão do Candidato claro).
  if(!p.ficha)fecharFicha();
  else{if(!fichaAberta&&api()?.ficha?.()){fichaAberta=true;const pn=$('cmp-painel');if(pn){pn.inert=true;pn.classList.add('tour-folga');await Promise.all((pn.getAnimations?.({subtree:true})||[]).map(a=>a.finished.catch(()=>{})));}}
   if(!celular())document.body.style.paddingBottom='160px';p.alvo()[0]?.scrollIntoView({block:'center'});}
  if(p.aba)api()?.aba(p.aba);
  const ultimoPasso=n===PASSOS.length-1;
  ind.textContent=`${n+1}/${PASSOS.length}`;indLido.textContent=`, passo ${n+1} de ${PASSOS.length}. `;titulo.textContent=p.titulo;pintar(typeof p.texto==='function'?p.texto():p.texto);
  const semNada=p.resultado&&exemplo==='nao'&&!document.querySelector('#veredito .gauge:not(.empty):not(.carregando),#veredito .faixas');
  nota.hidden=!semNada;nota.textContent='Aparece aqui quando a simulação ou a busca terminar.';
  bAnt.disabled=n===0;bSeg.disabled=false;bSeg.textContent=ultimoPasso?'Concluir':'Seguinte';bPular.hidden=ultimoPasso;
  posicionar(true);card.animate?.([{opacity:.4,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:180,easing:EASE});
  const a=document.activeElement;if(!card.contains(a)||a===card||a.disabled||a.hidden)bSeg.focus({preventScroll:true});
  ocupado=false;if(sair){sair=false;fechar();}
 }
 function abrir(){
  if(aberto)return;if(!raiz)montar();aberto=true;sair=false;rolagem=scrollY;voltar=visivel(document.activeElement)&&document.activeElement!==document.body?document.activeElement:botao;exemplo=null;desfazer=null;
  // A ficha (ou a janela de adicionar) aberta fica por cima do tabuleiro e esconderia a área marcada: fecha antes.
  for(const id of ['ficha-fechar','dlg-fechar']){const b=$(id);if(visivel(b))b.click();}
  for(const q of FORA)for(const e of document.querySelectorAll(q))e.inert=true;
  document.body.append(raiz);raiz.animate?.([{opacity:0},{opacity:1}],{duration:200,easing:EASE});
  addEventListener('resize',seguir);addEventListener('scroll',seguir,{passive:true});document.addEventListener('keydown',teclas);
  if(typeof ResizeObserver==='function'&&$('arena')){olho=new ResizeObserver(seguir);olho.observe($('arena'));}
  ir(0);
 }
 async function fechar(){
  if(!aberto)return;if(ocupado){sair=true;texto.textContent='Fechando…';return;}
  aberto=false;removeEventListener('resize',seguir);removeEventListener('scroll',seguir);document.removeEventListener('keydown',teclas);olho?.disconnect();olho=null;document.body.style.paddingBottom='';
  for(const q of FORA)for(const e of document.querySelectorAll(q))e.inert=false;
  const fim=()=>raiz.remove();const an=raiz.animate?.([{opacity:1},{opacity:0}],{duration:160,easing:EASE});if(an)an.onfinish=fim;else fim();
  fecharFicha();api()?.aba('aba-sim');if(desfazer){const d=desfazer;desfazer=null;await d();}
  window.scrollTo({top:rolagem,behavior:'instant'});voltar?.focus?.({preventScroll:true});if(document.activeElement===document.body)botao?.focus({preventScroll:true});
 }

 // O "?" ao lado do título e o aviso da primeira visita: um cartão igual ao do tour, no centro da tela, com o "?"
 // marcado (como a área de um passo), para a pessoa ver onde o tutorial fica. No celular, o cartão fica embaixo, como no tour.
 const botao=$('tour-abrir');botao?.addEventListener('click',abrir);
 (()=>{const box=$('tour-convite'),sim=$('tour-convite-sim'),nao=$('tour-convite-nao'),marca=box?.querySelector('.convite-foco');if(!box||!sim||!nao||typeof box.showModal!=='function')return;
  let visto=false;try{visto=localStorage.getItem(CHAVE_TUTORIAL)==='1';}catch{}
  if(visto)return;
  let ver=false;
  const por=()=>{if(!box.open)return;const cel=celular(),r=visivel(botao)?botao.getBoundingClientRect():null,vw=document.documentElement.clientWidth;
   box.classList.toggle('folha',cel);
   if(marca){marca.hidden=!r;if(r){const P=5;marca.style.left=`${r.left-P}px`;marca.style.top=`${r.top-P}px`;marca.style.width=`${r.width+2*P}px`;marca.style.height=`${r.height+2*P}px`;}}
   if(cel){box.style.left='';box.style.top='';return;}
   const cw=box.offsetWidth,ch=box.offsetHeight;
   box.style.left=`${Math.round((vw-cw)/2)}px`;box.style.top=`${Math.round((innerHeight-ch)/2)}px`;};
  box.addEventListener('close',()=>{try{localStorage.setItem(CHAVE_TUTORIAL,'1');}catch{}removeEventListener('resize',por);document.documentElement.classList.remove('travado');if(ver)abrir();});
  sim.addEventListener('click',()=>{ver=true;box.close();});nao.addEventListener('click',()=>box.close());
  box.addEventListener('click',e=>{if(e.target!==box||e.button!==0)return;const r=box.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close();});
  document.documentElement.classList.add('travado');window.scrollTo(0,0);box.showModal();por();addEventListener('resize',por);
  box.animate?.([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});})();
})();
