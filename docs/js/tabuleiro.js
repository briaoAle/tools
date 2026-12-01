// Tabuleiro do PvP Ranqueado, com as regras do código público do jogo (shared/pvp-tabuleiro.mjs, versão 1.503.6),
// conferidas com as fitas do Treinamento em 01/12/2026: casas, giro do lado de cima, alcance pela espécie e casas
// automáticas. Lado 0 = o de baixo (o seu); lado 1 = o de cima (o adversário), que é o lado 0 girado.
(function(root){
 'use strict';
 const FILEIRAS=[{cy:13,de:12,ate:17},{cy:14,de:11,ate:18},{cy:15,de:11,ate:18},{cy:16,de:13,ate:16},{cy:17,de:13,ate:16}];
 const CASAS=[];FILEIRAS.forEach((f,fileira)=>{for(let cx=f.de;cx<=f.ate;cx++)CASAS.push({casa:CASAS.length,fileira,cx,cy:f.cy});});
 const girar=(cx,cy)=>({cx:29-cx,cy:25-cy});
 const F0=[2,3,1,4,0,5],F1=[9,10,8,11,7,12,6,13],F2_MIOLO=[17,18,16,19],F2_LADOS=[15,20],F2_PONTAS=[14,21],F2=[...F2_MIOLO,...F2_LADOS,...F2_PONTAS],F3=[23,24,22,25],F4=[27,28,26,29];
 const PRIORIDADE={1:[...F0,...F1,...F2,...F3,...F4],2:[...F1,...F2,...F0,...F3,...F4],3:[...F2_MIOLO,...F3,...F2_LADOS,...F4,...F2_PONTAS,...F1,...F0],4:[...F3,...F2,...F4,...F1,...F0]};
 // Alcance (1 corpo a corpo, 2 a 4 a distância) pelos stats base: folga = SP.ATK − max(ATK, HP).
 function alcance(b){const f=b[3]-Math.max(b[1],b[0]);return f<=0?1:f<25?2:f<50?3:4;}
 // Posição no mapa (cx, cy) da casa de um lado.
 function noMapa(casa,lado){const c=CASAS[casa];if(!c)return null;return lado===1?girar(c.cx,c.cy):{cx:c.cx,cy:c.cy};}
 // A casa do lado que fica na posição (cx, cy), ou null.
 function casaDaTile(cx,cy,lado){const p=lado===1?girar(cx,cy):{cx,cy};const c=CASAS.find(k=>k.cx===p.cx&&k.cy===p.cy);return c?c.casa:null;}
 // Casas automáticas do jogo (casasDaEquipe): quem pediu casa válida fica nela; o resto, na ordem do time, na primeira
 // casa livre da prioridade do seu alcance.
 function automaticas(pedidas,alcances){
  const saida=pedidas.map(()=>null),usadas=new Set();
  pedidas.forEach((c,i)=>{if(Number.isInteger(c)&&c>=0&&c<30&&!usadas.has(c)){saida[i]=c;usadas.add(c);}});
  pedidas.forEach((c,i)=>{if(saida[i]!=null)return;const livre=PRIORIDADE[alcances[i]||1].find(k=>!usadas.has(k));saida[i]=livre;usadas.add(livre);});
  return saida;
 }
 root.PokeIdleTabuleiro={CASAS,FILEIRAS,alcance,noMapa,casaDaTile,automaticas,colunas:[11,18],linhas:[8,17]};
})(typeof window==='object'?window:globalThis);
