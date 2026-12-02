// Motor de luta do PvP Ranqueado no tabuleiro, versão 1 (01/12/2026), para o Comparador do Tools. Roda no navegador (num
// Web Worker, js/luta-worker.js) e no Node (o comparador com as fitas do Treinamento, pvp-ranqueado/analise).
// Regras, todas medidas (pvp-ranqueado/analise/RELATORIO.md e RELATORIO-FITAS.md) ou do código público do jogo:
//  - relógio de 250 ms; cada Pokémon age quando chega a vez dele, um de cada vez, em ordem sorteada a cada instante (v5,
//    02/12/2026: no jogo o dano vale na hora e quem cai não bate mais no instante — 6.038 mortes nas fitas, nenhuma
//    exceção —, e nenhum lado vem primeiro: em 47.297 instantes com golpes dos dois lados, A abriu 49%; o motor punha
//    sempre o lado A primeiro e dava a ele 9 pontos a mais, que sumiram no Treino v6);
//  - alvo: o inimigo vivo mais perto (distância de Chebyshev) entre os que algum golpe dele atinge; empate, o de menor
//    número (fitas de 02/12/2026: 99,8% dos 135.264 golpes);
//  - no alcance, bate; fora, anda 1 casa (sem diagonal, para uma casa livre) e pode bater 250 ms depois; o próximo
//    passo vem 500 ms depois do anterior (fitas: 100% de passos de 1 casa, 500 ms);
//  - golpe: o de maior power × ATK/DEF da categoria × eficácia^1,5 entre os prontos, pulando o que o alvo anula
//    (imunidade clássica); nenhum pronto, Investida (power 30, física, do 1º tipo, ou do 2º se o alvo anula o 1º)
//    (fitas 02/12/2026: 99,98%); Z-Move só se for de um tipo da espécie;
//  - intervalo entre golpes: 750 ms com IV de Speed ≥ 15, senão 1.000; Investida depois de Investida: 1.750 ms com
//    IV ≥ 25, senão 2.000 (logs: sem exceção);
//  - recarga do golpe × (1 − desconto da Speed), arredondada para cima no passo de 250 ms; Z-Move: 60 s, pronto no
//    começo (cooldown-golpes.mjs do jogo; logs);
//  - dano = 0,01121 × power × (ATK ÷ DEF ou SP.ATK ÷ SP.DEF, pela categoria) × nível PvP de quem bate × eficácia ×
//    sorteio uniforme de 0,915 a 1,085; golpe sem STAB × 2/3 (hipótese, confiança baixa);
//  - começo: cada um espera 750, 1.000, 1.250 ou 1.500 ms (17/26/29/28%, logs);
//  - fim: um lado sem ninguém de pé; no limite de 600 s (fitas do Treino v6: a luta sem dano possível parou aos 600 s),
//    vence a maior soma de HP de pé.
// Ainda NÃO entram: passivas (o topo joga quase só Megas, sem passiva) e o caminho exato quando alguém bloqueia.
(function(root){
 'use strict';
 const SE={FIRE:['GRASS','ICE','BUG','STEEL'],WATER:['FIRE','GROUND','ROCK'],ELECTRIC:['WATER','FLYING'],GRASS:['WATER','GROUND','ROCK'],ICE:['GRASS','GROUND','FLYING','DRAGON'],FIGHTING:['NORMAL','ICE','ROCK','DARK','STEEL'],POISON:['GRASS','FAIRY'],GROUND:['FIRE','ELECTRIC','POISON','ROCK','STEEL'],FLYING:['GRASS','FIGHTING','BUG'],PSYCHIC:['FIGHTING','POISON'],BUG:['GRASS','PSYCHIC','DARK'],ROCK:['FIRE','ICE','FLYING','BUG'],GHOST:['PSYCHIC','GHOST'],DRAGON:['DRAGON'],DARK:['PSYCHIC','GHOST'],STEEL:['ICE','ROCK','FAIRY'],FAIRY:['FIGHTING','DRAGON','DARK']};
 const NVE={NORMAL:['ROCK','STEEL'],FIRE:['FIRE','WATER','ROCK','DRAGON'],WATER:['WATER','GRASS','DRAGON'],ELECTRIC:['ELECTRIC','GRASS','DRAGON'],GRASS:['FIRE','GRASS','POISON','FLYING','BUG','DRAGON','STEEL'],ICE:['FIRE','WATER','ICE','STEEL'],FIGHTING:['POISON','FLYING','PSYCHIC','BUG','FAIRY'],POISON:['POISON','GROUND','ROCK','GHOST'],GROUND:['GRASS','BUG'],FLYING:['ELECTRIC','ROCK','STEEL'],PSYCHIC:['PSYCHIC','STEEL'],BUG:['FIRE','FIGHTING','POISON','FLYING','GHOST','STEEL','FAIRY'],ROCK:['FIGHTING','GROUND','STEEL'],GHOST:['DARK'],DRAGON:['STEEL'],DARK:['FIGHTING','DARK','FAIRY'],STEEL:['FIRE','WATER','ELECTRIC','STEEL'],FAIRY:['FIRE','POISON','STEEL']};
 const IMUNE={NORMAL:['GHOST'],FIGHTING:['GHOST'],ELECTRIC:['GROUND'],POISON:['STEEL'],GROUND:['FLYING'],PSYCHIC:['DARK'],GHOST:['NORMAL'],DRAGON:['FAIRY']};
 const MULT={'-2':1/6,'-1':1/3,0:1,1:2.5,2:5.5};
 const K=0.01121,PASSO=250,ANDAR=500,LIMITE=600000,SEM_STAB=2/3,PRIMEIRO_PASSO=500;
 const passos=(g,def)=>Math.max(-2,Math.min(2,def.reduce((s,t)=>s+(SE[g]?.includes(t)?1:0)-(NVE[g]?.includes(t)?1:0),0)));
 const imune=(g,def)=>def.some(t=>IMUNE[g]?.includes(t));
 // Tabuleiro: casas (cx, cy) do lado 0; o lado 1 é girado.
 const FILEIRAS=[{cy:13,de:12,ate:17},{cy:14,de:11,ate:18},{cy:15,de:11,ate:18},{cy:16,de:13,ate:16},{cy:17,de:13,ate:16}];
 const CASAS=[];FILEIRAS.forEach(f=>{for(let cx=f.de;cx<=f.ate;cx++)CASAS.push({cx,cy:f.cy});});
 const noMapa=(casa,lado)=>{const c=CASAS[casa];return lado===1?{cx:29-c.cx,cy:25-c.cy}:{cx:c.cx,cy:c.cy};};
 // Onde se anda (fitas de 02/12/2026, 6.729 passos em 448 fitas): só nas casas dos dois lados e na fileira do treinador
 // (cy 18: cx 13–14; espelhada, cy 7: cx 15–16). Nenhum passo caiu fora disso (cx 12 em cy 16–17, por exemplo); quem
 // está atrás de um aliado nessas pontas espera em vez de dar a volta por fora.
 const ANDAVEL=new Set();[...FILEIRAS,{cy:18,de:13,ate:14}].forEach(f=>{for(let cx=f.de;cx<=f.ate;cx++){ANDAVEL.add(cx*64+f.cy);ANDAVEL.add((29-cx)*64+25-f.cy);}});
 const andavel=(x,y)=>ANDAVEL.has(x*64+y);
 const cheb=(a,b)=>Math.max(Math.abs(a.cx-b.cx),Math.abs(a.cy-b.cy));
 // Desconto da recarga pela Speed (cooldown-golpes.mjs): potencial = Speed base ÷ 20 até 120, 6 + (base − 120) ÷ 40
 // acima, no máximo 7 (%); desconto = potencial × IV de Speed ÷ 32.
 function desconto(baseSpd,ivSpd){const pot=Math.min(7,baseSpd<=120?baseSpd/20:6+(baseSpd-120)/40);return pot*ivSpd/32/100;}
 // O jogo arredonda a recarga com desconto para ms (cooldownGolpeComSpeed) e o golpe sai no 1º passo de 250 ms depois
 // (fitas 02/12/2026: 9.207 pares Pokémon×golpe com o reuso mínimo exato e nenhum abaixo).
 const recarga=(ms,u)=>Math.ceil(Math.round(ms*(1-u.desconto))/PASSO)*PASSO;
 // Sorteio com semente (as lutas se repetem com a mesma semente).
 function sorteador(semente){let s=semente>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

 // Um Pokémon na luta. p: {nome, tipos, nivel (PvP), stats (no nível PvP), golpes [nome,tipo,cat,power,cd,nívelMín],
 // nivelReal, zmove, fisico, casa, alcance, ivSpeed, baseSpeed}.
 function unidade(p,lado,slot){
  const u={lado,slot,nome:p.nome,tipos:p.tipos,nivel:p.nivel,stats:p.stats,alcance:p.alcance,hpMax:Math.round(p.stats.hp*12*1.5),
   pos:noMapa(p.casa,lado),desconto:desconto(p.baseSpeed??0,p.ivSpeed??1),intervalo:(p.ivSpeed??1)>=15?750:1000,investidaIntervalo:(p.ivSpeed??1)>=25?1750:2000};
  u.hp=u.hpMax;u.vivo=true;
  u.golpes=(p.golpes||[]).filter(m=>(m[5]??1)<=(p.nivelReal??9999)).map(m=>({nome:m[0],tipo:m[1],fisico:m[2]!==1,power:m[3],cd:m[4],pronto:0}));
  // Z-Move só de um tipo da própria espécie: nas fitas, Z de outro tipo nunca sai (Mega Charizard Y com Z DRAGON e
  // Mega Gyarados com Z FLYING: 30 Pokémon, 0 usos; os Z do próprio tipo saem em todas as espécies).
  if(p.zmove&&p.tipos.includes(p.zmove))u.golpes.push({nome:`Z-Move ${p.zmove}`,tipo:p.zmove,fisico:!!p.fisico,power:1800,cd:60000,pronto:0,z:true});
  u.investida={nome:'Investida',tipo:p.tipos[0],fisico:true,power:30};
  // Investida: do 1º tipo; se o alvo anula esse tipo, do 2º (fitas: 51.268 de 51.268).
  u.investidaDe=(alvo)=>imune(p.tipos[0],alvo.tipos)&&p.tipos[1]?{...u.investida,tipo:p.tipos[1]}:u.investida;
  u.investidaPronta=0;
  // Tipos dos golpes que tem (para o alvo: não mira quem anula todos eles; fitas de 02/12/2026).
  u.tiposGolpe=[...new Set([...u.golpes.map(g=>g.tipo),u.investida.tipo])];
  u.est={dano:0,recebido:0,abates:0,caiu:0,tipos:{},golpes:{},primeiro:null,morte:null};
  return u;
 }
 // Escolha do golpe: power × (ATK ÷ DEF ou SP.ATK ÷ SP.DEF, pela categoria) × eficácia^1,5 (fitas 02/12/2026: 99,98%
 // de 84.472 golpes sem passiva; power × eficácia acertava 96,6%).
 const valorGolpe=(a,d,g)=>g.power*(g.fisico?a.stats.atk/Math.max(1,d.stats.def):a.stats.spAtk/Math.max(1,d.stats.spDef))*Math.pow(MULT[passos(g.tipo,d.tipos)],1.5);
 function dano(a,d,g,rnd){
  const ataque=g.fisico?a.stats.atk:a.stats.spAtk,defesa=g.fisico?d.stats.def:d.stats.spDef;
  const stab=a.tipos.includes(g.tipo)?1:SEM_STAB;
  return Math.max(1,Math.round(K*g.power*(ataque/Math.max(1,defesa))*a.nivel*MULT[passos(g.tipo,d.tipos)]*stab*(0.915+0.17*rnd())));
 }
 // O 1º passo do caminho mais curto (4 direções, só casas livres da área) até uma casa a até `alcance` do alvo, ou
 // null. Empate entre caminhos: a ordem dos vizinhos — para a frente, depois +x, depois −x, por último para trás, nos dois
 // lados (fitas de 02/12/2026: entre +x e −x empatados, +x em 75 de 76; frente × lado, frente em ~90%).
 function caminho(u,alvo,ocupada){
  const viz=u.lado===1?[[0,1],[1,0],[-1,0],[0,-1]]:[[0,-1],[1,0],[-1,0],[0,1]];
  const chave=(x,y)=>x*64+y,origem=chave(u.pos.cx,u.pos.cy),pai=new Map([[origem,null]]),fila=[[u.pos.cx,u.pos.cy]];
  for(let i=0;i<fila.length;i++){
   const [x,y]=fila[i];
   if(i>0&&Math.max(Math.abs(x-alvo.foto.cx),Math.abs(y-alvo.foto.cy))<=u.alcance){
    let k=chave(x,y);while(pai.get(k)!==origem)k=pai.get(k);return {cx:Math.floor(k/64),cy:k%64};
   }
   for(const [dx,dy] of viz){const nx=x+dx,ny=y+dy,k=chave(nx,ny);if(!andavel(nx,ny)||pai.has(k)||ocupada(nx,ny,u))continue;pai.set(k,chave(x,y));fila.push([nx,ny]);}
  }
  return null;
 }
 // Uma luta. ladoA e ladoB: listas de Pokémon (ver unidade). Devolve {venceuA, ms, motivo, unidades}.
 function lutar(ladoA,ladoB,semente=1,registro=null){
  const rnd=sorteador(semente),us=[...ladoA.map((p,i)=>unidade(p,0,i)),...ladoB.map((p,i)=>unidade(p,1,5+i))];
  // Atraso do 1º golpe (fitas, 3.263 Pokémon que bateram sem andar antes: 18/29/27,5/25,5%).
  const ATRASO=[[.18,750],[.47,1000],[.745,1250],[1,1500]];
  // inicio: a hora em que o Pokémon começa a agir; golpe: quando pode bater de novo; passo: quando pode andar de novo;
  // ultimoGolpe: anda só 250 ms depois de bater (fitas de 01/12/2026).
  for(const u of us){const r=rnd();u.inicio=ATRASO.find(([c])=>r<c)[1];u.golpePronto=u.inicio;u.passoPronto=PRIMEIRO_PASSO;u.ultimoGolpe=-Infinity;}
  const ocupada=(x,y,eu)=>us.some(o=>o!==eu&&o.vivo&&o.pos.cx===x&&o.pos.cy===y);
  let t=0;
  for(;t<=LIMITE;t+=PASSO){
   // Todos decidem pela foto do começo do instante (alvo, distância, caminho), como no jogo: nas fitas, quem anda no
   // mesmo quadro ainda é visto onde estava (02/12/2026). A ocupação das casas é a de agora.
   for(const u of us)u.foto=u.pos;
   const ordem=us.slice();for(let i=ordem.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));const x=ordem[i];ordem[i]=ordem[j];ordem[j]=x;}
   for(const u of ordem){
    // O 1º passo é aos 500 ms para todos; o atraso sorteado (inicio) só segura o 1º golpe (148 fitas, 02/12/2026).
    if(!u.vivo)continue;
    const inimigos=us.filter(o=>o.vivo&&o.lado!==u.lado);if(!inimigos.length)break;
    // Alvo: o mais perto entre os que algum golpe dele atinge (pula quem anula todos os tipos dos golpes dele, como
    // Psychic × Dark); se todos anulam, o mais perto de todos. Fitas: 99,8% dos golpes (v3: 98,2%).
    const atingiveis=inimigos.filter(o=>!u.tiposGolpe.every(tp=>imune(tp,o.tipos)));
    let alvo=null,dmin=Infinity;for(const o of (atingiveis.length?atingiveis:inimigos)){const d=cheb(u.foto,o.foto);if(d<dmin||(d===dmin&&o.slot<alvo.slot)){dmin=d;alvo=o;}}
    if(dmin<=u.alcance){
     // No alcance: bate quando puder e não anda enquanto espera.
     if(t<u.golpePronto)continue;
     // Golpe: o de maior power × eficácia entre os prontos, sem os que o alvo anula; senão, Investida.
     let g=null,melhor=-1;
     for(const x of u.golpes){if(x.pronto>t||imune(x.tipo,alvo.tipos))continue;const v=valorGolpe(u,alvo,x);if(v>melhor){melhor=v;g=x;}}
     if(!g){if(t<u.investidaPronta)continue;g=u.investidaDe(alvo);u.investidaPronta=t+u.investidaIntervalo;}
     else g.pronto=t+recarga(g.cd,u);
     const v=Math.min(alvo.hp,dano(u,alvo,g,rnd));
     u.est.golpes[g.nome]=(u.est.golpes[g.nome]||0)+1;u.est.primeiro??=t;registro?.push({t,golpe:g.nome,de:u.slot,para:alvo.slot,dano:v,hp:alvo.hp});
     alvo.hp-=v;u.est.dano+=v;alvo.est.recebido+=v;alvo.est.tipos[g.tipo]=(alvo.est.tipos[g.tipo]||0)+v;
     if(alvo.hp<=0){alvo.vivo=false;alvo.est.caiu=1;alvo.est.morte=t;u.est.abates++;}
     u.golpePronto=t+u.intervalo;u.ultimoGolpe=t;
    }else{
     // Fora do alcance: 1 passo pelo caminho mais curto até uma casa de onde alcança o alvo, contornando quem está
     // no caminho; 500 ms entre passos, 250 ms depois do último golpe; pode bater 250 ms depois do passo.
     if(t<u.passoPronto||t<u.ultimoGolpe+PASSO)continue;
     const passo=caminho(u,alvo,ocupada);
     if(passo){registro?.push({t,passo:[passo.cx,passo.cy],de:u.slot,alvo:alvo.slot});u.pos=passo;u.passoPronto=t+ANDAR;u.golpePronto=Math.max(u.golpePronto,t+PASSO);}
     else u.passoPronto=t+PASSO;
    }
   }
   const vivosA=us.some(u=>u.vivo&&u.lado===0),vivosB=us.some(u=>u.vivo&&u.lado===1);
   if(!vivosA||!vivosB)return {venceuA:vivosA,empate:!vivosA&&!vivosB,ms:t,motivo:'wipe',unidades:us};
  }
  const hp=l=>us.filter(u=>u.lado===l&&u.vivo).reduce((s,u)=>s+u.hp,0);
  return {venceuA:hp(0)>hp(1),empate:hp(0)===hp(1),ms:LIMITE,motivo:'tempo',unidades:us};
 }
 root.PokeIdleMotor={lutar,versao:5};
 if(typeof module==='object'&&module.exports)module.exports=root.PokeIdleMotor;
})(typeof self!=='undefined'?self:typeof window!=='undefined'?window:globalThis);
