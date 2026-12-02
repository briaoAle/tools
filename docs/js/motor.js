// Motor de luta do PvP Ranqueado no tabuleiro, versão 1 (01/12/2026), para o Comparador do Tools. Roda no navegador (num
// Web Worker, js/luta-worker.js) e no Node (o comparador com as fitas do Treinamento, pvp-ranqueado/analise).
// Regras, todas medidas (pvp-ranqueado/analise/RELATORIO.md e RELATORIO-FITAS.md) ou do código público do jogo:
//  - relógio de 250 ms; cada Pokémon age quando chega a vez dele;
//  - alvo: o inimigo vivo mais perto (distância de Chebyshev); empate, o de menor número (fitas: 99,8% e 99,2%);
//  - no alcance, bate; fora, anda 1 casa (sem diagonal, para uma casa livre) e pode bater 250 ms depois; o próximo
//    passo vem 500 ms depois do anterior (fitas: 100% de passos de 1 casa, 500 ms);
//  - golpe: o de maior power × eficácia entre os prontos, pulando o que o alvo anula (imunidade clássica); nenhum
//    pronto, Investida (power 30, física, do 1º tipo) (logs: 96,9%);
//  - intervalo entre golpes: 750 ms com IV de Speed ≥ 15, senão 1.000; Investida depois de Investida: 1.750 ms com
//    IV ≥ 25, senão 2.000 (logs: sem exceção);
//  - recarga do golpe × (1 − desconto da Speed), arredondada para cima no passo de 250 ms; Z-Move: 60 s, pronto no
//    começo (cooldown-golpes.mjs do jogo; logs);
//  - dano = 0,01121 × power × (ATK ÷ DEF ou SP.ATK ÷ SP.DEF, pela categoria) × nível PvP de quem bate × eficácia ×
//    sorteio uniforme de 0,915 a 1,085; golpe sem STAB × 2/3 (hipótese, confiança baixa);
//  - começo: cada um espera 750, 1.000, 1.250 ou 1.500 ms (17/26/29/28%, logs);
//  - fim: um lado sem ninguém de pé; no limite de 300 s, vence a maior soma de HP de pé (o teto real não é conhecido;
//    nenhuma partida do topo chegou a ele).
// Ainda NÃO entram: passivas (o topo joga quase só Megas, sem passiva) e o caminho exato quando alguém bloqueia.
(function(root){
 'use strict';
 const SE={FIRE:['GRASS','ICE','BUG','STEEL'],WATER:['FIRE','GROUND','ROCK'],ELECTRIC:['WATER','FLYING'],GRASS:['WATER','GROUND','ROCK'],ICE:['GRASS','GROUND','FLYING','DRAGON'],FIGHTING:['NORMAL','ICE','ROCK','DARK','STEEL'],POISON:['GRASS','FAIRY'],GROUND:['FIRE','ELECTRIC','POISON','ROCK','STEEL'],FLYING:['GRASS','FIGHTING','BUG'],PSYCHIC:['FIGHTING','POISON'],BUG:['GRASS','PSYCHIC','DARK'],ROCK:['FIRE','ICE','FLYING','BUG'],GHOST:['PSYCHIC','GHOST'],DRAGON:['DRAGON'],DARK:['PSYCHIC','GHOST'],STEEL:['ICE','ROCK','FAIRY'],FAIRY:['FIGHTING','DRAGON','DARK']};
 const NVE={NORMAL:['ROCK','STEEL'],FIRE:['FIRE','WATER','ROCK','DRAGON'],WATER:['WATER','GRASS','DRAGON'],ELECTRIC:['ELECTRIC','GRASS','DRAGON'],GRASS:['FIRE','GRASS','POISON','FLYING','BUG','DRAGON','STEEL'],ICE:['FIRE','WATER','ICE','STEEL'],FIGHTING:['POISON','FLYING','PSYCHIC','BUG','FAIRY'],POISON:['POISON','GROUND','ROCK','GHOST'],GROUND:['GRASS','BUG'],FLYING:['ELECTRIC','ROCK','STEEL'],PSYCHIC:['PSYCHIC','STEEL'],BUG:['FIRE','FIGHTING','POISON','FLYING','GHOST','STEEL','FAIRY'],ROCK:['FIGHTING','GROUND','STEEL'],GHOST:['DARK'],DRAGON:['STEEL'],DARK:['FIGHTING','DARK','FAIRY'],STEEL:['FIRE','WATER','ELECTRIC','STEEL'],FAIRY:['FIRE','POISON','STEEL']};
 const IMUNE={NORMAL:['GHOST'],FIGHTING:['GHOST'],ELECTRIC:['GROUND'],POISON:['STEEL'],GROUND:['FLYING'],PSYCHIC:['DARK'],GHOST:['NORMAL'],DRAGON:['FAIRY']};
 const MULT={'-2':1/6,'-1':1/3,0:1,1:2.5,2:5.5};
 const K=0.01121,PASSO=250,ANDAR=500,LIMITE=300000,SEM_STAB=2/3,PRIMEIRO_PASSO=500;
 const passos=(g,def)=>Math.max(-2,Math.min(2,def.reduce((s,t)=>s+(SE[g]?.includes(t)?1:0)-(NVE[g]?.includes(t)?1:0),0)));
 const imune=(g,def)=>def.some(t=>IMUNE[g]?.includes(t));
 // Tabuleiro: casas (cx, cy) do lado 0; o lado 1 é girado. A área de caminhada: cx 11–18, cy 7–18 (hipótese).
 const FILEIRAS=[{cy:13,de:12,ate:17},{cy:14,de:11,ate:18},{cy:15,de:11,ate:18},{cy:16,de:13,ate:16},{cy:17,de:13,ate:16}];
 const CASAS=[];FILEIRAS.forEach(f=>{for(let cx=f.de;cx<=f.ate;cx++)CASAS.push({cx,cy:f.cy});});
 const noMapa=(casa,lado)=>{const c=CASAS[casa];return lado===1?{cx:29-c.cx,cy:25-c.cy}:{cx:c.cx,cy:c.cy};};
 const AREA={x0:11,x1:18,y0:7,y1:18};
 const cheb=(a,b)=>Math.max(Math.abs(a.cx-b.cx),Math.abs(a.cy-b.cy));
 // Desconto da recarga pela Speed (cooldown-golpes.mjs): potencial = Speed base ÷ 20 até 120, 6 + (base − 120) ÷ 40
 // acima, no máximo 7 (%); desconto = potencial × IV de Speed ÷ 32.
 function desconto(baseSpd,ivSpd){const pot=Math.min(7,baseSpd<=120?baseSpd/20:6+(baseSpd-120)/40);return pot*ivSpd/32/100;}
 const recarga=(ms,u)=>Math.ceil(ms*(1-u.desconto)/PASSO)*PASSO;
 // Sorteio com semente (as lutas se repetem com a mesma semente).
 function sorteador(semente){let s=semente>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

 // Um Pokémon na luta. p: {nome, tipos, nivel (PvP), stats (no nível PvP), golpes [nome,tipo,cat,power,cd,nívelMín],
 // nivelReal, zmove, fisico, casa, alcance, ivSpeed, baseSpeed}.
 function unidade(p,lado,slot){
  const u={lado,slot,nome:p.nome,tipos:p.tipos,nivel:p.nivel,stats:p.stats,alcance:p.alcance,hpMax:Math.round(p.stats.hp*12*1.5),
   pos:noMapa(p.casa,lado),desconto:desconto(p.baseSpeed??0,p.ivSpeed??1),intervalo:(p.ivSpeed??1)>=15?750:1000,investidaIntervalo:(p.ivSpeed??1)>=25?1750:2000};
  u.hp=u.hpMax;u.vivo=true;
  u.golpes=(p.golpes||[]).filter(m=>(m[5]??1)<=(p.nivelReal??9999)).map(m=>({nome:m[0],tipo:m[1],fisico:m[2]!==1,power:m[3],cd:m[4],pronto:0}));
  if(p.zmove)u.golpes.push({nome:`Z-Move ${p.zmove}`,tipo:p.zmove,fisico:!!p.fisico,power:1800,cd:60000,pronto:0,z:true});
  u.investida={nome:'Investida',tipo:p.tipos[0],fisico:true,power:30};
  u.investidaPronta=0;
  u.est={dano:0,recebido:0,abates:0,caiu:0,tipos:{},golpes:{},primeiro:null,morte:null};
  return u;
 }
 function dano(a,d,g,rnd){
  const ataque=g.fisico?a.stats.atk:a.stats.spAtk,defesa=g.fisico?d.stats.def:d.stats.spDef;
  const stab=a.tipos.includes(g.tipo)?1:SEM_STAB;
  return Math.max(1,Math.round(K*g.power*(ataque/Math.max(1,defesa))*a.nivel*MULT[passos(g.tipo,d.tipos)]*stab*(0.915+0.17*rnd())));
 }
 // O 1º passo do caminho mais curto (4 direções, só casas livres da área) até uma casa a até `alcance` do alvo, ou
 // null. Empate entre caminhos: a ordem dos vizinhos. O lado de cima (1) prefere descer e ir para +x, o de baixo (0)
 // subir e ir para −x (o mesmo espelhado; nas fitas, o lado de cima contornou pela direita). Hipótese a conferir.
 function caminho(u,alvo,ocupada){
  const viz=u.lado===1?[[0,1],[1,0],[-1,0],[0,-1]]:[[0,-1],[-1,0],[1,0],[0,1]];
  const chave=(x,y)=>x*64+y,origem=chave(u.pos.cx,u.pos.cy),pai=new Map([[origem,null]]),fila=[[u.pos.cx,u.pos.cy]];
  for(let i=0;i<fila.length;i++){
   const [x,y]=fila[i];
   if(i>0&&Math.max(Math.abs(x-alvo.foto.cx),Math.abs(y-alvo.foto.cy))<=u.alcance){
    let k=chave(x,y);while(pai.get(k)!==origem)k=pai.get(k);return {cx:Math.floor(k/64),cy:k%64};
   }
   for(const [dx,dy] of viz){const nx=x+dx,ny=y+dy,k=chave(nx,ny);if(nx<AREA.x0||nx>AREA.x1||ny<AREA.y0||ny>AREA.y1||pai.has(k)||ocupada(nx,ny,u))continue;pai.set(k,chave(x,y));fila.push([nx,ny]);}
  }
  return null;
 }
 // Uma luta. ladoA e ladoB: listas de Pokémon (ver unidade). Devolve {venceuA, ms, motivo, unidades}.
 function lutar(ladoA,ladoB,semente=1,registro=null){
  const rnd=sorteador(semente),us=[...ladoA.map((p,i)=>unidade(p,0,i)),...ladoB.map((p,i)=>unidade(p,1,5+i))];
  const ATRASO=[[.17,750],[.43,1000],[.72,1250],[1,1500]];
  // inicio: a hora em que o Pokémon começa a agir; golpe: quando pode bater de novo; passo: quando pode andar de novo;
  // ultimoGolpe: anda só 250 ms depois de bater (fitas de 01/12/2026).
  for(const u of us){const r=rnd();u.inicio=ATRASO.find(([c])=>r<c)[1];u.golpePronto=u.inicio;u.passoPronto=PRIMEIRO_PASSO;u.ultimoGolpe=-Infinity;}
  const ocupada=(x,y,eu)=>us.some(o=>o!==eu&&o.vivo&&o.pos.cx===x&&o.pos.cy===y);
  let t=0;
  for(;t<=LIMITE;t+=PASSO){
   // Todos decidem pela foto do começo do instante (alvo, distância, caminho), como no jogo: nas fitas, quem anda no
   // mesmo quadro ainda é visto onde estava (02/12/2026). A ocupação das casas é a de agora.
   for(const u of us)u.foto=u.pos;
   for(const u of us){
    // O 1º passo é aos 500 ms para todos; o atraso sorteado (inicio) só segura o 1º golpe (148 fitas, 02/12/2026).
    if(!u.vivo)continue;
    const inimigos=us.filter(o=>o.vivo&&o.lado!==u.lado);if(!inimigos.length)break;
    let alvo=null,dmin=Infinity;for(const o of inimigos){const d=cheb(u.foto,o.foto);if(d<dmin||(d===dmin&&o.slot<alvo.slot)){dmin=d;alvo=o;}}
    if(dmin<=u.alcance){
     // No alcance: bate quando puder e não anda enquanto espera.
     if(t<u.golpePronto)continue;
     // Golpe: o de maior power × eficácia entre os prontos, sem os que o alvo anula; senão, Investida.
     let g=null,melhor=-1;
     for(const x of u.golpes){if(x.pronto>t||imune(x.tipo,alvo.tipos))continue;const v=x.power*MULT[passos(x.tipo,alvo.tipos)];if(v>melhor){melhor=v;g=x;}}
     if(!g){if(t<u.investidaPronta)continue;g=u.investida;u.investidaPronta=t+u.investidaIntervalo;}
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
   if(!vivosA||!vivosB)return {venceuA:vivosA,ms:t,motivo:'wipe',unidades:us};
  }
  const hp=l=>us.filter(u=>u.lado===l&&u.vivo).reduce((s,u)=>s+u.hp,0);
  return {venceuA:hp(0)>hp(1),ms:LIMITE,motivo:'tempo',unidades:us};
 }
 root.PokeIdleMotor={lutar,versao:3};
 if(typeof module==='object'&&module.exports)module.exports=root.PokeIdleMotor;
})(typeof self!=='undefined'?self:typeof window!=='undefined'?window:globalThis);
