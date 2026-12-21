'use strict';
// Cartão "Apoie o projeto" (decidido com o usuário em 10/12/2026). Só no Precificador e no Simulador:
// - aparece 4 s depois do primeiro resultado da página (o preço; a régua de vitórias);
// - nunca na primeira sessão deste navegador, e no máximo uma vez a cada 2 dias (conta a partir de quando apareceu);
// - se na hora houver outra coisa aberta ou rodando (janela, tutorial, ficha do Pokémon, simulação, arrasto), espera
//   ficar livre; se a pessoa sair antes, não conta como mostrado;
// - some sozinho em 30 s; o mouse em cima pausa a contagem e um toque no cartão a para; "Apoiar" e "Fechar" não mudam
//   o prazo (não há como saber se a pessoa apoiou de fato).
// Visual (escolhido em 10/12/2026, proposta A): barra fina de uma linha, com coração, texto e botão dourado cheio. No
// computador fica centrada embaixo; até 820 px, no topo (embaixo tamparia o preço e as folhas do Simulador).
(()=>{
 const CHAVE_APOIO='apoio-cartao-v1';      // guardada no navegador: {desde, ultimo} em ms
 const CHAVE_SESSAO='apoio-sessao-v1';     // guardada só nesta aba: '1' na primeira sessão deste navegador, '0' nas outras
 const INTERVALO=2*24*60*60*1000,ESPERA=4000,DURACAO=30000,LINK='https://livepix.gg/briao';
 const TEXTO='O site é gratuito, sem anúncios e feito por um jogador. Se ele te ajuda, você pode apoiar.';
 const SVG='http://www.w3.org/2000/svg',CORACAO='M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.1 5.2 3 1.6-1.9 3.1-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z';
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const ler=()=>{try{return JSON.parse(localStorage.getItem(CHAVE_APOIO))||{};}catch{return {};}};
 const gravar=v=>{try{localStorage.setItem(CHAVE_APOIO,JSON.stringify(v));}catch{}};

 // Primeira sessão: a marca da sessão é gravada uma vez por aba; recarregar a página não muda a resposta.
 let primeira=true;
 try{
  const s=sessionStorage.getItem(CHAVE_SESSAO);
  if(s==null){const d=ler();primeira=!d.desde;if(!d.desde){d.desde=Date.now();gravar(d);}sessionStorage.setItem(CHAVE_SESSAO,primeira?'1':'0');}
  else primeira=s==='1';
 }catch{primeira=true;} // sem armazenamento não dá para respeitar o prazo: não mostra
 const pode=()=>{if(primeira)return false;const u=ler().ultimo;return !(u>0)||Date.now()-u>=INTERVALO;};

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
  gravar({...ler(),ultimo:Date.now()});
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

  // Contagem de 30 s: pausa com o mouse em cima ou com o foco dentro; um toque para de vez.
  let resta=DURACAO,inicio=Date.now(),timer=setTimeout(sair,resta),parado=false,mouse=false,foco=false;
  const pausar=()=>{if(timer==null)return;clearTimeout(timer);timer=null;resta-=Date.now()-inicio;};
  const seguir=()=>{if(parado||mouse||foco||timer!=null||!card.isConnected)return;inicio=Date.now();timer=setTimeout(sair,Math.max(resta,1500));};
  card.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){mouse=true;pausar();}});
  card.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){mouse=false;seguir();}});
  card.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'){parado=true;pausar();}});
  // Foco: guarda de onde veio, para devolver ao fechar; Esc fecha quando o foco está no cartão.
  let volta=null;
  card.addEventListener('focusin',e=>{if(!foco&&e.relatedTarget&&!card.contains(e.relatedTarget))volta=e.relatedTarget;foco=true;pausar();});
  card.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();sair();}});
  card.addEventListener('focusout',e=>{if(!card.contains(e.relatedTarget)){foco=false;seguir();}});
  fechar.addEventListener('click',sair);
  link.addEventListener('click',()=>setTimeout(sair,0));
  function sair(){
   pausar();parado=true;if(!card.isConnected||card.classList.contains('saindo'))return;card.classList.add('saindo');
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
