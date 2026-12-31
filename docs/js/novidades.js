// Novidades do site: o botão no cabeçalho abre uma janela com o que mudou, da mais recente para a mais antiga.
// Para uma nova versão, acrescente uma entrada no começo de NOVIDADES (data e itens em texto simples; {riscado,nota} para um item desfeito).
(function(){
 'use strict';
 const NOVIDADES=[
  {data:'30/12/2026',itens:[
   'Simulador: atualizado para os novos alcances, a nova regra de alvo e as mudanças em Poison e Leech Seed.',
   'Simulador: resultados ainda mais fiéis ao jogo.',
   'Simulador: os times agora entram na mesma posição automática do jogo.',
   'Simulador: Melhor posição ainda melhor.']},
  {data:'21/12/2026',itens:[
   'Simulador: lutas otimizadas, um pouco mais rápidas.']},
  {data:'20/12/2026',itens:[
   'Simulador: lutas com Freeze, Fear, Dig e Rocky Helmet ainda mais fiéis ao jogo.']},
  {data:'16/12/2026',itens:[
   'Simulador: ajustes em Fear, Confusion e Leech Seed.',
   'Simulador: imagens atualizadas com os shinies novos do jogo.',
   'Precificador e Tendências: formas regionais e alternativas (como Alolan Raichu e Rotom) com a imagem certa.']},
  {data:'15/12/2026',itens:[
   'Simulador: ajustes em Charm, Recover e na ordem das passivas no começo da luta.']},
  {data:'14/12/2026',itens:[
   'Simulador: atualizado para a regra nova de alvo do jogo, com ajustes em Recover, Paralyze, Rain Dance e Confusion.',
   'Simulador: a ficha tem a opção do TM do inicial, com metade do dano do Z-Move de disco.',
   'Simulador: correção no catálogo de espécies.']},
  {data:'05/12/2026',itens:[
   'Simulador: a Faixa do ranking agora vai até o 2.500º do mês (antes, só o top 100). Do 101º em diante os times são os da leitura completa, feita de 6 em 6 horas. Cada simulação contra a faixa joga no máximo contra 100 adversários.',
   'Simulador: cada casa do seu time aceita vários Candidatos, e várias casas podem ter Candidatos ao mesmo tempo. O Simular joga todas as combinações e mostra os times do que mais vence ao que menos vence, com a diferença sobre o time titular, a média por casa e o botão "Usar este time". Quanto mais Candidatos, mais lutas: a linha da Precisão mostra quantos times e lutas são e o tempo estimado.',
   'Simulador: o banco passou de 5 para 25 Pokémon. Os Candidatos vêm do banco (ou de fichas coladas, que entram nele), pelo "Adicionar Candidato" da ficha.',
   'Precificador: vendas entre contas de nome parecido (transferências de Gemas entre contas do mesmo jogador) não entram mais no cálculo nem na tabela de vendas. O Preço justo quase não muda; a Confiança fica mais próxima do acerto real.',
   'Precificador: nas Megas normais, a faixa de preço não fica mais colada no Preço justo (as pontas ficam a pelo menos 11% dele) e a Confiança mede o acerto só nas vendas Mega da família, sem as vendas sem Mega que a puxavam para baixo. O Preço justo não muda.']},
  {data:'04/12/2026',itens:[
   'Precificador: para shiny e Mega shiny, a cor da barra mostra quem anunciou a esse preço e vendeu em até 24 h. Passe o mouse ou toque na barra para ver também quantos baixaram o preço antes de vender e o tempo típico até vender.',
   'Precificador: clique em uma venda da tabela para ver os dados dela e do anúncio: por quanto abriu, quantas trocas de preço e por quanto vendeu. O botão "Anúncios destas vendas" mostra isso de todas de uma vez.',
   'Precificador: as pontas da barra mostram os dois valores entre os quais saiu metade das vendas parecidas, sem os nomes Vender rápido e Esperar.']},
  {data:'03/12/2026',itens:[
   'Simulador: escolha do adversário por um jogador do top 100 (busca pelo nick) ou por uma faixa do ranking (Top 10, Top 100 ou do __º ao __º). Contra uma faixa, aparecem a % de vitórias contra cada time e quem mais derruba o seu time. A Melhor posição também funciona contra a faixa inteira.',
   'Simulador: Precisão Rápida, Normal ou Precisa (500, 1.000 ou 10.000 lutas), com a margem e o tempo estimado medidos no seu computador.',
   'Simulador: nova aba Fraquezas, que mostra os tipos de golpe que mais machucam o seu time, contados nas próprias lutas simuladas, e o que trocar.',
   'Simulador: as lutas seguem mais de perto as regras do jogo, com as passivas incluídas. Os Pokémon aparecem com os sprites do próprio jogo, inclusive os shiny.',
   'Simulador: o "?" ao lado do título abre um tutorial em 9 passos.']},
  {data:'02/12/2026',itens:[
   'Nova ferramenta no menu, o Simulador: monte o seu time no tabuleiro do Ranqueado e simule lutas contra um time do top 100. O seu time vem pelo nick do Ranqueado ou pelas fichas coladas do jogo, várias de uma vez. O resultado mostra a % de vitórias com a margem e, para cada Pokémon, o dano causado, o recebido e quanto ele cai.',
   'Simulador: na ficha de cada Pokémon dá para mudar qualquer campo e pôr um Candidato na mesma casa. O Simular então compara as duas versões do time (A e B).',
   'Simulador: Posicionar monta uma posição automática pela característica de cada Pokémon, e Melhor posição procura as casas em que o seu time mais vence.',
   'Simulador: banco de reservas, com até 10 Pokémon no time, dos quais 5 lutam.',
   'Precificador: Vender rápido, Preço justo e Esperar viram uma régua só. Para shiny e Mega, a cor da régua mostra a parte dos anúncios a esse preço que venderam em até 24 h. A Confiança vira um anel ao lado do Preço justo.',
   'Precificador: a ficha ganhou um visual novo, com a sprite num bloco próprio e Nota, PvE, Potência, Qualidade e IV em caixas, com a cor da faixa do jogo.',
   'Precificador: na primeira visita, um aviso explica que o preço é uma sugestão com base em vendas parecidas, para você chegar à sua própria conclusão.']},
  {data:'01/12/2026',itens:[
   'O site agora se chama Tools e reúne as ferramentas para o PokeIdle, com um menu no topo: Precificador e Tendências. Cada ferramenta tem o próprio endereço.']},
  {data:'26/11/2026',itens:[
   'Nova página Tendências do mercado, no botão do topo: para cada cadeia evolutiva, shiny ou não shiny, um gráfico com as Gemas por venda e as vendas por dia dos últimos 30 dias, de 3 em 3 dias. Dá para ver a cadeia toda ou uma forma só, e buscar a cadeia pelo nome de qualquer forma.',
   'Embaixo do preço, o quadro Mercado mostra quantas Gemas o mercado shiny e o não shiny venderam por dia na última semana e as Gemas por venda (Gemas vendidas ÷ quantidade de vendas), com a variação contra a semana anterior. Depois de precificar, aparece também a cadeia do Pokémon colado.']},
  {data:'24/11/2026',itens:[
   'No Simular, a mesma ficha num nível maior não sai mais barata que num nível menor: quando sairia, o Preço justo fica igual ao do nível menor, e a página avisa. Antes, cerca de 1 em cada 100 fichas saía mais barata ao subir de nível, quase sempre com poucas vendas parecidas.']},
  {data:'20/11/2026',itens:[
   'Uma forma evoluída não sai mais barata que a anterior com a mesma ficha: quando sairia, o Preço justo fica igual ao da forma anterior, e a página avisa. Antes, cerca de 9% dos passos de evolução comuns e 4% dos shiny saíam mais baratos, como Pupitar mais caro que Tyranitar. No teste com as vendas passadas, o acerto ficou igual e a Confiança melhorou um pouco. A Mega fica de fora: ela continua com o preço dela, com as pedras somadas à parte.']},
  {data:'19/11/2026',itens:[
   'A tabela de vendas parecidas agora mostra, na coluna Observação, se a venda tinha Z-Move ou AoE. Quando o jogo não garante que eles já estavam no Pokémon na hora da venda, aparece "(incerto)".']},
  {data:'18/11/2026',itens:[
   'O preço das Megas agora usa a Nota da forma sem Mega. Antes, a Nota maior da Mega chegava a dobrar o preço, sem o mercado pagar isso. As pedras Mega continuam somadas à parte.',
   'O preço agora também olha o IV do ataque que o Pokémon usa, pela regra do jogo: o de Atk quando o Atk base passa de 53% da soma de Atk e Sp.Atk, o de Sp.Atk quando fica abaixo de 47% e, entre os dois, 2/3 do menor IV mais 1/3 do maior. Com o resto igual, IV de ataque maior dá preço maior.',
   'A correção do desvio dos últimos 7 dias agora é separada para shiny e não shiny. Antes era uma só, puxada pelos Pokémon comuns, e o preço dos shiny saía cerca de 6% acima do valor pago (10% nas Megas shiny).']},
  {data:'10/11/2026',itens:[
   'O preço agora dá mais peso às vendas de nível parecido e separa melhor Pokémon Mega de não Mega. A Proximidade da tabela de vendas acompanha essa mudança.']},
  {data:'09/11/2026',itens:[
   'A Confiança agora é o acerto medido: a porcentagem de vezes em que o Preço justo ficou a até 25% do valor pago, nas vendas parecidas com este Pokémon.',
   'Com poucas vendas parecidas para medir, o preço só aparece se você pedir, com Confiança baixa.']},
  {data:'06/11/2026',itens:[
   'Depois de precificar, o endereço da página guarda o Pokémon e os Adicionais: é só copiar a URL para mostrar o mesmo Pokémon a alguém. O preço é recalculado ao abrir, com as vendas do momento.',
   'Depois de precificar, dá para simular o mesmo Pokémon numa evolução à frente ou num nível maior.',
   {riscado:'O gráfico "Preço por nível" agora faz, em cada nível, o mesmo cálculo do preço, em vez de usar uma curva geral, e subir de nível não baixa o preço. Os valores batem com a simulação.',nota:'REVERTIDO'},
   'Botão "Apoie o projeto" no topo da página: uma doação opcional, por um serviço de Pix externo. O site continua gratuito.',
   'Vender rápido, Preço justo e Esperar agora aparecem em uma régua, que diz quantas vendas costumam sair fora de cada ponta.',
   'A tabela de vendas ganhou a coluna Peso: quanto cada venda conta de fato no preço.',
   'Os textos passam a usar um só nome, PvE, para o Poder no PvE.',
   'A explicação do preço foi reescrita em um só bloco, mais curta e com a parte técnica no final.',
   'Os textos falam da cadeia do Pokémon colado e dizem quais formas entraram na conta, incluindo Mega. A tabela e o gráfico mostram a forma de cada venda.',
   'A ficha copiada com o jogo em inglês agora funciona.']},
  {data:'05/11/2026',itens:[
   'No gráfico de vendas, os eixos trocaram de lugar: o preço fica na vertical e a Nota ou o Poder na horizontal.']},
  {data:'04/11/2026',itens:[
   'Os motivos da confiança não dizem mais "menos de 1 venda": quando não há venda parecida, o texto diz isso, e com uma venda só diz "equivale a uma venda só".',
   'Textos de confiança e de preço revistos para cadeia evolutiva sem vendas ou com 1 venda, comparação com uma venda só, preço de 1 Gema e mais de um Adicional sem cotação.',
   'Quando o nível e a Nota não explicam a diferença de preço, "Como chegamos ao preço" diz que ela vem do Poder e das outras vendas da comparação.',
   'Novo layout: a ficha e o preço lado a lado, e embaixo os dois gráficos lado a lado, a tabela de vendas e, por último, a auditoria.',
   'Embaixo da confiança, "Por que a confiança é baixa" lista cada motivo numa linha, e "Como chegamos ao preço" compara este Pokémon com as vendas mais parecidas.',
   'Os motivos da confiança dizem quantas vendas comparáveis existem de fato: a cadeia evolutiva pode ter muitas vendas e quase nenhuma parecida em Poder e Nota.',
   'Quando quase todo o preço vem de outras espécies, a tabela de vendas da cadeia evolutiva avisa.',
   'No gráfico de vendas, a linha amarela é a Nota ou o Poder deste Pokémon, conforme o eixo escolhido.',
   'Botão "Novidades" no topo da página, com o que mudou em cada versão do site.',
   'O preço passa a usar a Nota junto com o Poder e o nível, e as vendas com Nota parecida pesam mais. No teste com vendas passadas, 35 em cada 100 saíram a até 25% do Preço justo (eram 33).',
   'Novo gráfico "Preço por nível": quanto o mesmo Pokémon valeria em outros níveis, a partir do nível em que ele vem da hunt. Ajuda a decidir se vale upar antes de vender.',
   'Embaixo da confiança, tópicos explicam o que baixou a confiança e comparam este Pokémon com as vendas que mais pesaram: quanto elas pagaram em média, sem Adicionais, e com qual nível e Nota.',
   'O gráfico de vendas abre em "Por nota" e diz quais formas da cadeia evolutiva entraram no cálculo (por exemplo, Larvitar, Pupitar e Tyranitar).',
   'Na tabela de vendas, a coluna Observação mostra só o Adicional incerto, e o título da coluna Gemas explica que é o valor pago, com os Adicionais da venda.',
   'Vendas com Adicional incerto entram sem desconto, para o preço errar para cima e não para baixo. O risco aparece na confiança.',
   'Pokémon refinados entram no cálculo sem o refino e com peso cheio.',
   'Dá para trocar o preço por unidade dos Adicionais quando a cotação do dia estiver defasada. O valor fica guardado só neste navegador, e um botão volta à cotação do dia.',
   'Tabela de vendas com a coluna Observação e o "PvE sem adicionais (Nv 100)" ao lado da sprite.']},
  {data:'03/11/2026',itens:[
   'Preço pelas vendas mais parecidas com o seu Pokémon, com a confiança do resultado e uma auditoria de como foi calculado.',
   'Gráfico com as vendas da cadeia evolutiva e mais vendas no histórico.',
   'Tipos com cor, etiquetas dos Adicionais e gráficos de quão bem o cálculo acertou vendas passadas.',
   'Primeira versão do site.']},
 ];
 const SVG='http://www.w3.org/2000/svg';
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 function icon(){
  // Pergaminho com linhas: desenhado aqui, sem imagem externa.
  const s=document.createElementNS(SVG,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.setAttribute('class','newsicon');
  for(const d of ['M6 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z','M8 8h8','M8 12h8','M8 16h5']){const p=document.createElementNS(SVG,'path');p.setAttribute('d',d);s.append(p);}
  return s;
 }
 function build(){
  const header=document.querySelector('header.top');if(!header)return;
  // Novidades e apoio num lugar só (revisão de 30/11/2026): um botão no cabeçalho, uma janela com as duas coisas.
  const button=el('button','newsbtn');button.type='button';button.append(icon(),el('span',null,'Novidades e apoio'));button.setAttribute('aria-haspopup','dialog');
  const dialog=el('dialog','news'),head=el('div','newshead'),close=el('button','newsclose','Fechar');close.type='button';
  dialog.setAttribute('aria-labelledby','news-title');const title=el('h2',null,'Novidades e apoio');title.id='news-title';head.append(title,close);dialog.append(head);
  const apoio=el('div','supportbox'),link=el('a','supportlink','Apoie o projeto');link.href='https://livepix.gg/briao';link.target='_blank';link.rel='noopener noreferrer';
  apoio.append(el('p',null,'O site é gratuito, sem anúncios e feito por um jogador. Se ele te ajuda, você pode apoiar.'),link);dialog.append(apoio);
  for(const v of NOVIDADES){const list=el('ul');for(const t of v.itens){const li=el('li');if(t.riscado)li.append(el('s',null,t.riscado),' '+t.nota);else li.textContent=t;list.append(li);}dialog.append(el('h3',null,v.data),list);}
  button.addEventListener('click',()=>dialog.showModal());
  close.addEventListener('click',()=>dialog.close());
  // Clique fora da janela (no fundo escurecido) também fecha.
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  dialog.addEventListener('close',()=>button.focus());
  header.append(button);document.body.append(dialog);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
