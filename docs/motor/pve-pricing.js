// Motor do preço: vendas → curva do mercado por PvE + vendas da família (gerado automaticamente; não edite).
(function(root){
'use strict';
const B=root.PokeIdleMarketBonuses;
const STATS=['hp','atk','def','spAtk','spDef','speed'];
const MIN_PRICE=2,LEVEL_BAND=.5,MIN_MARKET=30,ITEM_DAYS=3,FAR_ITEM_DAYS=5,DAY_MS=86400000,SAO_PAULO_MS=-3*3600000,LATE_READ_MS=2*3600000;
const MEGA=70014,MEGA_SHINY=70015,PER_ADDON=10;
const day=at=>new Date(at+SAO_PAULO_MS).toISOString().slice(0,10);
const yes=v=>v===true||v===1||v==='true';
const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
function itemQuotes(itemPrices){
 const by=new Map();
 for(const r of itemPrices||[])if(r.currency==='orb'&&r.price>0){if(!by.has(r.itemId))by.set(r.itemId,[]);by.get(r.itemId).push({t:Date.parse(r.day+'T12:00:00-03:00'),price:r.price});}
 const near=(itemId,at,maxDays)=>{let best=null;for(const q of by.get(itemId)||[]){const d=Math.abs(q.t-at);if(d<=maxDays*DAY_MS&&(!best||d<best.d))best={d,price:q.price};}return best&&{price:best.price,far:best.d>ITEM_DAYS*DAY_MS};};
 const quote=(itemId,at)=>near(itemId,at,ITEM_DAYS)?.price??null;quote.near=near;return quote;
}
function speciesLookup(central){const byName=new Map();for(const e of central.species.values())if(!byName.has(norm(e.n)))byName.set(norm(e.n),e.id);return (id,name)=>central.species.has(Number(id))?Number(id):byName.get(norm(name))??null;}
const megaBase=(central,e)=>e?.megaBase??(e&&e.id>=3000&&e.id<4000&&/^Mega /i.test(e.n)?e.id-3000:null);
function attackIv(e,ivs){
 const atk=e?.b?.[1]||0,spAtk=e?.b?.[3]||0,share=atk+spAtk>0?atk/(atk+spAtk):.5;
 if(Math.abs(share-.5)>.03+1e-9)return share>.5?ivs.atk:ivs.spAtk;
 const lo=Math.min(ivs.atk,ivs.spAtk),hi=Math.max(ivs.atk,ivs.spAtk);return Math.round((2*lo+hi)/3*100)/100;
}
const megaUnitOf=quote=>(shiny,at)=>quote.near(shiny?MEGA_SHINY:MEGA,at,FAR_ITEM_DAYS)?.price??0;
const quoteNowOf=(quote,at)=>id=>quote.near(id,at,FAR_ITEM_DAYS)?.price??null;
const BIAS_CUTS=[4,4.5],biasBand=nota=>!(nota>=BIAS_CUTS[0])?0:nota<BIAS_CUTS[1]?1:2;
function biasFor(correcao,shiny,nota){
 const f=shiny?undefined:correcao?.normal?.faixas?.[biasBand(nota)];if(Number.isFinite(f))return f;
 const g=correcao?.[shiny?'shiny':'normal']?.bias;
 return Number.isFinite(g)?g:Number.isFinite(correcao?.bias)?correcao.bias:undefined;
}
const notaOf=r=>r?.mega&&Number.isFinite(r.notaBase)?r.notaBase:r?.nota;
function describe(central,p){
 if(!p||!STATS.every(k=>Number.isInteger(p.ivs?.[k])&&p.ivs[k]>=1&&p.ivs[k]<=32)||!Number.isFinite(p.quality)||!Number.isInteger(p.potencia)||!(p.level>0))return null;
 if(STATS.some(k=>Number(p.refino?.[k])>0))return null;
 const e=central.species.get(Number(p.speciesId));if(!e)return null;
 const base=megaBase(central,e),mega=central.species.has(base);
 const clean={...B.clean(p),refino:{},speciesId:mega?base:e.id},final=central.evaluate(clean,false).final;
 if(!final?.pve||final.pve<=0)return null;
 const addons=[];
 if(p.tmElemental)addons.push({id:B.Z_FRAGMENT,label:'Z-Move '+String(p.tmElemental).toUpperCase(),quantity:PER_ADDON});
 if(yes(p.tmAoe))addons.push({id:B.AOE_FRAGMENT,label:'AoE',quantity:PER_ADDON});
 if(mega)addons.push({id:p.shiny===true?MEGA_SHINY:MEGA,label:p.shiny===true?'Mega Shiny':'Mega',quantity:PER_ADDON});
 return {pve:final.pve,family:final.id,familyName:final.name,shiny:p.shiny===true,level:p.level,addons,mega,
  ivAtaque:attackIv(central.species.get(final.id),p.ivs),notaBase:mega&&Number.isFinite(final.grade)?final.grade:null};
}
function prepare(central,sales,itemPrices){
 const quote=itemQuotes(itemPrices),find=speciesLookup(central),rows=[],skipped={};
 const skip=r=>{skipped[r]=(skipped[r]||0)+1;};
 for(const s of sales){
  if(s.currency!=='orb'){skip('coins');continue;}
  const speciesId=find(s.speciesId??s.ficha?.speciesId,s.name);if(speciesId==null){skip('espécie desconhecida');continue;}
  const refined=STATS.some(k=>Number(s.ficha?.refino?.[k])>0);
  const d=describe(central,{...s.ficha,refino:{},speciesId});if(!d){skip('ficha incompleta');continue;}
  let addons=0,far=false;for(const a of d.addons){const q=quote.near(a.id,s.at,FAR_ITEM_DAYS);if(!q){addons=null;break;}addons+=q.price*a.quantity;far||=q.far;}
  if(addons==null){skip('sem cotação dos Adicionais');continue;}
  const base=s.price-addons;if(!(base>0)){skip('Adicionais acima do preço');continue;}
  const uncertain=far||(!!s.ficha?.tmElemental||yes(s.ficha?.tmAoe))&&s.fichaOrigem!=='anuncio'&&!(s.readAt>=s.at&&s.readAt-s.at<=LATE_READ_MS);
  const ficha={level:d.level,potencia:s.ficha.potencia,quality:s.ficha.quality,shiny:d.shiny,ivs:s.ficha.ivs,tmElemental:s.ficha.tmElemental||null,tmAoe:yes(s.ficha.tmAoe)},nf=!d.mega&&typeof central.nota==='function'?central.nota(d.family,ficha):null;
  rows.push({at:s.at,price:s.price,base,logBase:Math.log(base),addons,hasAddons:d.addons.length>0,mega:d.addons.some(a=>a.id===MEGA||a.id===MEGA_SHINY),pve:d.pve,family:d.family,familyName:d.familyName,shiny:d.shiny,level:d.level,speciesId,name:s.speciesChanged&&central.species.get(speciesId)?.n||s.name,nota:Number.isFinite(s.ficha?.nota)?s.ficha.nota:null,notaBase:d.notaBase,notaF:Number.isFinite(nf)?nf:null,ivAtaque:d.ivAtaque,uncertain,refined,zmove:!!s.ficha?.tmElemental,aoe:yes(s.ficha?.tmAoe),ficha});
 }
 return {rows,skipped};
}
function pav(points){
 const sorted=[...points].sort((a,b)=>a.x-b.x),blocks=[];
 for(const p of sorted){const last=blocks.at(-1);if(last&&last.hi===p.x){last.sum+=p.y;last.n++;}else blocks.push({sum:p.y,n:1,lo:p.x,hi:p.x});while(blocks.length>1){const b=blocks.at(-1),a=blocks.at(-2);if(a.sum/a.n<=b.sum/b.n)break;a.sum+=b.sum;a.n+=b.n;a.hi=b.hi;blocks.pop();}}
 return blocks.map(b=>({lo:b.lo,hi:b.hi,y:b.sum/b.n}));
}
function at(curve,x){
 if(!curve.length)return null;
 const mid=c=>(c.lo+c.hi)/2;if(x<=mid(curve[0]))return curve[0].y;const last=curve.at(-1);if(x>=mid(last))return last.y;
 for(let i=0;i<curve.length-1;i++){const a=curve[i],b=curve[i+1];if(x<=mid(b)){const t=(x-mid(a))/(mid(b)-mid(a));return a.y+t*(b.y-a.y);}}
 return last.y;
}
const nearLevel=(a,b)=>Math.abs(Math.log2(a/b))<=LEVEL_BAND;
const quantile=(xs,q)=>{const s=[...xs].sort((a,b)=>a-b),n=(s.length-1)*q,i=Math.floor(n);return s[i]+(s[Math.ceil(n)]-s[i])*(n-i);};
function estimate(target,rows,{k=5,variant='factor',addons=0}={}){
 if(!target||addons==null)return null;
 const sameShiny=rows.filter(r=>r.shiny===target.shiny),near=sameShiny.filter(r=>nearLevel(r.level,target.level)),market=near.length>=MIN_MARKET?near:sameShiny;
 if(market.length<3)return null;
 const curve=pav(market.map(r=>({x:r.pve,y:r.logBase}))),m=at(curve,target.pve);
 const familyAll=sameShiny.filter(r=>r.family===target.family),familyNear=familyAll.filter(r=>nearLevel(r.level,target.level)),family=familyNear.length>=3?familyNear:familyAll;
 const residuals=family.map(r=>r.logBase-at(curve,r.pve)),n=family.length,w=k===Infinity||!n?0:n/(n+k);
 let center=m,speciesPart=null;
 if(variant==='curve'){if(n>=3){speciesPart=at(pav(family.map(r=>({x:r.pve,y:r.logBase}))),target.pve);center=(1-w)*m+w*speciesPart;}}
 else if(n){speciesPart=residuals.reduce((s,x)=>s+x,0)/n;center=m+w*speciesPart;}
 const weight=variant==='curve'&&n<3?0:w;
 const spread=n>=8?residuals.map(x=>x-(variant==='factor'?speciesPart:0)):market.map(r=>r.logBase-at(curve,r.pve));
 const lo=quantile(spread,.25)-quantile(spread,.5),hi=quantile(spread,.75)-quantile(spread,.5);
 const price=x=>Math.max(MIN_PRICE,Math.round(Math.exp(x)+addons));
 return {low:price(center+lo),median:price(center),high:price(center+hi),base:Math.exp(center),addons,weight,familyCount:n,marketCount:market.length,familyName:target.familyName,
  sources:{family:family.length,market:market.length,levelNear:near.length>=MIN_MARKET},
  uncertain:{family:family.filter(r=>r.uncertain).length,market:market.filter(r=>r.uncertain).length}};
}
const NEIGHBORS={megaConf:{soNormal:true},megaBand:{meia:.11,soNormal:true},megaCurve:{parte:.25,soShiny:true},megaQuoteNow:{soShiny:true},mixNota:{de:6,ate:7.2,meioDe:6.8,soShiny:true},familyK:2,maxShare:.3,layers:[1,.2,.05,.01],levelSigma:.8,levelSigmaShiny:1.6,megaWeight:.2,pveSigma:.15,notaSigma:.3,halfLifeDays:14,minWeight:1e-5,bias:Math.log(1.09),refinedWeight:1,uncertainPlain:1};
const CONFIDENCE={minVendas:5,priorK:10,step:5};
function priorFor(correcao,target){const v=correcao?.acerto?.[(target?.shiny?'shiny':'normal')+(target?.mega?'Mega':'')];return Number.isFinite(v)?v:undefined;}
function marketLine(points){
 const n=points.length,m=k=>points.reduce((s,p)=>s+p[k],0)/n,mx=m('x'),ml=m('l'),my=m('y');let xx=0,ll=0,xl=0,xy=0,ly=0;
 for(const p of points){const dx=p.x-mx,dl=p.l-ml,dy=p.y-my;xx+=dx*dx;ll+=dl*dl;xl+=dx*dl;xy+=dx*dy;ly+=dl*dy;}
 const det=xx*ll-xl*xl;let b=det>1e-9?(xy*ll-ly*xl)/det:0,c=det>1e-9?(ly*xx-xy*xl)/det:0;
 if(b<0){b=0;c=ll>1e-9?Math.max(0,ly/ll):0;}if(c<0){c=0;b=xx>1e-9?Math.max(0,xy/xx):0;}
 return (x,l)=>my+b*(x-mx)+c*(l-ml);
}
function marketFit(same){
 const L=same.filter(r=>Number.isFinite(notaOf(r)));
 if(L.length<MIN_MARKET){const line=marketLine(same.map(r=>({x:Math.log(r.pve),l:Math.log(r.level),y:r.logBase}))),g=(x,l)=>line(x,l);g.level=l=>line(0,l)-line(0,0);return g;}
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length,ivs=L.map(r=>r.ivAtaque).filter(Number.isFinite),ivMean=ivs.length?mean(ivs):0;
 const y=L.map(r=>r.logBase),X={pve:L.map(r=>Math.log(r.pve)),nota:L.map(notaOf),iv:L.map(r=>Number.isFinite(r.ivAtaque)?r.ivAtaque:ivMean),level:L.map(r=>Math.log(r.level))},n=L.length;
 const a0=mean(y),f={pve:()=>0,nota:()=>0,iv:()=>0,level:()=>0};
 const line=(xs,ys)=>{const mx=mean(xs),my=mean(ys);let sxy=0,sxx=0;for(let i=0;i<n;i++){sxy+=(xs[i]-mx)*(ys[i]-my);sxx+=(xs[i]-mx)**2;}const k=sxx>1e-9?Math.max(0,sxy/sxx):0;return x=>k*(x-mx);};
 const curve=(xs,ys)=>{const c=pav(xs.map((x,i)=>({x,y:ys[i]})));return x=>at(c,x);};
 for(let pass=0;pass<6;pass++)for(const k of ['pve','nota','iv','level']){
  const others=Object.keys(f).filter(j=>j!==k),res=y.map((v,i)=>v-a0-others.reduce((s,j)=>s+f[j](X[j][i]),0));
  const g=(k==='pve'?line:curve)(X[k],res),m=mean(X[k].map(g));f[k]=x=>g(x)-m;
 }
 const notaMean=mean(X.nota);
 const g=(x,l,nota,iv)=>a0+f.pve(x)+f.nota(Number.isFinite(nota)?nota:notaMean)+f.iv(Number.isFinite(iv)?iv:ivMean)+f.level(l);g.level=l=>f.level(l);return g;
}
function weightedQuantile(points,q){const s=[...points].sort((a,b)=>a.v-b.v),total=s.reduce((t,p)=>t+p.w,0);let acc=0;for(const p of s){acc+=p.w;if(acc>=q*total)return p.v;}return s.at(-1).v;}
function weightedQuantiles(points,qs){const s=[...points].sort((a,b)=>a.v-b.v),total=s.reduce((t,p)=>t+p.w,0);
 return qs.map(q=>{let acc=0;for(const p of s){acc+=p.w;if(acc>=q*total)return p.v;}return s.at(-1).v;});}
function confidence(list,prior){
 let W=0,W2=0,H=0;for(const {w,hit}of list){W+=w;W2+=w*w;if(hit)H+=w;}
 const neff=W?W*W/W2:0;if(!(neff>=CONFIDENCE.minVendas))return {percent:null,few:true,neff};
 const medido=H/W,k=CONFIDENCE.priorK,chance=Number.isFinite(prior)?(medido*neff+k*prior)/(neff+k):medido,s=CONFIDENCE.step;
 return {percent:Math.min(95,Math.max(5,Math.round(chance*100/s)*s)),few:false,chance,medido,neff};
}
function influence(pts,W){const by=new Map();for(const p of pts)if(p.layer===0)by.set(p.r,(by.get(p.r)||0)+p.w);return [...by].map(([r,w])=>({r,share:w/W,closeness:w})).sort((a,b)=>b.share-a.share).slice(0,30);}
const SAME=new WeakMap();
function sameOf(rows,shiny){
 let c=SAME.get(rows);if(!c||c.n!==rows.length){c={n:rows.length,by:new Map()};SAME.set(rows,c);}
 let s=c.by.get(shiny);if(!s){s={list:rows.filter(r=>r.shiny===shiny),fam:new Map(),unc:null};c.by.set(shiny,s);}
 return s;
}
function arraysOf(s){
 if(s.arr)return s.arr;
 const L=s.list,n=L.length,pve=new Float64Array(n),level=new Float64Array(n),at=new Float64Array(n),nota=new Float64Array(n),fam=new Int32Array(n),famIx=new Map();
 for(let i=0;i<n;i++){const r=L[i],a=notaOf(r);pve[i]=r.pve;level[i]=r.level;at[i]=r.at;nota[i]=Number.isFinite(a)?a:NaN;
  let k=famIx.get(r.family);if(k===undefined){k=famIx.size;famIx.set(r.family,k);}fam[i]=k;}
 return s.arr={pve,level,at,nota,fam,nFam:famIx.size};
}
function familyCount(s,family){
 let f=s.fam.get(family);if(!f){let n=0,u=0;for(const r of s.list)if(r.family===family){n++;if(r.uncertain)u++;}f={n,u};s.fam.set(family,f);}
 return f;
}
function neighbors(target,rows,{addons=0,typesOf=()=>[],megaUnit=()=>0,cfg=NEIGHBORS,bias=cfg.bias??0,fit:given,prior}={}){
 if(!target||addons==null)return null;
 const S=sameOf(rows,target.shiny),same=S.list;
 if(same.length<3)return null;
 const fit=given||marketFit(same),mine=typesOf(target.family),tNota=notaOf(target),tNotaOk=!!cfg.notaSigma&&Number.isFinite(tNota);
 const layerOf=r=>{if(r.family===target.family)return 0;const t=typesOf(r.family);return mine.length&&t.length===mine.length&&mine.every(x=>t.includes(x))?1:mine.some(x=>t.includes(x))?2:3;};
 const at=target.at??Date.now(),pts=[],levelSigma=target.shiny&&cfg.levelSigmaShiny?cfg.levelSigmaShiny:cfg.levelSigma;
 const cedo=Number.isFinite(cfg.minWeight)&&(cfg.refinedWeight??1)<=1&&(!cfg.megaWeight||cfg.megaWeight<=1)&&cfg.halfLifeDays>0&&cfg.layers.every(x=>x>=0&&x<=1);
 let ex=(S.exp??=new WeakMap()).get(fit);if(!ex){ex={v:new Float64Array(same.length),tem:new Uint8Array(same.length)};S.exp.set(fit,ex);}
 const A=arraysOf(S),lay=new Int8Array(A.nFam).fill(-1),minW=cfg.minWeight,pSig=cfg.pveSigma,nSig=cfg.notaSigma,tPve=target.pve,tLevel=target.level,meia=cfg.halfLifeDays*DAY_MS;
 for(let i=0;i<same.length;i++){
  let layer=lay[A.fam[i]];if(layer<0){layer=layerOf(same[i]);lay[A.fam[i]]=layer;}
  const L=cfg.layers[layer],gp=Math.exp(-((Math.log(A.pve[i]/tPve)/pSig)**2)/2),ok=cedo&&A.at[i]<=at;
  if(ok&&L*gp<minW)continue;
  const a=A.nota[i],nw=tNotaOk&&a===a?Math.exp(-(((a-tNota)/nSig)**2)/2):1;
  if(ok&&L*gp*nw<minW)continue;
  const r=same[i];
  const w=(r.refined?cfg.refinedWeight??1:1)*(cfg.megaWeight&&!!r.mega!==!!target.mega?cfg.megaWeight:1)*L*Math.exp(-((Math.log(A.level[i]/tLevel)/levelSigma)**2)/2)*gp*nw*.5**((at-A.at[i])/meia);
  if(!(w>=minW))continue;
  let expected;if(ex.tem[i])expected=ex.v[i];else{expected=fit(Math.log(r.pve),Math.log(r.level),notaOf(r),r.ivAtaque);ex.v[i]=expected;ex.tem[i]=1;}
  const uncertain=r.uncertain===true;
  if(!uncertain){pts.push({v:r.logBase-expected,w,layer,uncertain,r});continue;}
  const plain=Math.max(1,r.price-(r.mega?PER_ADDON*megaUnit(r.shiny,r.at):0));
  const up=cfg.uncertainPlain??.5;pts.push({v:r.logBase-expected,w:w*(1-up),layer,uncertain,r},{v:Math.log(plain)-expected,w:w*up,layer,uncertain,r});
 }
 if(!pts.length)return null;
 if(cfg.familyK&&target.shiny&&!target.mega){let wf=0,wf2=0,wo=0;for(const p of pts){if(p.layer===0){wf+=p.w;wf2+=p.w*p.w;}else wo+=p.w;}
  if(wf>0&&wo>0){const s=Math.min(1,cfg.familyK*wf2/wf/wo);if(s<1)for(const p of pts)if(p.layer!==0)p.w*=s;}}
 if(cfg.maxShare)for(let it=0;it<4;it++){const lim=cfg.maxShare*pts.reduce((t,p)=>t+p.w,0);let mudou=false;for(const p of pts)if(p.w>lim*1.0001){p.w=lim;mudou=true;}if(!mudou)break;}
 const [q50,q25,q75]=weightedQuantiles(pts,[.5,.25,.75]),mid=q50,lo=q25-mid,hi=q75-mid,center=fit(Math.log(target.pve),Math.log(target.level),tNota,target.ivAtaque)+mid-bias;
 const price=x=>Math.max(MIN_PRICE,Math.round(Math.exp(x)+addons)),sum=f=>pts.filter(f).reduce((s,p)=>s+p.w,0),W=sum(()=>true);
 const close=pts.filter(p=>p.layer<=1),cw=close.reduce((s,p)=>s+p.w,0),neff=cw?cw**2/close.reduce((s,p)=>s+p.w*p.w,0):0;
 const parts={proximidade:neff/(neff+5),certeza:sum(p=>!p.uncertain)/W,consistencia:Math.exp(-(hi-lo)),ampliacao:sum(p=>p.layer===0)/W};
 const family=familyCount(S,target.family),measured=new Map();
 const mcf=cfg.megaConf,soMegas=!!mcf&&!!target.mega&&(!mcf.soNormal||!target.shiny);
 for(const p of pts)if(p.layer===0&&typeof p.r.acertou==='boolean'&&!(soMegas&&!p.r.mega))measured.set(p.r,(measured.get(p.r)||0)+p.w);
 let conf=confidence([...measured].map(([r,w])=>({w,hit:r.acertou})),prior);
 if(soMegas&&conf.few&&Number.isFinite(prior)){const s=CONFIDENCE.step;conf={percent:Math.min(95,Math.max(5,Math.round(prior*100/s)*s)),few:false,chance:prior,medido:null,neff:conf.neff,grupo:true};}
 const mb=cfg.megaBand,minBand=!!mb&&!!target.mega&&(!mb.soNormal||!target.shiny),pm=price(center),pl=minBand?Math.min(price(center+lo),Math.max(MIN_PRICE,Math.round(pm/(1+mb.meia)))):price(center+lo),ph=minBand?Math.max(price(center+hi),Math.round(pm*(1+mb.meia))):price(center+hi);
 S.unc??=same.filter(r=>r.uncertain).length;
 return {low:pl,median:pm,high:ph,rawMedian:price(center+bias),base:Math.exp(center),addons,weight:parts.ampliacao,familyCount:family.n,marketCount:same.length,
  parts,confidence:conf,influence:influence(pts,W),uncertain:{family:family.u,market:S.unc}};
}
const parentMaps=new WeakMap();
function parentsOf(central){
 if(!parentMaps.has(central)){
  const kids=id=>central.edges?[...(central.edges.get(id)||[])]:(central.species.get(id)?.evo||[]),m=new Map();
  for(const [id]of central.species)for(const k of kids(id))if(k!==id&&central.species.has(k)){if(!m.has(k))m.set(k,[]);m.get(k).push(id);}
  parentMaps.set(central,m);
 }
 return parentMaps.get(central);
}
function earlierForms(central,p,target){
 if(!target||target.mega)return [];
 const parents=parentsOf(central),out=[],seen=new Set([Number(p.speciesId)]);
 const visit=id=>{for(const a of parents.get(id)||[]){if(seen.has(a))continue;seen.add(a);
  const d=describe(central,{...p,speciesId:a});if(!d||d.mega||d.family!==target.family)continue;
  const n=typeof central.nota==='function'?central.nota(a,p):null;out.push({id:a,target:{...d,nota:Number.isFinite(n)?n:null}});visit(a);}};
 visit(Number(p.speciesId));return out;
}
function withFloor(e,forms,priceOf){
 for(const f of forms){if(!e)break;const a=priceOf(f.target);if(a&&a.median>e.median)e={...e,low:a.low,median:a.median,high:a.high,rawMedian:a.rawMedian,base:a.base,piso:f.id};}
 return e;
}
const ramp=(x,a,b)=>Number.isFinite(x)?Math.max(0,Math.min(1,(x-a)/(b-a))):0;
const mixNota=(nota,notaF,m)=>m&&Number.isFinite(nota)&&Number.isFinite(notaF)?nota+ramp(notaF,m.de,m.ate)*(notaF-nota):nota;
const MIXED=new WeakMap(),MIXLISTS=new WeakMap();
function mixedRow(r,m=NEIGHBORS.mixNota){
 if(!m||r.mega)return r;const nota=mixNota(r.nota,r.notaF,m);if(nota===r.nota)return r;
 let c=MIXED.get(r);if(!c||c.m!==m){const row=Object.create(r);row.nota=nota;row.forma=r;c={m,row};MIXED.set(r,c);}
 return c.row;
}
function mixedLists(rows,m){
 let c=MIXLISTS.get(rows);if(!c||c.n!==rows.length||c.m!==m){c={n:rows.length,m,list:rows.map(r=>mixedRow(r,m)),tem:rows.some(r=>Number.isFinite(r.notaF))};MIXLISTS.set(rows,c);}
 return c;
}
const mixedRows=(rows,m=NEIGHBORS.mixNota)=>m?mixedLists(rows,m).list:rows;
const mixApplies=(shiny,cfg=NEIGHBORS)=>!!cfg.mixNota&&(!cfg.mixNota.soShiny||shiny===true);
function requoted(rows,shiny,quoteNow){
 const z=quoteNow(B.Z_FRAGMENT),a=quoteNow(B.AOE_FRAGMENT),s=quoteNow(shiny?MEGA_SHINY:MEGA);
 return rows.map(r=>{
  if(!(r.zmove||r.aoe||r.mega)||r.zmove&&z==null||r.aoe&&a==null||r.mega&&s==null)return r;
  const addons=PER_ADDON*((r.zmove?z:0)+(r.aoe?a:0)+(r.mega?s:0)),base=Math.max(MIN_PRICE,r.price-addons),row=Object.create(r);
  row.addons=addons;row.base=base;row.logBase=Math.log(base);row.forma=r;return row;
 });
}
function priceTarget(central,target,rows,{p=target?.ficha?{...target.ficha,speciesId:target.speciesId,refino:{}}:null,rowsMix,fitMix,quoteNow,...opts}={}){
 if(!target)return null;
 const cfg=opts.cfg||NEIGHBORS,m=cfg.mixNota,mq=cfg.megaQuoteNow;
 if(mq&&target.mega&&(!mq.soShiny||target.shiny)&&typeof quoteNow==='function'){
  const S=sameOf(rows,target.shiny),same=S.list,stone=quoteNow(target.shiny?MEGA_SHINY:MEGA),megaUnit=opts.megaUnit||(()=>0);
  const qz=quoteNow(B.Z_FRAGMENT),qa=quoteNow(B.AOE_FRAGMENT);
  if(!S.req||S.req.z!==qz||S.req.a!==qa||S.req.s!==stone)S.req={z:qz,a:qa,s:stone,L:requoted(same,target.shiny,quoteNow)};
  const L=S.req.L;
  const geral=opts.fit||marketFit(same),mc=cfg.megaCurve,megas=mc&&(!mc.soShiny||target.shiny)?S.megas??=same.filter(r=>r.mega):[];let fit=geral;
  if(megas.length>=MIN_MARKET){const m=S.megaFit??=marketFit(megas),a=mc.parte;
   if(!S.mix||S.mix.geral!==geral||S.mix.a!==a)S.mix={geral,a,fit:Object.assign((x,l,n,iv)=>a*m(x,l,n,iv)+(1-a)*geral(x,l,n,iv),{level:l=>a*m.level(l)+(1-a)*geral.level(l)})};
   fit=S.mix.fit;}
  const e=neighbors(target,L,{...opts,fit,megaUnit:(shiny,at)=>shiny===target.shiny&&stone!=null?stone:megaUnit(shiny,at)});
  return e&&{...e,influence:e.influence.map(i=>i.r.forma?{...i,r:i.r.forma}:i)};
 }
 const forms=p?earlierForms(central,p,target):[];
 const world=m&&p&&!target.mega&&mixApplies(target.shiny,cfg)?rowsMix?{list:rowsMix,tem:true}:mixedLists(rows,m):null;
 if(!world?.tem)return withFloor(neighbors(target,rows,opts),forms,f=>neighbors({...f,at:target.at},rows,opts));
 const nf=Number.isFinite(target.notaF)?target.notaF:typeof central.nota==='function'?central.nota(target.family,p):null,notaF=Number.isFinite(nf)?nf:null;
 const total=earlierForms(central,{...p,speciesId:target.family},target).length,left=Math.max(0,total-forms.length),fr=left&&total?left/total:0,pre=left>0;
 const L=world.list,oM={...opts,fit:rowsMix?fitMix:fitOf(L,target.shiny)};
 let e=pre?neighbors({...target,nota:mixNota(target.nota,notaF,m)},L,oM):neighbors(target,rows,opts);
 if(e&&pre)e={...e,misturada:true,influence:e.influence.map(i=>i.r.forma?{...i,r:i.r.forma}:i)};
 e=withFloor(e,forms.map(f=>({...f,target:{...f.target,nota:mixNota(f.target.nota,notaF,m)}})),f=>neighbors({...f,at:target.at},L,oM));
 const l=pre?ramp(notaF,m.meioDe,m.ate)*(1-fr):0;
 if(e&&l>0){
  const eF=neighbors({...target,nota:notaF},rows,opts),ad=opts.addons||0,b0=Math.max(1,e.median-ad),bF=eF?Math.max(1,eF.median-ad):0;
  if(bF>b0){const k=Math.exp((1-l)*Math.log(b0)+l*Math.log(bF))/b0,f=x=>Math.max(MIN_PRICE,Math.round((x-ad)*k+ad));e={...e,low:f(e.low),median:f(e.median),high:f(e.high),rawMedian:f(e.rawMedian),base:e.base*k,meio:true};}
 }
 return e;
}
const MODEL={k:5,variant:'curve'};
const LEVEL_STEPS=[20,40,60,80,100,150,200,300,500,700,1000,1500,2000,3000,5000,10000];
const CAP_LADDER={1:[100],2:[40,100],3:[20,40,100],4:[20,40,70,100]},chains=new WeakMap();
function chainCap(central,id){
 if(!chains.has(central)){
  const kids=id=>central.edges?[...(central.edges.get(id)||[])]:(central.species.get(id)?.evo||[]),up=new Map(),down=new Map();
  for(const [id]of central.species){up.set(id,0);down.set(id,0);}
  for(let pass=0;pass<8;pass++){let changed=false;for(const [id]of central.species)for(const k of kids(id)){if(k===id||!central.species.has(k))continue;
   if(up.get(id)+1>up.get(k)){up.set(k,up.get(id)+1);changed=true;}if(down.get(k)+1>down.get(id)){down.set(id,down.get(k)+1);changed=true;}}if(!changed)break;}
  chains.set(central,{up,down});
 }
 const {up,down}=chains.get(central),stage=up.get(id)??0,ladder=CAP_LADDER[Math.min(4,stage+(down.get(id)??0)+1)];
 return ladder[Math.min(stage,ladder.length-1)];
}
function dropLevel(central,rows,speciesId){
 const e=central.species.get(speciesId),base=megaBase(central,e),id=central.species.has(base)?base:speciesId,count=new Map();
 for(const r of rows)if(r.speciesId===id)count.set(r.level,(count.get(r.level)||0)+1);
 const total=[...count.values()].reduce((a,b)=>a+b,0),[level,n]=[...count].sort((a,b)=>b[1]-a[1])[0]||[];
 return n>=5&&n/total>=.3?level:chainCap(central,id);
}
const FITS=new WeakMap();
function fitOf(rows,shiny){
 let c=FITS.get(rows);if(!c||c.n!==rows.length){c={n:rows.length,by:new Map()};FITS.set(rows,c);}
 if(!c.by.has(shiny))c.by.set(shiny,marketFit(rows.filter(r=>r.shiny===shiny)));
 return c.by.get(shiny);
}
const PRICED={map:new Map()};
function priceSheet(central,sheet,{rows,itemPrices=[],currentItems={},now=Date.now(),bias,correcao,minLevel}){
 const speciesId=speciesLookup(central)(null,sheet?.nome);
 if(speciesId==null)throw Error(`Espécie não reconhecida: ${String(sheet?.nome||'').slice(0,60)}.`);
 if(!STATS.every(k=>Number.isInteger(sheet.ivs?.[k])))throw Error('A ficha precisa dos 6 IVs para calcular o PvE.');
 const refined=Object.keys(sheet.refinoActual||{}).length>0;
 const p={speciesId,level:sheet.level,potencia:sheet.potencia,quality:sheet.quality,shiny:sheet.shiny===true,ivs:sheet.ivs,tmElemental:sheet.tmElemental||null,tmAoe:sheet.tmAoe===true,refino:{}},target=describe(central,p);
 if(!target)throw Error('Não foi possível calcular o PvE desta ficha.');
 const quote=itemQuotes(itemPrices),parts=target.addons.map(a=>{const current=Number(currentItems?.[a.id]),unit=current>0?current:quote(a.id,now);return {id:a.id,label:a.label,quantity:a.quantity,unit:unit??null,quote:quote(a.id,now)??null,total:unit!=null?Math.round(unit*a.quantity):null};});
 const known=parts.reduce((s,p)=>s+(p.total||0),0),typesOf=id=>central.species.get(id)?.t||[],megaUnit=megaUnitOf(quote);
 const nota=Number(sheet.nota),fit=fitOf(rows,target.shiny),b=correcao?biasFor(correcao,target.shiny,notaOf({...target,nota:Number.isFinite(nota)&&sheet.nota!=null?nota:null})):bias;
 const quoteNow=id=>{const current=Number(currentItems?.[id]);return current>0?current:quote(id,now);};
 const opts={addons:known,typesOf,megaUnit,fit,quoteNow,prior:priorFor(correcao,target),...(Number.isFinite(b)?{bias:b}:{})};
 const notaT=Number.isFinite(nota)&&sheet.nota!=null?nota:null;
 const conf=JSON.stringify(NEIGHBORS);
 if(PRICED.central!==central||PRICED.rows!==rows||PRICED.n!==rows.length||PRICED.itemPrices!==itemPrices||PRICED.correcao!==correcao||PRICED.conf!==conf)
  Object.assign(PRICED,{central,rows,n:rows.length,itemPrices,correcao,conf,map:new Map()});
 const priceAt=(q,t)=>{
  const key=JSON.stringify([q,notaT,now,known,currentItems,Number.isFinite(b)?b:null,opts.prior??null]);
  if(PRICED.map.has(key))return PRICED.map.get(key);
  const e=priceTarget(central,{...t,at:now,nota:notaT},rows,{...opts,p:q});
  if(PRICED.map.size>=300)PRICED.map.delete(PRICED.map.keys().next().value);PRICED.map.set(key,e);return e;
 };
 let e=priceAt(p,target);
 if(e&&minLevel>0&&minLevel<target.level)for(const level of [minLevel,...LEVEL_STEPS.filter(l=>l>minLevel&&l<target.level)]){
  const q={...p,level},t=describe(central,q),a=t&&priceAt(q,t);
  if(a&&a.median>e.median)e={...e,low:a.low,median:a.median,high:a.high,rawMedian:a.rawMedian,base:a.base,piso:null,pisoNivel:level};
 }
 const species=central.species.get(speciesId);
 const result={name:species.n,speciesId,types:species.t||[],family:target.familyName,familyId:target.family,shiny:target.shiny,pve:target.pve,level:target.level,refined,parts,missing:parts.filter(p=>p.total==null).map(p=>p.label)};
 if(!e)return {...result,available:false};
 const comps=e.influence.map(({r,share,closeness})=>({share,closeness:Math.round(closeness*1000)/1000,at:r.at,price:r.price,base:Math.round(r.base),level:r.level,pve:Math.round(r.pve),nota:r.nota??null,speciesId:r.speciesId,name:r.name,shiny:r.shiny,uncertain:r.uncertain===true,refined:r.refined===true,zmove:r.zmove===true,aoe:r.aoe===true,acertou:typeof r.acertou==='boolean'?r.acertou:null,types:central.species.get(r.speciesId)?.t||[]}));
 const drop=dropLevel(central,rows,speciesId),top=rows.reduce((m,r)=>r.shiny===target.shiny&&r.level>m?r.level:m,target.level),from=Math.min(target.level,drop);
 const levels=[...new Set([...LEVEL_STEPS.filter(l=>l>from&&l<=top),from,target.level])].sort((a,b)=>a-b);
 const fitL=e.misturada?fitOf(mixedRows(rows),target.shiny):fit,here=fitL.level(Math.log(target.level));
 const byLevel=levels.map(level=>{const k=Math.exp(fitL.level(Math.log(level))-here),p=x=>Math.max(MIN_PRICE,Math.round(x*k+known));return {level,low:p(e.low-known),median:p(e.base),high:p(e.high-known),current:level===target.level,drop:level===drop};});
 return {...result,available:true,low:e.low,median:e.median,high:e.high,byLevel,dropLevel:drop,base:Math.round(e.base),weight:e.weight,familyCount:e.familyCount,marketCount:e.marketCount,uncertain:e.uncertain,confidence:e.confidence,correcao:Number.isFinite(b)?b:null,comps,
  piso:e.piso!=null?{speciesId:e.piso,name:central.species.get(e.piso)?.n||''}:null,pisoNivel:e.pisoNivel??null};
}
root.PokeIdlePvePricing={quoteNowOf,priceTarget,mixedRows,mixedRow,mixNota,mixApplies,biasBand,notaOf,megaUnitOf,priorFor,earlierForms,withFloor,describe,biasFor,prepare,estimate,neighbors,marketFit,confidence,priceSheet,pav,at,itemQuotes,day,MEGA,MEGA_SHINY,MODEL,NEIGHBORS,CONFIDENCE};
})(window);
