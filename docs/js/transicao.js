// Sem defer, logo depois da folha de estilo: a página só aparece com a folha já lida. Sem isto, com a folha fora do cache,
// a troca de página perdia o fade do cabeçalho (@view-transition, em app.css) e deixava um erro no console.
'use strict';
