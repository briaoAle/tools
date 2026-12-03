// Lutas do Comparador num processo à parte (Web Worker), para a página não travar. Usa o motor de luta (js/motor.js,
// versão em conferência com as fitas do Treinamento).
// Entrada: {t:'simular', id, n, confrontos:[{rotulo, a:[Pokémon], b:[Pokémon]}]}, com cada Pokémon como o motor pede
//   ({nome, tipos, nivel, nivelReal, stats, golpes, zmove, fisico, casa, alcance, ivSpeed, baseSpeed}).
// Saída: {t:'progresso', id, feitas, total}; no fim {t:'fim', id, resultados:[{rotulo, lutas, vitoriasA, duracaoMedia,
//   hpSobraA, porPokemon:{a:[P], b:[P]}}]}, com P = médias por luta {dano, recebido, abates, caiu (0–1),
//   tipoRecebido:{tipo, pct}}. {t:'cancelar', id} para.
// Melhor posição (js/melhor-posicao.js): {t:'preparar', base:[Pokémon sem casa], bs:[times adversários]} uma vez e
//   {t:'avaliar', id, cands:[[casas]], n, inicio, placar} → {t:'avaliado', id, r:[{s, pl}]}: a luta k joga contra
//   bs[k % bs.length], com o sorteio k (o mesmo para todos os candidatos).
'use strict';
// O motor com a versão que a página passou (?motor=), para não usar um motor antigo guardado no navegador.
{const v=new URLSearchParams(self.location.search).get('motor');importScripts('motor.js'+(v&&/^[0-9a-f]{8}$/.test(v)?'?v='+v:''));}
let cancelado=null,prep=null;
function avaliar({cands,n,inicio,placar}){
 return cands.map(casas=>{
  const a=prep.base.map((u,i)=>({...u,casa:casas[i]}));let s=0;const pl=placar?new Array(n):null;
  for(let i=0;i<n;i++){const k=inicio+i,l=self.PokeIdleMotor.lutar(a,prep.bs[k%prep.bs.length],(Math.imul(k,7919)+12345)>>>0),p=l.venceuA?1:l.empate?.5:0;s+=p;if(pl)pl[i]=p;}
  return {s,pl};
 });
}
self.onmessage=e=>{const m=e.data||{};if(m.t==='cancelar'){cancelado=m.id;return;}if(m.t==='preparar'){prep={base:m.base,bs:m.bs};return;}if(m.t==='avaliar'){try{postMessage({t:'avaliado',id:m.id,r:avaliar(m)});}catch(err){postMessage({t:'erro',id:m.id,msg:String(err?.message||err).slice(0,200)});}return;}if(m.t==='simular')simular(m).catch(err=>postMessage({t:'erro',id:m.id,msg:String(err?.message||err).slice(0,200)}));};
async function simular({id,n,confrontos}){
 cancelado=null;const total=n*confrontos.length,resultados=[];let feitas=0;
 for(const c of confrontos){
  const r={rotulo:c.rotulo,lutas:0,vitoriasA:0,empates:0,duracaoMedia:0,hpSobraA:0},placar=[];
  const acc=[...c.a,...c.b].map(()=>({dano:0,recebido:0,abates:0,caiu:0,tipos:{}}));
  let dur=0,sobra=0;
  for(let i=0;i<n;i++){
   const luta=self.PokeIdleMotor.lutar(c.a,c.b,(id*100003+i*7919+(c.semente??feitas)*1009)>>>0),ponto=luta.venceuA?1:luta.empate?.5:0;placar.push(ponto);
   r.lutas++;dur+=luta.ms/1000;
   r.vitoriasA+=ponto;if(luta.empate)r.empates++;
   if(luta.venceuA){const meus=luta.unidades.filter(u=>u.lado===0);sobra+=meus.reduce((s,u)=>s+Math.max(0,u.hp),0)/meus.reduce((s,u)=>s+u.hpMax,0);}
   luta.unidades.forEach((u,k)=>{const x=acc[k];x.dano+=u.est.dano;x.recebido+=u.est.recebido;x.abates+=u.est.abates;x.caiu+=u.est.caiu;for(const [t,v] of Object.entries(u.est.tipos))x.tipos[t]=(x.tipos[t]||0)+v;});
   if(++feitas%50===0){postMessage({t:'progresso',id,feitas,total});await new Promise(ok=>setTimeout(ok,0));if(cancelado===id){postMessage({t:'cancelado',id});return;}}
  }
  const media=x=>{const tot=Object.values(x.tipos).reduce((s,v)=>s+v,0),top=Object.entries(x.tipos).sort((a,b)=>b[1]-a[1])[0];
   return {dano:x.dano/n,recebido:x.recebido/n,abates:x.abates/n,caiu:x.caiu/n,tipoRecebido:top?{tipo:top[0],pct:tot?top[1]/tot:0}:null,tipos:Object.fromEntries(Object.entries(x.tipos).map(([t,v])=>[t,v/n]))};};
  r.duracaoMedia=dur/n;r.hpSobraA=r.vitoriasA?sobra/r.vitoriasA:0;r.porPokemon={a:acc.slice(0,c.a.length).map(media),b:acc.slice(c.a.length).map(media)};if(c.placar)r.placar=placar;resultados.push(r);
 }
 postMessage({t:'progresso',id,feitas:total,total});postMessage({t:'fim',id,resultados,motor:self.PokeIdleMotor.versao});
}
