// Melhor posição do seu time no motor (02/12/2026): só as casas dos 5 que estão no tabuleiro mudam; o adversário (ou os
// times do top 100) fica como está. Busca local a partir da posição atual: em cada rodada, todos os vizinhos (um
// Pokémon numa casa livre, ou dois trocando de lugar) jogam poucas lutas, os melhores jogam mais e os finalistas jogam
// com sorteios novos contra a posição atual. Todos com o mesmo sorteio luta a luta, para a comparação ser justa. Só
// troca de posição quando o ganho passa da margem de 95%; no fim, a posição achada joga de novo contra a do começo, com
// sorteios novos, e só fica se ganhar.
// aoProgresso({fase:'busca',rodada,rodadas,feitas,total}) durante as rodadas e ({fase:'confere'}) antes da confirmação.
// avaliar(cands, n, inicio, placar) → Promise<[{s, pl}]>: para cada lista de casas, a soma dos pontos (vitória 1,
// empate 0,5) nas lutas inicio … inicio+n−1 e, com placar, os pontos luta a luta (no Simulador, js/luta-worker.js).
(function(root){
 'use strict';
 const CASAS=30;
 const chave=c=>c.join(',');
 function vizinhos(casas){
  const out=[],usadas=new Set(casas);
  casas.forEach((c,i)=>{for(let k=0;k<CASAS;k++)if(!usadas.has(k)){const n=casas.slice();n[i]=k;out.push(n);}});
  for(let i=0;i<casas.length;i++)for(let j=i+1;j<casas.length;j++){const n=casas.slice();n[i]=casas[j];n[j]=casas[i];out.push(n);}
  return out;
 }
 // Diferença pareada (b − a) luta a luta: média e margem de 95%.
 function diferenca(a,b){
  const n=a.length;let s=0,s2=0;for(let i=0;i<n;i++){const d=b[i]-a[i];s+=d;s2+=d*d;}
  const m=s/n,dp=Math.sqrt(Math.max(0,s2/n-m*m));return {media:m,margem:1.96*dp/Math.sqrt(n)};
 }
 const ETAPAS={adv:{peneira:[[60,15],[240,4]],final:1000,confirma:2000},top:{peneira:[[100,15],[400,4]],final:2000,confirma:3000}};
 async function buscar({inicial,avaliar,modo='adv',maxRodadas=5,aoProgresso=()=>{},parar=()=>false}){
  const E=ETAPAS[modo]||ETAPAS.adv,vistos=new Set([chave(inicial)]);
  let atual=inicial.slice(),rodada=0;
  // As finalistas de cada rodada, com os pontos luta a luta (04/12/2026): a luta i jogou contra o adversário
  // (inicio+i) % total de adversários. O Simulador usa para escolher posições por outros critérios além da média.
  const finais=new Map();
  const custoRodada=k=>{let t=0,c=k;for(const [n,fica] of E.peneira){t+=c*n;c=Math.min(c,fica);}return t+(c+1)*E.final;};
  while(rodada<maxRodadas){
   rodada++;let cands=vizinhos(atual).filter(c=>!vistos.has(chave(c)));if(!cands.length)break;
   const total=custoRodada(cands.length);let feitas=0;
   const passo=async(lista,n,inicio,placar)=>{const r=await avaliar(lista,n,inicio,placar);feitas+=lista.length*n;aoProgresso({fase:'busca',rodada,rodadas:maxRodadas,feitas,total});return r;};
   for(const [n,fica] of E.peneira){
    if(parar())return null;
    const r=await passo(cands,n,rodada*1e6,false);
    cands=cands.map((c,i)=>({c,s:r[i].s})).sort((a,b)=>b.s-a.s).slice(0,fica).map(x=>x.c);
   }
   for(const c of cands)vistos.add(chave(c));
   if(parar())return null;
   const r=await passo([atual,...cands],E.final,rodada*1e6+5e5,true);
   [atual,...cands].forEach((cc,i)=>finais.set(chave(cc),{casas:cc.slice(),pl:r[i].pl,inicio:rodada*1e6+5e5}));
   let melhor=1;for(let i=2;i<r.length;i++)if(r[i].s>r[melhor].s)melhor=i;
   const d=diferenca(r[0].pl,r[melhor].pl);
   if(d.media-d.margem<=0)break;
   atual=cands[melhor-1];
  }
  const finalistas=[...finais.values()];
  if(chave(atual)===chave(inicial))return {casas:inicial,melhorou:false,rodadas:rodada,finalistas};
  // Confirmação: a do começo contra a achada, com sorteios que a busca nunca usou.
  if(parar())return null;
  aoProgresso({fase:'confere'});
  const r=await avaliar([inicial,atual],E.confirma,9e8,true),d=diferenca(r[0].pl,r[1].pl),n=E.confirma;
  const antes=r[0].s/n,depois=r[1].s/n;
  return {casas:d.media-d.margem>0?atual:inicial,melhorou:d.media-d.margem>0,antes,depois,ganho:d.media,margem:d.margem,lutas:n,rodadas:rodada,finalistas};
 }
 root.PokeIdleMelhorPosicao={buscar,vizinhos,ETAPAS};
})(typeof window==='object'?window:globalThis);
