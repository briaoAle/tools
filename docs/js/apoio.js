'use strict';
// Cartão "Apoie o projeto" (decidido com o usuário em 10/12/2026). Só no Precificador e no Simulador:
// - aparece 4 s depois do primeiro resultado da página (o preço; a régua de vitórias);
// - no máximo uma vez a cada 24 h por navegador (conta a partir de quando apareceu), já na primeira visita (20/12/2026);
// - se na hora houver outra coisa aberta ou rodando (janela, tutorial, ficha do Pokémon, simulação, arrasto), espera
//   ficar livre; se a pessoa sair antes, não conta como mostrado;
// - só sai quando a pessoa fecha (× ou Esc com o foco nele); "Apoiar" abre a doação e o cartão continua (20/12/2026).
// Visual (escolhido em 10/12/2026, proposta A): barra fina de uma linha, com coração, texto e botão dourado cheio. No
// computador fica centrada embaixo; até 820 px, no topo (embaixo tamparia o preço e as folhas do Simulador).
(()=>{
 const CHAVE_APOIO='apoio-cartao-v1';      // guardada no navegador: {ultimo} em ms
 const INTERVALO=24*60*60*1000,ESPERA=4000,LINK='https://livepix.gg/briao';
 const TEXTO='O site é gratuito, sem anúncios e feito por um jogador. Se ele te ajuda, você pode apoiar.';
 const SVG='http://www.w3.org/2000/svg',CORACAO='M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.1 5.2 3 1.6-1.9 3.1-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z';
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const ler=()=>{try{return JSON.parse(localStorage.getItem(CHAVE_APOIO))||{};}catch{return {};}};
 // Sem armazenamento não dá para respeitar as 24 h: não mostra.
 const gravar=v=>{try{localStorage.setItem(CHAVE_APOIO,JSON.stringify(v));return true;}catch{return false;}};

 const pode=()=>{const u=ler().ultimo;return !(u>0)||Date.now()-u>=INTERVALO;};

 // Resultado de cada ferramenta.
 function resultado(){
  const preco=document.getElementById('result'); // Precificador: o número do Preço justo aparece no cartão do resultado
  if(preco&&document.getElementById('ficha'))return {alvo:preco,pronto:()=>!!preco.querySelector('.vp-main .vp-num b')};
  const veredito=document.getElementById('veredito'); // Simulador: a régua ganha bom, ruim ou empate
  if(veredito)return {alvo:veredito,pronto:()=>!!veredito.querySelector('.gauge.bom,.gauge.ruim,.gauge.empate')&&!veredito.querySelector('.gauge.carregando')};
  return null;
 }
 const ocupado=()=>document.visibilityState!=='visible'||!!document.querySelector('dialog[open],.tour,.arenasim[aria-busy],body.arrastando-agora,#cmp-painel:not([hidden]),#lixeira:not([hidden])');
 const celular=()=>matchMedia('(max-width:820px)').matches;

 function mostrar(){
  if(!pode())return; // outra aba pode ter mostrado neste meio-tempo
  if(!gravar({ultimo:Date.now()}))return;
  const card=el('aside','apoio'),texto=el('p',null,TEXTO),link=el('a','apoio-link','Apoiar'),fechar=el('button','apoio-fechar','×');
  const icone=document.createElementNS(SVG,'svg'),traco=document.createElementNS(SVG,'path');
  icone.setAttribute('viewBox','0 0 24 24');icone.setAttribute('aria-hidden','true');icone.setAttribute('class','apoio-icone');traco.setAttribute('d',CORACAO);icone.append(traco);
  card.setAttribute('aria-label','Apoie o projeto');
  link.href=LINK;link.target='_blank';link.rel='noopener noreferrer';
  fechar.type='button';fechar.setAttribute('aria-label','Fechar');fechar.title='Fechar';
  card.append(icone,texto,link,fechar);document.body.append(card);
  // Entrada: desliza (de baixo no computador, de cima no celular) com um pequeno balanço; o botão dá um único pulso.
  const d=celular()?-1:1;
  // O easing vai em cada trecho (linha do tempo linear), para o balanço aparecer de fato perto dos 290 ms.
  card.animate?.([{opacity:0,transform:`translateY(${24*d}px) scale(.96)`,easing:'cubic-bezier(.22,1,.36,1)'},{opacity:1,transform:`translateY(${-4*d}px) scale(1.005)`,offset:.6,easing:'cubic-bezier(.45,0,.55,1)'},{opacity:1,transform:'none'}],{duration:480,easing:'linear'});
  link.animate?.([{transform:'scale(1)',boxShadow:'0 0 0 0 rgb(242 193 78 / .55)'},{transform:'scale(1.07)',boxShadow:'0 0 0 6px rgb(242 193 78 / .25)',offset:.4},{transform:'scale(1)',boxShadow:'0 0 0 12px rgb(242 193 78 / 0)'}],{duration:900,delay:650,easing:'ease-out'});

  // Foco: guarda de onde veio, para devolver ao fechar; Esc fecha quando o foco está no cartão.
  let volta=null,foco=false;
  card.addEventListener('focusin',e=>{if(!foco&&e.relatedTarget&&!card.contains(e.relatedTarget))volta=e.relatedTarget;foco=true;});
  card.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();sair();}});
  card.addEventListener('focusout',e=>{if(!card.contains(e.relatedTarget))foco=false;});
  fechar.addEventListener('click',sair);
  function sair(){
   if(!card.isConnected||card.classList.contains('saindo'))return;card.classList.add('saindo');
   if(card.contains(document.activeElement)){if(volta?.isConnected)volta.focus();else document.activeElement.blur();}
   const fim=()=>card.remove(),an=card.animate?.([{opacity:1,transform:'none'},{opacity:0,transform:`translateY(${14*d}px)`}],{duration:180,easing:'ease-in'});
   if(an)an.onfinish=fim;else fim();
  }
 }

 function iniciar(){
  if(!pode())return;
  const r=resultado();if(!r)return;
  let armado=false;
  const armar=()=>{
   if(armado||!r.pronto())return;armado=true;obs.disconnect();
   setTimeout(function tentar(){if(ocupado())setTimeout(tentar,500);else mostrar();},ESPERA);
  };
  const obs=new MutationObserver(armar);
  obs.observe(r.alvo,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class']});
  armar();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);else iniciar();
})();
