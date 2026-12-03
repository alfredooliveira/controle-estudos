/* Estudos — agenda, provas, notas, recados e atalhos da escola num lugar só.
   Os dados ficam só neste celular (localStorage), com cópia de segurança opcional em arquivo. */
'use strict';

// ------------------------------------------------------------ ponte com o Android (ou modo de teste no navegador)
const A = window.Android || {
  versao: () => 'teste', codigoVersao: () => 0, repositorio: () => 'alfredooliveira/controle-estudos',
  verificarAtualizacao: () => {}, atualizarApp: () => {}, abrirLink: u => window.open(u, '_blank'),
  abrirApp: () => false, listarApps: () => setTimeout(() => window.__appsInstalados('[]'), 10),
  textoRecebido: () => '', imagemRecebida: () => '', anexosRecebidos: () => '[]', abrirPortal: () => {}, abrirPortalCompleto: () => {}, mandarWhatsApp: t => console.log('WHATS', t), guardarSessaoCoc: () => {}, esquecerSessaoCoc: () => {}, configurarVerificacao: () => {}, estadoVerificacao: () => '{}', agendarAvisos: () => {}, avisosPermitidos: () => true, pedirPermissaoAvisos: () => {}, avisoDeTeste: () => {}, escutaPermitida: () => false, abrirPermissaoEscuta: () => {}, abrirInfoDoApp: () => {},
  configurarEscuta: () => {}, capturas: () => '[]', compartilhar: () => {}, salvarBackup: () => {}, abrirBackup: () => {},
};

// ------------------------------------------------------------ dados
const CHAVE = 'estudos.dados';
const MATERIAS_PADRAO = ['Português', 'Matemática', 'Ciências', 'História', 'Geografia', 'Inglês',
  'Arte', 'Educação Física', 'Redação', 'Ensino Religioso'];
const TIPOS = {
  prova: { nome: 'Prova', plural: 'Provas' },
  trabalho: { nome: 'Trabalho', plural: 'Trabalhos' },
  tarefa: { nome: 'Tarefa', plural: 'Tarefas' },
  evento: { nome: 'Evento', plural: 'Eventos' },
  aviso: { nome: 'Aviso', plural: 'Avisos' },
};

function dadosIniciais() {
  return {
    filhas: [
      { id: 'f1', nome: 'Filha mais velha', serie: '', series: {}, cor: '#3F51B5' },
      { id: 'f2', nome: 'Filha mais nova', serie: '', series: {}, cor: '#E05A8A' },
    ],
    materias: MATERIAS_PADRAO.slice(),
    itens: [], notas: [], recados: [],
    atalhos: [
      { id: 'a1', nome: 'Agenda da escola', tipo: '', alvo: '' },
      { id: 'a2', nome: 'Notas', tipo: '', alvo: '' },
      { id: 'a4', nome: 'Cadernos de estudo', tipo: '', alvo: '' },
    ],
    ajustes: { portal: 'https://jornada.coc.com.br', portalFilha: '', portalNotas: 'https://svpaulo.eduxego.com.br/Pivot', notasFilha: '', avisos: true, horaVespera: '19:00', horaDia: '07:00', mediaMinima: 6, periodos: 4, nomePeriodo: 'Bimestre' },
    // Notificações copiadas automaticamente. WhatsApp só dos grupos com estes nomes.
    escuta: {
      pacotes: [{ pacote: 'br.com.classapp.ClassApp', nome: 'ClassApp' }, { pacote: 'br.com.eduxego.app', nome: 'Eduxe Go' }, { pacote: 'br.com.eduxego', nome: 'Eduxe Go (antigo)' }],
      grupos: [], ultima: 0,
    },
  };
}

let D;
try { D = JSON.parse(localStorage.getItem(CHAVE)) || dadosIniciais(); } catch (e) { D = dadosIniciais(); }
const base = dadosIniciais();
for (const k of Object.keys(base)) if (D[k] === undefined) D[k] = base[k];
if (!D.escuta.pacotes) D.escuta = base.escuta;
for (const k of Object.keys(base.ajustes)) if (D.ajustes[k] === undefined) D.ajustes[k] = base.ajustes[k];

let tempoAvisos;
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(D)); } catch (e) { avisar('Não consegui salvar.'); }
  clearTimeout(tempoAvisos);
  tempoAvisos = setTimeout(() => { try { reagendarAvisos(); } catch (e) { } }, 1500);
}
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ------------------------------------------------------------ utilidades
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s);
const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const sem = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Ano letivo de uma data: as aulas começam em fevereiro (ajustável); em janeiro ainda vale o ano anterior. */
function inicioAulas(ano) { return ((D.ajustes || {}).inicioAulas || {})[ano] || ano + '-02-01'; }
function anoLetivo(data) {
  const d = data ? String(data).slice(0, 10) : hojeISO();
  const a = Number(d.slice(0, 4)) || new Date().getFullYear();
  return d < inicioAulas(a) ? a - 1 : a;
}
function anoLetivoAtual() { return anoLetivo(); }
/** Série da filha num ano letivo (2026: 7º ano; 2027: 8º ano…). */
function serieDe(f, ano) { ano = ano || anoLetivoAtual(); return (f.series && f.series[ano]) || f.serie || ''; }
function anoDoItem(i) { return anoLetivo(i.data || (i.criadoEm || '').slice(0, 10) || hojeISO()); }
function anoDoRecado(r) { const d = r.recebidoEm ? new Date(r.recebidoEm) : new Date(); return anoLetivo(iso(d)); }
function hojeISO(desloc = 0) {
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + desloc);
  return iso(d);
}
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dataDe(s) { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d, 12); }
function diasAte(s) { return Math.round((dataDe(s) - dataDe(hojeISO())) / 86400000); }
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function dataCurta(s) { const d = dataDe(s); return SEMANA[d.getDay()] + ', ' + d.getDate() + ' ' + MESES[d.getMonth()]; }
function quando(s) {
  if (!s) return 'sem data';
  const n = diasAte(s);
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  if (n < 0) return 'atrasado ' + plural(-n, 'dia', 'dias') + ' (' + dataCurta(s) + ')';
  if (n < 7) return dataCurta(s) + ' · em ' + plural(n, 'dia', 'dias');
  return dataCurta(s);
}
function filha(id) { return D.filhas.find(f => f.id === id); }
function etiquetaFilha(id) {
  if (id === 'ambas') return D.filhas.map(f => etiquetaFilha(f.id)).join('');
  const f = filha(id);
  return f ? `<span class="etiqueta" style="--cor:${esc(f.cor)}">${esc(primeiroNome(f.nome))}</span>` : '';
}
const primeiroNome = n => String(n).split(' ')[0];
const serveFilha = (it, fid) => fid === 'todas' || it.filha === fid || it.filha === 'ambas';

let avisoTempo;
function avisar(msg, acao, rotulo) {
  const el = $('#aviso');
  el.innerHTML = `<span style="flex:1">${esc(msg)}</span>` + (acao ? `<button id="avisoAcao">${esc(rotulo || 'Desfazer')}</button>` : '');
  el.classList.remove('escondido');
  if (acao) $('#avisoAcao').onclick = () => { el.classList.add('escondido'); acao(); };
  clearTimeout(avisoTempo);
  avisoTempo = setTimeout(() => el.classList.add('escondido'), acao ? 6000 : 3000);
}
window.__aviso = msg => avisar(msg);

// ------------------------------------------------------------ navegação
let aba = 'inicio';
const filtro = { filha: 'todas', tipo: 'pendentes', ano: null };   // ano null = o atual (e o que já é do próximo)
let filhaNotas = null;

document.querySelectorAll('#abas button').forEach(b => b.onclick = () => irPara(b.dataset.aba));
/** Ícone da Agenda mostra o dia de hoje (atualiza à meia-noite e ao voltar ao app). */
function iconeDoDia() {
  const h = new Date(), m = $('#calMes'), d = $('#calDia'); if (!m || !d) return;
  m.textContent = ['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'][h.getMonth()];
  d.textContent = h.getDate();
}
iconeDoDia(); setInterval(iconeDoDia, 60000);
function irPara(nova) {
  aba = nova;
  document.querySelectorAll('#abas button').forEach(b => b.classList.toggle('ativa', b.dataset.aba === aba));
  desenhar();
  window.scrollTo(0, 0);
}
window.__voltar = () => {
  if (!$('#janela').classList.contains('escondido')) { fecharJanela(); return true; }
  if (aba !== 'inicio') { irPara('inicio'); return true; }
  return false;
};

function desenhar() {
  const titulos = { inicio: 'Estudos', agenda: 'Agenda', notas: 'Notas', recados: 'Recados', atalhos: 'Apps da escola' };
  $('#tituloTela').textContent = titulos[aba];
  const telas = { inicio: telaInicio, agenda: telaAgenda, notas: telaNotas, recados: telaRecados, atalhos: telaAtalhos };
  $('#conteudo').innerHTML = telas[aba]();
}

// ------------------------------------------------------------ atualização pelo GitHub
let novaVersao = null;      // { versao, apk, pagina, notas }
let baixando = false;

function numeroDe(v) { const m = String(v || '').match(/(\d+)\.(\d+)/); return m ? Number(m[2]) : 0; }
function verificarAtualizacao() { try { A.verificarAtualizacao(); } catch (e) { } }
window.__versaoGithub = (json, erro) => {
  if (!json) return;
  const r = JSON.parse(json);
  const atual = Number(A.codigoVersao()) || 0;
  novaVersao = (r.apk && numeroDe(r.versao) > atual) ? r : null;
  if (aba === 'inicio') desenhar();
};
function instalarAtualizacao() {
  if (!novaVersao || baixando) return;
  baixando = true; desenhar();
  A.atualizarApp(novaVersao.apk);
}
window.__atualizacao = (ok, msg) => {
  baixando = false;
  if (!ok) avisar(msg || 'Não consegui atualizar.');
  desenhar();
};
function abrirPaginaVersao() { if (novaVersao) A.abrirLink(novaVersao.pagina); }

function blocoAtualizacao() {
  if (!novaVersao) return '';
  const mudanca = (novaVersao.notas.split('Mudança desta versão:')[1] || '').trim();
  return `<div class="cartao atualizacao">
    <div><b>Versão ${esc(novaVersao.versao)} disponível</b> <span class="pequeno">(você tem a ${esc(A.versao())})</span></div>
    ${mudanca ? `<div class="pequeno" style="margin-top:4px">${esc(mudanca)}</div>` : ''}
    <div class="botoes">
      <button class="btn verde" onclick="instalarAtualizacao()" ${baixando ? 'disabled' : ''}>${baixando ? 'Baixando…' : 'Instalar agora'}</button>
      <button class="btn claro" onclick="abrirPaginaVersao()">Abrir no GitHub</button>
    </div>
    <div class="pequeno" style="margin-top:8px">Instala por cima: as anotações continuam.</div>
  </div>`;
}

// ------------------------------------------------------------ tela Início
function pendentes(fid) {
  const at = anoLetivoAtual();
  return D.itens.filter(i => !i.feito && i.tipo !== 'aviso' && serveFilha(i, fid) && anoDoItem(i) >= at);
}
function telaInicio() {
  let h = blocoAtualizacao();

  // avaliações do COC abertas/programadas + lembrete de conferir
  const comCoc = D.filhas.filter(f => avaliacoesCocAbertas(f.id).length);
  const ultima = Math.max(0, ...D.filhas.map(f => D.coc && D.coc[f.id] && D.coc[f.id].verificadoEm ? new Date(D.coc[f.id].verificadoEm).getTime() : 0));
  const diasSem = ultima ? Math.floor((Date.now() - ultima) / 86400000) : null;
  if (comCoc.length) {
    h += `<div class="cartao" style="border-left:5px solid var(--laranja)"><div class="principal" style="font-weight:700;margin-bottom:4px">🔔 Avaliações do COC</div>` +
      comCoc.map(f => avaliacoesCocAbertas(f.id).map(a => `<div style="margin:6px 0">${etiquetaFilha(f.id)}<b>${esc(a.titulo)}</b>${detalheFutura(a) ? `<div class="pequeno" style="color:var(--texto)">📚 ${esc(detalheFutura(a))}</div>` : ''}<div class="pequeno">${a.aba === 'aberta' ? (a.data ? 'fazer até ' + esc(dataCurta(a.data)) + (a.hora ? ', ' + a.hora : '') : 'aberta agora') : (a.data ? 'abre ' + esc(dataCurta(a.data)) + (a.hora ? ' às ' + a.hora : '') : 'programada')}</div></div>`).join('')).join('') +
      `<div class="botoes" style="margin-top:8px"><button class="btn verde" onclick="mandarNoGrupo(mensagemCoc(D.filhas.map(f=>f.id)))">📤 Mandar no grupo</button><button class="btn claro" onclick="verificarAvaliacoesCoc()">Conferir de novo</button></div></div>`;
  }
  let auto = {}; try { auto = JSON.parse(A.estadoVerificacao() || '{}'); } catch (e) { }
  if (diasSem === null || diasSem >= 3) if (!(auto.minutos > 0 && auto.ultima && Date.now() - auto.ultima < 2 * 86400000)) {
    h += `<div class="cartao clicavel" onclick="verificarAvaliacoesCoc()">🔎 <b>Verificar avaliações do COC</b><div class="pequeno">${diasSem === null ? 'Ainda não conferido.' : 'Última vez há ' + plural(diasSem, 'dia', 'dias') + '.'} Faça para cada filha (cada uma tem seu login).</div></div>`;
  }
  const novos = D.recados.filter(r => !r.lido && !r.arquivado && anoDoRecado(r) >= anoLetivoAtual()).length;
  if (novos) h += `<div class="cartao clicavel" onclick="irPara('recados')">💬 <b>${plural(novos, 'recado novo', 'recados novos')}</b> para conferir ›</div>`;

  h += '<div class="filhas">';
  for (const f of D.filhas) {
    const p = pendentes(f.id);
    const provas = p.filter(i => i.tipo === 'prova' && i.data && diasAte(i.data) >= 0).sort(porData);
    const tarefas = p.filter(i => i.tipo !== 'prova' && i.tipo !== 'evento');
    const atrasadas = p.filter(i => i.data && diasAte(i.data) < 0).length;
    const baixas = materiasAbaixo(f.id);
    h += `<div class="cartao filha clicavel" style="--cor:${esc(f.cor)}" onclick="filtro.filha='${f.id}';irPara('agenda')">
      <div class="nome">${esc(f.nome)}</div><div class="serie">${(() => { const at = anoLetivoAtual(), sa = serieDe(f, at), sp = f.series && f.series[at + 1];
        return esc((sa ? sa + ' em ' + at : 'Ano letivo ' + at) + (sp ? ' · ' + sp + ' em ' + (at + 1) : '')); })()}</div>
      <div class="linha">${provas.length ? `📝 Prova de <b>${esc(provas[0].materia || provas[0].titulo)}</b> ${esc(quandoCurto(provas[0].data))}` : '📝 Nenhuma prova marcada'}</div>
      <div class="linha">✏️ <span class="numero">${tarefas.length}</span> ${tarefas.length === 1 ? 'pendência' : 'pendências'}${atrasadas ? ` · <b style="color:var(--vermelho)">${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}</b>` : ''}</div>
      ${baixas.length ? `<div class="linha" style="color:var(--vermelho)">⚠️ Abaixo da média: ${esc(baixas.join(', '))}</div>` : ''}
      ${(() => { const c = D.coc && D.coc[f.id]; if (!c) return ''; const nao = c.finalizadas.filter(x => !x.entregue).length, est = c.recomendacoes.estudar.map(x => x.materia);
        return (nao ? `<div class="linha" style="color:var(--vermelho)">📋 COC: ${plural(nao, 'avaliação não entregue', 'avaliações não entregues')}</div>` : '') +
          (est.length ? `<div class="linha">📘 COC pede estudar mais: <b>${esc(est.join(', '))}</b></div>` : ''); })()}
    </div>`;
  }
  h += '</div>';

  const prontos = D.atalhos.filter(a => a.alvo);
  h += '<h2>Abrir</h2><div class="atalhosInicio"><button class="chip" onclick="abrirPortal()">📝 Portal de avaliações</button><button class="chip" onclick="abrirEduxe()">📊 Notas do Eduxe Go</button>' + prontos.map(a =>
    `<button class="chip" onclick="abrirAtalho('${a.id}')">${esc(a.nome)}</button>`).join('') + '</div>';

  const todos = pendentes('todas');
  const atrasados = todos.filter(i => i.data && diasAte(i.data) < 0).sort(porData);
  const hoje = todos.filter(i => i.data && diasAte(i.data) === 0);
  const amanha = todos.filter(i => i.data && diasAte(i.data) === 1);
  const semana = todos.filter(i => i.data && diasAte(i.data) >= 2 && diasAte(i.data) <= 7).sort(porData);
  const avisosHoje = D.itens.filter(i => i.tipo === 'aviso' && !i.feito && i.data && diasAte(i.data) >= 0 && diasAte(i.data) <= 1);

  h += `<div class="botoes" style="margin-top:14px"><button class="btn claro" onclick="mandarNoGrupo(mensagemSemana())">📤 Mandar a agenda da semana no grupo</button></div>`;
  if (atrasados.length) h += '<h2 style="color:var(--vermelho)">Atrasados</h2>' + lista(atrasados);
  h += '<h2>Hoje</h2>' + (hoje.length || avisosHoje.filter(i => diasAte(i.data) === 0).length
    ? lista(hoje.concat(avisosHoje.filter(i => diasAte(i.data) === 0))) : '<div class="cartao vazio">Nada para hoje 🎉</div>');
  h += '<h2>Amanhã</h2>' + (amanha.length || avisosHoje.filter(i => diasAte(i.data) === 1).length
    ? lista(amanha.concat(avisosHoje.filter(i => diasAte(i.data) === 1))) : '<div class="cartao vazio">Nada para amanhã</div>');
  if (semana.length) h += '<h2>Próximos dias</h2>' + lista(semana);

  if (!D.itens.length) h += `<div class="cartao pequeno" style="margin-top:14px">
    <b>Como começar</b><br>1. Toque em ⚙︎ e coloque o nome das meninas.<br>
    2. Em <b>Escola</b>, ligue os botões aos apps da agenda, das notas e do portal.<br>
    3. No WhatsApp, segure um recado › Compartilhar › <b>Estudos</b>.</div>`;
  return h;
}
function quandoCurto(s) { const n = diasAte(s); return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + plural(n, 'dia', 'dias'); }
const porData = (a, b) => (a.data || '9999').localeCompare(b.data || '9999');

function lista(itens) {
  return '<div class="cartao" style="padding-top:2px;padding-bottom:2px">' + itens.map(linhaItem).join('') + '</div>';
}
function linhaItem(i) {
  const n = i.data ? diasAte(i.data) : null;
  const cls = ['item', i.feito ? 'feito' : '', !i.feito && n !== null && n < 0 ? 'atrasado' : '', !i.feito && n !== null && n >= 0 && n <= 1 ? 'logo' : ''].join(' ');
  const titulo = [i.materia, i.titulo].filter(Boolean).join(' — ') || TIPOS[i.tipo].nome;
  return `<div class="${cls}">
    <button class="marcar" onclick="marcar('${i.id}')" aria-label="Marcar como feito">${i.feito ? '✓' : ''}</button>
    <div class="texto" onclick="editarItem('${i.id}')">
      <div class="principal">${i.assunto && !i.materia && !['prova', 'tarefa'].includes(i.assunto) ? `<span class="tipo" style="background:${categoria(i.assunto)[2]}1A;color:${categoria(i.assunto)[2]}">${esc(categoria(i.assunto)[1])}</span>` : `<span class="tipo ${i.tipo}">${TIPOS[i.tipo].nome}</span>`}${esc(titulo)}${i.recado && ((D.recados.find(r => r.id === i.recado) || {}).anexos || []).length ? ' 📎' : ''}</div>
      <div class="detalhe">${etiquetaFilha(i.filha)}<span class="quando">${esc(quando(i.data))}</span></div>
      ${i.disciplinas && i.disciplinas.length > (i.cocTitulo ? 0 : 1) ? `<div class="detalhe" style="color:var(--texto)">📚 ${esc(discTexto(materiasDoItem(i)))}</div>` : ''}
      ${i.obs && !i.recado && !i.cocTitulo ? `<div class="obs">${esc(i.obs.length > 160 ? i.obs.slice(0, 160) + '…' : i.obs)}</div>` : ''}
    </div>
  </div>`;
}
function marcar(id) {
  const i = D.itens.find(x => x.id === id); if (!i) return;
  i.feito = !i.feito; salvar(); desenhar();
  if (i.feito) avisar((i.tipo === 'prova' ? 'Prova' : TIPOS[i.tipo].nome) + ' marcada como feita.', () => { i.feito = false; salvar(); desenhar(); });
}

// ------------------------------------------------------------ tela Agenda
function telaAgenda() {
  let h = '<div class="filtros">' + [['todas', 'Todas']].concat(D.filhas.map(f => [f.id, primeiroNome(f.nome)]))
    .map(([v, n]) => `<button class="chip ${filtro.filha === v ? 'ativo' : ''}" onclick="filtro.filha='${v}';desenhar()">${esc(n)}</button>`).join('') + '</div>';
  h += '<div class="filtros">' + [['pendentes', 'A fazer'], ['prova', 'Provas'], ['trabalho', 'Trabalhos'], ['tarefa', 'Tarefas'],
    ['evento', 'Eventos'], ['aviso', 'Avisos'], ['feitos', 'Feitos']]
    .map(([v, n]) => `<button class="chip ${filtro.tipo === v ? 'ativo' : ''}" onclick="filtro.tipo='${v}';desenhar()">${n}</button>`).join('') + '</div>';

  const at = anoLetivoAtual(), velhos = [...new Set(D.itens.map(anoDoItem).filter(a => a < at))].sort((a, b) => b - a);
  if (velhos.length) h += '<div class="filtros">' + [[null, 'Ano letivo ' + at]].concat(velhos.map(a => [a, String(a)]))
    .map(([v, n]) => `<button class="chip ${filtro.ano === v ? 'ativo' : ''}" onclick="filtro.ano=${v};desenhar()">${n}</button>`).join('') + '</div>';
  let itens = D.itens.filter(i => serveFilha(i, filtro.filha) && (filtro.ano ? anoDoItem(i) === filtro.ano : anoDoItem(i) >= at));
  if (filtro.tipo === 'pendentes') itens = itens.filter(i => !i.feito);
  else if (filtro.tipo === 'feitos') itens = itens.filter(i => i.feito);
  else itens = itens.filter(i => i.tipo === filtro.tipo && !i.feito);
  itens.sort(porData);
  if (filtro.tipo === 'feitos') itens.reverse();

  if (!itens.length) h += '<div class="cartao vazio">Nada aqui. Toque em + para anotar.</div>';
  else {
    // agrupa por data
    let grupo = null, buf = [];
    const fechar = () => { if (buf.length) { h += `<h2>${esc(grupo)}</h2>` + lista(buf); buf = []; } };
    for (const i of itens) {
      const g = !i.data ? 'Sem data' : diasAte(i.data) < 0 && !i.feito ? 'Atrasados' : diasAte(i.data) === 0 ? 'Hoje' : diasAte(i.data) === 1 ? 'Amanhã' : dataCurta(i.data);
      if (g !== grupo) { fechar(); grupo = g; }
      buf.push(i);
    }
    fechar();
  }
  h += `<button class="mais" onclick="editarItem()" aria-label="Nova anotação">+</button>`;
  return h;
}

// ------------------------------------------------------------ janela (formulários)
function abrirJanela(html) {
  $('#janela').innerHTML = html;
  $('#janela').classList.remove('escondido');
  $('#fundoJanela').classList.remove('escondido');
  $('#janela').scrollTop = 0;
}
function fecharJanela() {
  $('#janela').classList.add('escondido');
  $('#fundoJanela').classList.add('escondido');
}
function opcoes(lista, atual) {
  return lista.map(([v, n]) => `<option value="${esc(v)}" ${v === atual ? 'selected' : ''}>${esc(n)}</option>`).join('');
}
function campoFilha(atual) {
  return opcoes(D.filhas.map(f => [f.id, f.nome]).concat([['ambas', 'As duas']]), atual);
}
function campoMateria(atual) {
  const l = [['', '— nenhuma —']].concat(D.materias.map(m => [m, m]));
  if (atual && !D.materias.includes(atual)) l.push([atual, atual]);
  return opcoes(l, atual || '');
}

function editarItem(id, pre) {
  const i = id ? D.itens.find(x => x.id === id) : Object.assign({
    tipo: 'tarefa', filha: filtro.filha !== 'todas' ? filtro.filha : D.filhas[0].id, materia: '', data: hojeISO(1), titulo: '', obs: '',
  }, pre || {});
  abrirJanela(`<h3>${id ? 'Editar' : 'Nova anotação'}</h3>
    <label class="campo ${i.recado ? 'escondido' : ''}">Tipo<div class="escolhas" id="escTipo">${Object.keys(TIPOS).map(t =>
      `<button type="button" class="chip ${i.tipo === t ? 'ativo' : ''}" data-v="${t}">${TIPOS[t].nome}</button>`).join('')}</div></label>
    ${i.assunto || i.recado ? `<label class="campo">Assunto<div class="escolhas" id="escAssunto">${CATEGORIAS.map(c =>
      `<button type="button" class="chip ${(i.assunto || 'comunicado') === c[0] ? 'ativo' : ''}" data-v="${c[0]}">${esc(c[1])}</button>`).join('')}</div></label>` : ''}
    <label class="campo">Para<select id="fFilha">${campoFilha(i.filha)}</select></label>
    ${(i.recado || i.assunto) && !i.materia ? `<div id="campoMateria" class="escondido"><label class="campo">Matéria<select id="fMateria">${campoMateria(i.materia)}</select></label></div>
      <div class="pequeno" style="margin:-4px 2px 12px"><a href="#" onclick="document.getElementById('campoMateria').classList.remove('escondido');this.parentNode.remove();return false">+ ligar a uma matéria</a> (comunicado geral não tem matéria)</div>`
    : `<label class="campo">${(i.disciplinas || []).length > 1 ? 'Matérias' : 'Matéria'} <span style="font-weight:400">(toque em uma ou mais)</span><div class="escolhas" id="escMaterias">${(() => {
        const marcadas = new Set(materiasDoItem(i));
        const lista = D.materias.concat([...marcadas].filter(m => !D.materias.includes(m)));
        return lista.map(m => `<button type="button" class="chip ${marcadas.has(m) ? 'ativo' : ''}" data-v="${esc(m)}">${esc(m)}</button>`).join('');
      })()}</div></label>`}
    <label class="campo">Data (entrega, prova ou evento)<input type="date" id="fData" value="${esc(i.data || '')}"></label>
    <label class="campo">O quê<input id="fTitulo" value="${esc(i.titulo)}" placeholder="${i.recado ? 'Ex.: Horário das aulas de recuperação' : 'Ex.: capítulo 4, páginas 30 a 35'}"></label>
    <label class="campo">Detalhes<textarea id="fObs" placeholder="Opcional">${esc(i.obs)}</textarea></label>
    <div class="botoes">
      <button class="btn" onclick="salvarItem('${id || ''}', '${pre && pre.recado ? pre.recado : ''}')">Salvar</button>
      <button class="btn claro" onclick="fecharJanela()">Cancelar</button>
    </div>
    ${i.recado && D.recados.some(r => r.id === i.recado) ? `<div class="botoes" style="margin-top:10px"><button class="btn claro" onclick="fecharJanela();filtroRecados='todos';irPara('recados');setTimeout(()=>{const e=document.getElementById('rec-${i.recado}');if(e)e.scrollIntoView();},50)">📎 Ver o recado original${(D.recados.find(r => r.id === i.recado).anexos || []).length ? ' e anexos' : ''}</button></div>` : ''}
    ${id ? `<div class="botoes" style="margin-top:10px"><button class="btn verde" onclick="mandarNoGrupo(mensagemItem(D.itens.find(x=>x.id==='${id}')))">📤 Mandar no grupo</button><button class="btn perigo" onclick="apagarItem('${id}')">Apagar</button></div>` : ''}`);
  document.querySelectorAll('#escMaterias .chip').forEach(b => b.onclick = () => b.classList.toggle('ativo'));
  for (const g of ['#escTipo', '#escAssunto']) document.querySelectorAll(g + ' .chip').forEach(b => b.onclick = () => {
    document.querySelectorAll(g + ' .chip').forEach(x => x.classList.remove('ativo')); b.classList.add('ativo');
  });
}
function salvarItem(id, recadoId) {
  const tipo = $('#escTipo .chip.ativo').dataset.v;
  const dados = {
    tipo, filha: $('#fFilha').value, materia: $('#fMateria') ? $('#fMateria').value : '', data: $('#fData').value,
    titulo: $('#fTitulo').value.trim(), obs: $('#fObs').value.trim(),
  };
  const ass = $('#escAssunto .chip.ativo'); if (ass) dados.assunto = ass.dataset.v;
  if ($('#escMaterias')) {
    const ms = [...document.querySelectorAll('#escMaterias .chip.ativo')].map(b => b.dataset.v);
    dados.materia = ms.length === 1 ? ms[0] : '';
    dados.disciplinas = ms.length > 1 ? ms : [];
  }
  // item que veio de recado: o tipo sai do assunto (é o que decide os avisos de véspera)
  if (ass && D.itens.find(x => x.id === id) && D.itens.find(x => x.id === id).recado) dados.tipo = tipoDoAssunto(dados.assunto);
  if (!dados.materia && !dados.titulo && !dados.obs) { avisar('Escreva o que é.'); return; }
  if (id) Object.assign(D.itens.find(x => x.id === id), dados);
  else {
    const novo = Object.assign({ id: novoId(), feito: false, criadoEm: new Date().toISOString() }, dados);
    D.itens.push(novo);
    if (recadoId) { const r = D.recados.find(x => x.id === recadoId); if (r) { r.lido = true; (r.itens = r.itens || []).push(novo.id); } }
  }
  salvar(); fecharJanela(); desenhar();
  avisar('Anotado' + (dados.data ? ' para ' + quando(dados.data) : '') + '.');
}
function apagarItem(id) {
  const pos = D.itens.findIndex(x => x.id === id); if (pos < 0) return;
  const [velho] = D.itens.splice(pos, 1);
  salvar(); fecharJanela(); desenhar();
  avisar('Apagado.', () => { D.itens.splice(pos, 0, velho); salvar(); desenhar(); });
}

// ------------------------------------------------------------ tela Notas (separada por ano letivo)
const anoHoje = () => new Date().getFullYear();
const anoDe = n => n.ano || 2026;                    // notas trazidas antes da 1.20 são do ano letivo de 2026
const ch = (fid, ano) => fid + '@' + ano;            // chave de boletim/ordem por filha e ano
let anoNotas = null;                                 // ano escolhido na aba Notas (null = automático)
function anosComNota(fid) { return [...new Set(D.notas.filter(n => n.filha === fid).map(anoDe))].sort((a, b) => b - a); }
/** Ano mostrado: o escolhido; senão o atual se já tem nota; senão o último com nota. */
function anoVisto(fid) {
  const anos = anosComNota(fid);
  if (anoNotas && (anos.includes(anoNotas) || anoNotas === anoLetivoAtual())) return anoNotas;
  return anos.includes(anoLetivoAtual()) ? anoLetivoAtual() : (anos[0] || anoLetivoAtual());
}
const notasDe = (fid, ano) => D.notas.filter(n => n.filha === fid && anoDe(n) === ano);
function mediaDe(fid, materia, ano) {
  if (ano === undefined) ano = anoVisto(fid);
  const v = notasDe(fid, ano).filter(n => n.materia === materia && n.valor !== '' && n.valor != null).map(n => Number(n.valor));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
/** Para o Início: só o ano letivo atual (as notas de 2026 não geram alerta em 2027). */
function materiasAbaixo(fid) {
  const ano = anoLetivoAtual();
  if (!notasDe(fid, ano).length) return [];
  return materiasDaFilha(fid, ano).filter(m => { const x = mediaDe(fid, m, ano); return x !== null && x < D.ajustes.mediaMinima; });
}
const fmt = n => n == null ? '' : (Math.round(n * 10) / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Matérias da filha: a ordem do boletim do Eduxe Go (se já foi trazido) e depois as que têm nota lançada à mão. */
function materiasDaFilha(fid, ano) {
  if (ano === undefined) ano = anoVisto(fid);
  let ordem = (D.ordemMaterias && D.ordemMaterias[ch(fid, ano)]) || [];
  // sem a ordem guardada: usa a ordem em que as notas do boletim entraram (é a mesma do Eduxe Go)
  if (!ordem.length) ordem = [...new Set(notasDe(fid, ano).filter(n => n.detalhe).map(n => n.materia))];
  if (!ordem.length) return D.materias;
  const extras = D.materias.filter(m => !ordem.includes(m) && notasDe(fid, ano).some(n => n.materia === m));
  return ordem.concat(extras);
}
/** 1.20: notas, boletins e ordem passam a ser guardados por ano letivo; o que já existia é de 2026. */
function separarPorAnoLetivo() {
  let mudou = false;
  for (const n of D.notas) if (!n.ano) { n.ano = 2026; mudou = true; }
  for (const mapa of ['boletim', 'ordemMaterias', 'boletimBruto']) {
    const m = D[mapa]; if (!m) continue;
    for (const k of Object.keys(m)) if (!k.includes('@')) { if (!m[k + '@2026']) m[k + '@2026'] = m[k]; delete m[k]; mudou = true; }
  }
  if (mudou) salvar();
}
/** Conserta boletins trazidos na 1.12–1.15: colunas do fim (PO, MA…) guardadas como avaliação do bimestre. */
function consertarColunasFinais() {
  let mudou = false;
  for (const fid of Object.keys(D.boletimBruto || {})) {
    const b = D.boletimBruto[fid], esq = b.esquema || [];
    const doBimestre = new Set();
    for (const c of esq) { if (c.comp === 'MB') break; if (c.comp) doBimestre.add(c.comp); }
    esq.forEach((c, i) => { if (c.comp && c.comp !== 'MB' && !doBimestre.has(c.comp)) { esq[i] = { extra: c.comp }; mudou = true; } });
  }
  for (const n of D.notas) {
    if (!n.detalhe) continue;
    const primeiro = D.notas.find(x => x.filha === n.filha && anoDe(x) === anoDe(n) && x.materia === n.materia && x.periodo === 1 && x.detalhe);
    const validas = primeiro ? new Set(Object.keys(primeiro.detalhe)) : null;
    for (const c of Object.keys(n.detalhe)) {
      if (c === 'MB' || !validas || validas.has(c)) continue;
      const k = ch(n.filha, anoDe(n));
      const bol = ((D.boletim = D.boletim || {})[k] = D.boletim[k] || {});
      const reg = (bol[n.materia] = bol[n.materia] || { rec: {}, extra: {} });
      reg.extra = reg.extra || {};
      if (reg.extra[c] === undefined) reg.extra[c] = c === 'PO' ? Math.round(n.detalhe[c] * 100) / 10 : n.detalhe[c];
      delete n.detalhe[c]; mudou = true;
    }
  }
  if (mudou) salvar();
}
/** Apaga avaliações do portal que eram do passado e viraram "ano que vem" (data sem ano na página). */
function limparDatasFalsasDoPortal() {
  const antes = D.itens.length;
  D.itens = D.itens.filter(i => {
    if (i.origem !== 'portal' || !i.data || !/^Do (portal|COC): /.test(i.obs || '')) return true;
    const linha = i.obs.replace(/^Do (portal|COC): /, '');
    if (/voce (entregou|nao entregou)/.test(sem(linha))) return false;
    const m = linha.match(/\b(\d{1,2})\s*\/\s*(\d{1,2})(?!\s*\/\s*\d)/);
    if (!m) return true;
    const anoCriado = new Date(i.criadoEm || Date.now()).getFullYear();
    const [a, mes, dia] = i.data.split('-').map(Number);
    return !(a > anoCriado && mes === Number(m[2]) && dia === Number(m[1]));
  });
  if (D.itens.length !== antes) { salvar(); return antes - D.itens.length; }
  return 0;
}
/** Arruma nomes de matéria que entraram em MAIÚSCULAS (ex.: "CIENCIAS SOCIAIS" → "Ciências Sociais"). */
function arrumarNomesMaterias() {
  let mudou = false;
  for (const m of D.materias.slice()) {
    if (m.length < 4 || m !== m.toUpperCase()) continue;
    const n = sem(m).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
    const outra = D.materias.find(x => x !== m && sem(x) === sem(m));
    const novo = outra || APELIDOS_MATERIA[n] || nomeBonito(m);
    if (novo === m) continue;
    D.notas.forEach(n => { if (n.materia === m) n.materia = novo; });
    D.itens.forEach(i => { if (i.materia === m) i.materia = novo; });
    for (const f of Object.keys(D.ordemMaterias || {})) D.ordemMaterias[f] = D.ordemMaterias[f].map(x => x === m ? novo : x);
    for (const f of Object.keys(D.boletim || {})) if (D.boletim[f][m]) { D.boletim[f][novo] = D.boletim[f][m]; delete D.boletim[f][m]; }
    D.materias = [...new Set(D.materias.map(x => x === m ? novo : x))];
    mudou = true;
  }
  if (mudou) salvar();
}
let vistaNotas = 'resumo';
function telaNotas() {
  if (!filhaNotas || !filha(filhaNotas)) filhaNotas = D.filhas[0].id;
  const P = D.ajustes.periodos, min = D.ajustes.mediaMinima;
  let h = '<div class="filtros">' + D.filhas.map(f =>
    `<button class="chip ${filhaNotas === f.id ? 'ativo' : ''}" onclick="filhaNotas='${f.id}';desenhar()">${esc(primeiroNome(f.nome))}</button>`).join('') + '</div>';
  h += `<div class="botoes" style="margin-bottom:10px"><button class="btn claro" onclick="abrirEduxe()">📊 Trazer do Eduxe Go</button><button class="btn claro" onclick="colarBoletim()">📋 Colar boletim</button></div>`;
  h += '<div class="filtros">' + [['resumo', 'Resumo'], ['completo', 'Boletim completo'], ['coc', 'COC']].map(([v, n]) =>
    `<button class="chip ${vistaNotas === v ? 'ativo' : ''}" onclick="vistaNotas='${v}';desenhar()">${n}</button>`).join('') + '</div>';
  if (vistaNotas === 'coc') return h + telaCoc(filhaNotas);
  // ano letivo
  const ano = anoVisto(filhaNotas), anos = [...new Set(anosComNota(filhaNotas).concat([anoLetivoAtual()]))].sort((a, b) => b - a);
  const bruto = D.boletimBruto && D.boletimBruto[ch(filhaNotas, ano)];
  if (anos.length > 1) h += '<div class="filtros">' + anos.map(a =>
    `<button class="chip ${a === ano ? 'ativo' : ''}" onclick="anoNotas=${a};desenhar()">Ano letivo ${a}</button>`).join('') + '</div>';
  h += `<div class="pequeno" style="padding:0 4px 8px"><b>Ano letivo ${ano}</b>${bruto && bruto.serie ? ' · ' + bruto.serie + 'º ano' : ''}${ano < anoLetivoAtual() ? ' — notas do ano passado, só para consulta' : ''}</div>`;
  if (!notasDe(filhaNotas, ano).length) return h + `<div class="cartao vazio">Ainda não há notas de ${ano}. Quando sair o 1º bimestre, use <b>Colar boletim</b>.${anosComNota(filhaNotas).length ? `<br><br><a href="#" onclick="anoNotas=${anosComNota(filhaNotas)[0]};desenhar();return false">Ver as notas de ${anosComNota(filhaNotas)[0]}</a>` : ''}</div>`;
  if (vistaNotas === 'completo') return h + telaBoletimCompleto(filhaNotas, min, ano);

  const mats = materiasDaFilha(filhaNotas, ano);
  h += `<div class="cartao"><table class="notas"><tr><th>Matéria</th>${Array.from({ length: P }, (_, k) => `<th>${k + 1}º</th>`).join('')}<th>Média</th></tr>`;
  for (const m of mats) {
    h += `<tr><td>${esc(m)}</td>`;
    for (let p = 1; p <= P; p++) {
      const n = notasDe(filhaNotas, ano).find(x => x.materia === m && x.periodo === p);
      const tem = n && n.valor !== '' && n.valor != null;
      h += `<td class="n ${tem ? 'tem' : ''} ${tem && Number(n.valor) < min ? 'baixa' : ''}" ${tem ? `onclick="verNota('${esc(m).replace(/'/g, "\\'")}',${p})"` : ''}>${tem ? fmt(Number(n.valor)) : '—'}</td>`;
    }
    const md = mediaDe(filhaNotas, m, ano);
    h += `<td class="media ${md !== null && md < min ? 'baixa' : ''}">${md === null ? '' : fmt(md)}</td></tr>`;
  }
  h += '</table></div>';
  h += `<div class="pequeno" style="padding:0 4px 6px">Toque numa nota para ver as avaliações do bimestre. Em vermelho: abaixo de ${fmt(min)}.</div>`;

  // todas as avaliações abaixo da média, do bimestre mais recente para o mais antigo
  const atencao = [];
  for (const n of notasDe(filhaNotas, ano).filter(x => x.detalhe)) {
    for (const c of compsDe(n.detalhe)) if (n.detalhe[c] < min) atencao.push({ p: n.periodo, m: n.materia, c, v: n.detalhe[c] });
  }
  if (atencao.length) {
    h += `<h2>${plural(atencao.length, 'avaliação abaixo', 'avaliações abaixo')} de ${fmt(min)}</h2>`;
    for (let p = P; p >= 1; p--) {
      const doBim = atencao.filter(a => a.p === p).sort((a, b) => mats.indexOf(a.m) - mats.indexOf(b.m) || a.v - b.v);
      if (!doBim.length) continue;
      h += `<div class="pequeno" style="margin:12px 4px 6px;font-weight:700">${p}º bimestre · ${plural(doBim.length, 'avaliação', 'avaliações')}</div>`;
      h += '<div class="cartao" style="padding-top:2px;padding-bottom:2px">' + doBim.map(a =>
        `<div class="item" onclick="verNota('${esc(a.m).replace(/'/g, "\\'")}',${a.p})"><div class="texto"><div class="principal">${esc(a.m)} <span style="color:var(--vermelho)">${fmt(a.v)}</span></div>
         <div class="detalhe">${a.c} — ${esc(nomeComp(a.c))}</div></div></div>`).join('') + '</div>';
    }
  }
  return h;
}

/** Só para ver: as avaliações do bimestre, a média e a recuperação. */
function verNota(materia, periodo) {
  const ano = anoVisto(filhaNotas);
  const n = notasDe(filhaNotas, ano).find(x => x.materia === materia && x.periodo === periodo);
  if (!n) return;
  const min = D.ajustes.mediaMinima;
  const det = n.detalhe ? compsDe(n.detalhe).map(c =>
    `<tr><td>${c} <span class="pequeno">${esc(nomeComp(c))}</span></td><td class="n tem ${n.detalhe[c] < min ? 'baixa' : ''}">${fmt(n.detalhe[c])}</td></tr>`).join('') : '';
  const bol = D.boletim && D.boletim[ch(filhaNotas, ano)] && D.boletim[ch(filhaNotas, ano)][materia];
  const rec = bol && bol.rec && bol.rec[periodo <= 2 ? 1 : 2];
  abrirJanela(`<h3>${esc(materia)} — ${periodo}º ${esc(D.ajustes.nomePeriodo.toLowerCase())} de ${ano}</h3>
    <div class="pequeno" style="margin-bottom:10px">${esc(filha(filhaNotas).nome)}</div>
    <div class="cartao"><table class="notas">${det}
      <tr><td><b>Média do bimestre</b></td><td class="media ${Number(n.valor) < min ? 'baixa' : ''}">${fmt(Number(n.valor))}</td></tr>
      ${rec !== undefined ? `<tr><td>Recuperação do ${periodo <= 2 ? '1º' : '2º'} semestre</td><td class="n tem">${fmt(rec)}</td></tr>` : ''}</table></div>
    <div class="botoes"><button class="btn claro" onclick="fecharJanela()">Fechar</button></div>`);
}
function editarNota(materia, periodo) { verNota(materia, periodo); }

// ------- Boletim completo: a tabela como o Eduxe Go mostra
const GRUPO_EXTRA = { TP: 'MÉDIA ANUAL', PO: 'MÉDIA ANUAL', MA: 'MÉDIA ANUAL', FI: 'REC FINAL', DE: '2 CONS', MF: 'MÉDIA FINAL', RES: 'MÉDIA ANUAL ', AN: 'MÉDIA ANUAL ' };   // como no Eduxe Go (o último grupo também se chama MÉDIA ANUAL)
const NOTA_FINAL = ['MA', 'MF', 'FI'];   // colunas do fim que são nota de 0 a 10 (ficam vermelhas abaixo da média)
function grupoDaColuna(col) {
  if (col.comp) return col.bim + 'º BIMESTRE';
  if (col.rec) return 'REC SEM' + col.rec;
  return GRUPO_EXTRA[col.extra] || '';
}
/** Para boletins trazidos antes desta versão: remonta a tabela com o que foi guardado. */
function boletimDerivado(fid, ano) {
  const doAno = notasDe(fid, ano), bolAno = (D.boletim && D.boletim[ch(fid, ano)]) || {};
  const mats = materiasDaFilha(fid, ano).filter(m => doAno.some(n => n.materia === m && n.detalhe));
  if (!mats.length) return null;
  const P = D.ajustes.periodos, esquema = [], rotulos = [];
  for (let b = 1; b <= P; b++) {
    const comps = [...new Set(doAno.filter(n => n.periodo === b && n.detalhe).flatMap(n => compsDe(n.detalhe)))];
    comps.concat(['MB']).forEach(c => { esquema.push({ bim: b, comp: c }); rotulos.push(c === 'MB' && b > 2 ? 'MÉD' : c); });
    if (P === 4 && (b === 2 || b === 4)) { esquema.push({ rec: b / 2 }); rotulos.push('RS' + b / 2); }
  }
  const extrasVistos = new Set(Object.values(bolAno).flatMap(r => Object.keys(r.extra || {})));
  const finais = extrasVistos.has('PO') ? ['PO', 'MA', 'FI', 'DE', 'MF', 'RES'] : ['TP', 'FI', 'DE', 'MF', 'RES', 'AN'];
  finais.forEach(x => { esquema.push({ extra: x }); rotulos.push(x === 'MF' && extrasVistos.has('PO') ? 'M.F' : x); });
  const linhas = mats.map(m => {
    const bol = bolAno[m] || { rec: {}, extra: {} };
    return { nome: m, valores: esquema.map(col => {
      let v;
      if (col.comp) { const n = doAno.find(x => x.materia === m && x.periodo === col.bim); v = n && (col.comp === 'MB' ? n.valor : n.detalhe && n.detalhe[col.comp]); }
      else if (col.rec) v = bol.rec && bol.rec[col.rec];
      else v = bol.extra && bol.extra[col.extra];
      return v === undefined || v === null ? '' : String(v);
    }) };
  });
  return { rotulos, esquema, linhas, legenda: [] };
}
function telaBoletimCompleto(fid, min, ano) {
  const b = (D.boletimBruto && D.boletimBruto[ch(fid, ano)]) || boletimDerivado(fid, ano);
  if (!b) return '<div class="cartao vazio">Ainda não há boletim desta filha. Use <b>Colar boletim</b> (ou Trazer do Eduxe Go).</div>';
  const esq = b.esquema;
  // 1ª linha: grupos (1º BIMESTRE, REC SEM1, MÉDIA ANUAL…)
  let g = '<tr><th class="fixa" rowspan="2">Disciplinas</th>';
  for (let i = 0; i < esq.length;) {
    const nome = grupoDaColuna(esq[i]); let j = i + 1;
    while (j < esq.length && grupoDaColuna(esq[j]) === nome) j++;
    g += `<th colspan="${j - i}" class="ini grupo">${esc(nome)}</th>`; i = j;
  }
  g += '</tr><tr>' + esq.map((c, i) => `<th class="${i === 0 || grupoDaColuna(esq[i - 1]) !== grupoDaColuna(c) ? 'ini' : ''}">${esc(b.rotulos[i] || c.comp || c.extra || ('RS' + c.rec))}</th>`).join('') + '</tr>';
  const linhas = b.linhas.map(l => `<tr class="${l.faltas ? 'faltas' : ''}"><td class="fixa">${esc(l.nome)}</td>` + esq.map((c, i) => {
    const bruto = l.valores[i] || '';
    const v = valorNota(bruto);
    const nota = c.comp || NOTA_FINAL.includes(c.extra);
    const txt = bruto === '' ? '' : (l.faltas || !nota ? String(bruto).replace('.', ',') : v !== null ? fmt(v) : bruto);
    const cls = [i === 0 || grupoDaColuna(esq[i - 1]) !== grupoDaColuna(c) ? 'ini' : '', c.comp === 'MB' || c.extra === 'MA' || c.extra === 'MF' ? 'mb' : '', !l.faltas && nota && v !== null && v < min ? 'baixa' : ''].join(' ');
    return `<td class="${cls}">${esc(txt)}</td>`;
  }).join('') + '</tr>').join('');
  let h = `<div class="boletimWrap"><table class="boletim">${g}${linhas}</table></div>
    <div class="pequeno" style="padding:6px 4px">Arraste a tabela para o lado para ver os outros bimestres, a recuperação e as médias finais.${b.em ? ' Trazido em ' + new Date(b.em).toLocaleDateString('pt-BR') + '.' : ''}</div>`;
  const leg = b.legenda && b.legenda.length ? b.legenda : Object.entries(COMPONENTES).concat(Object.entries(D.legendas || {}).filter(([k]) => !COMPONENTES[k]));
  h += '<h2>Legenda</h2><div class="cartao pequeno legenda">' + leg.map(([k, d]) => `<div><b>${esc(k)}</b> — ${esc((d.charAt(0) + d.slice(1).toLowerCase()).replace(/\bcoc\b/g, 'COC').replace(/são luís/g, 'São Luís').replace(/r\.sem/g, 'recuperação semestral'))}</div>`).join('') + '</div>';
  return h;
}
function salvarNota(materia, periodo) {
  const txt = $('#fNota').value.replace(',', '.').trim();
  const v = Number(txt);
  if (txt === '' || isNaN(v) || v < 0 || v > 10) { avisar('Digite uma nota de 0 a 10.'); return; }
  const ano = anoVisto(filhaNotas);
  let n = notasDe(filhaNotas, ano).find(x => x.materia === materia && x.periodo === periodo);
  if (!n) { n = { id: novoId(), filha: filhaNotas, materia, periodo, ano }; D.notas.push(n); }
  n.valor = v; n.obs = $('#fNotaObs').value.trim();
  salvar(); fecharJanela(); desenhar();
}
function apagarNota(id) {
  const pos = D.notas.findIndex(x => x.id === id); if (pos < 0) return;
  const [velha] = D.notas.splice(pos, 1); salvar(); fecharJanela(); desenhar();
  avisar('Nota apagada.', () => { D.notas.splice(pos, 0, velha); salvar(); desenhar(); });
}

// ------------------------------------------------------------ Recados (WhatsApp)
/** Lê um recado e sugere tipo, data, matéria e filha. */
function interpretar(texto, doPortal) {   // doPortal: data sem ano é deste ano (o portal lista o que já passou)
  const t = sem(texto);
  const r = { tipo: 'aviso', data: '', materia: '', filha: '' };
  if (/\b(prova|avaliac|simulado|teste|recuperac)/.test(t)) r.tipo = 'prova';
  else if (/\b(trabalho|projeto|seminario|maquete|pesquisa)/.test(t)) r.tipo = 'trabalho';
  else if (/\b(tarefa|dever|licao|atividade|exercicio|para casa|caderno de estudo)/.test(t)) r.tipo = 'tarefa';
  else if (/\b(reuniao|evento|passeio|festa|feira|apresentacao|excursao|palestra|olimpiada|feriado|nao havera aula|entrega de boletim)/.test(t)) r.tipo = 'evento';

  for (const m of D.materias) {
    const nm = sem(m);
    const curtos = { 'matematica': 'mat', 'portugues': 'port', 'educacao fisica': 'ed\\.? fisica', 'geografia': 'geo', 'historia': 'hist', 'ciencias': 'cienc' };
    const re = new RegExp('\\b(' + nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (curtos[nm] ? '|' + curtos[nm] + '\\b' : '') + ')');
    if (re.test(t)) { r.materia = m; break; }
  }

  for (const f of D.filhas) {
    const nome = sem(primeiroNome(f.nome));
    const at = anoLetivoAtual();
    const nums = [serieDe(f, at), (f.series || {})[at + 1] || ''].map(x => (String(x).match(/\d+/) || [''])[0]).filter(Boolean);
    const ext = { 1: 'primeiro', 2: 'segundo', 3: 'terceiro', 4: 'quarto', 5: 'quinto', 6: 'sexto', 7: 'setimo', 8: 'oitavo', 9: 'nono' };
    const reSerie = nums.length ? new RegExp(nums.map(n => '\\b' + n + '\\s*(º|°|o|ª)?\\s*(ano|serie)|\\b' + ext[n] + ' ano').join('|')) : null;
    if ((nome.length > 2 && !/^filha$/.test(nome) && new RegExp('\\b' + nome + '\\b').test(t)) || (reSerie && reSerie.test(t))) { r.filha = f.id; break; }
  }

  // datas: 12/03, 12/03/2027, 12-03, "dia 12", hoje, amanhã, dias da semana
  const hoje = dataDe(hojeISO());
  let m = t.match(/\b(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?\b/);
  if (m) {
    let ano = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : hoje.getFullYear();
    let d = new Date(ano, Number(m[2]) - 1, Number(m[1]), 12);
    if (!doPortal && !m[3] && d < hoje && (hoje - d) / 86400000 > 60) d = new Date(ano + 1, Number(m[2]) - 1, Number(m[1]), 12);
    if (d.getMonth() === Number(m[2]) - 1) r.data = iso(d);
  }
  const meses = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  if (!r.data && (m = t.match(new RegExp('\\b(\\d{1,2})\\s*de\\s*(' + meses.join('|') + ')')))) {
    let d = new Date(hoje.getFullYear(), meses.indexOf(m[2]), Number(m[1]), 12);
    if (!doPortal && d < hoje && (hoje - d) / 86400000 > 60) d.setFullYear(d.getFullYear() + 1);
    r.data = iso(d);
  }
  if (!r.data && (m = t.match(/\bdia\s+(\d{1,2})\b/))) {
    let d = new Date(hoje.getFullYear(), hoje.getMonth(), Number(m[1]), 12);
    if (d < hoje && !doPortal) d = new Date(hoje.getFullYear(), hoje.getMonth() + 1, Number(m[1]), 12);
    r.data = iso(d);
  }
  if (!r.data && /\bamanha\b/.test(t)) r.data = hojeISO(1);
  if (!r.data && /\bhoje\b/.test(t)) r.data = hojeISO(0);
  if (!r.data) {
    const dias = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
    const k = dias.findIndex(d => new RegExp('\\b' + d + '\\b').test(t));
    if (k >= 0) { let n = (k - hoje.getDay() + 7) % 7; if (n === 0) n = 7; r.data = hojeISO(n); }
  }
  return r;
}

// ------------------------------------------------------------ classificação dos recados
const CATEGORIAS = [
  ['prova', 'Prova e avaliação', '#C62828', /\b(prova|avaliac|simulado|teste|olimpiad|verificacao de aprendizagem)|\b(prova|avaliacao) de recuperac/],
  ['autorizacao', 'Autorização', '#6A1B9A', /\b(autoriza|termo de|assinar|assinatura|consentimento)/],
  ['financeiro', 'Financeiro', '#2E7D32', /\b(boleto|mensalidade|pagamento|pix|taxa|rematricula|matricula|r\$|reais|vencimento)/],
  ['evento', 'Reunião e evento', '#5E35B1', /\b(reuniao|evento|festa|feira|apresentac|palestra|formatura|culminancia|gincana|passeio|excursao|plantao pedagogico|mostra)/],
  ['tarefa', 'Tarefa e trabalho', '#1D4FA8', /\b(tarefa|dever|licao|atividade|exercicio|trabalho|pesquisa|para casa|entregar|entrega)/],
  ['calendario', 'Calendário e horário', '#00838F', /\b(aulas? de recuperac|plantao|feriado|recesso|ferias|calendario|horario|nao havera aula|suspens|retorno das aulas|inicio das aulas|aula normal|ponto facultativo)/],
  ['material', 'Material e uniforme', '#A85A10', /\b(material|uniforme|farda|livro|apostila|lista de|estojo|mochila)/],
  ['saude', 'Saúde', '#AD1457', /\b(saude|vacina|atestado|medicament|doenca|piolho|febre|enfermaria)/],
  ['comunicado', 'Comunicado geral', '#455A64', /.*/],
];
const ORIGENS = [['Coordenação', /coordena/], ['Direção', /\bdire(cao|tor|tora)\b/], ['Secretaria', /secretaria/], ['Financeiro', /\bfinanceiro\b|tesouraria/],
  ['Professor(a)', /\bprof(a|essor|essora)?\b/], ['Escola', /\bescola|colegio|\bcoc\b/]];
const categoria = id => CATEGORIAS.find(c => c[0] === id) || CATEGORIAS[CATEGORIAS.length - 1];
function classificarRecado(texto, anexos) {
  const t = sem(texto + ' ' + (anexos || []).map(a => a.nome || '').join(' '));
  const cat = CATEGORIAS.find(c => c[3].test(t));
  const de = (ORIGENS.find(o => o[1].test(t)) || [''])[0];
  return { categoria: cat[0], de };
}
/** Recados antigos (antes da 1.22) ganham categoria e a lista de anexos. */
function classificarAntigos() {
  let mudou = false;
  for (const r of D.recados) {
    if (r.imagem && !r.anexos) { r.anexos = [{ tipo: /\.pdf$/i.test(r.imagem) ? 'pdf' : 'imagem', uri: r.imagem, nome: '' }]; mudou = true; }
    if (!r.categoria) { Object.assign(r, classificarRecado(r.texto || '', r.anexos), { filha: r.filha || interpretar(r.texto || '').filha || 'ambas' }); mudou = true; }
  }
  if (mudou) salvar();
}

let ultimoRecebido = 0;
function juntarTexto(id, t) {
  const r = D.recados.find(x => x.id === id); if (!r) return;
  r.texto = t; Object.assign(r, classificarRecado(t, r.anexos), { filha: interpretar(t).filha || r.filha || 'ambas' });
  copiadoRecente = null; salvar(); listarRecadosSeAberto(); classificarJanela(id, true);
}
function listarRecadosSeAberto() { if (aba === 'recados' && $('#listaRecados')) listarRecados(); }
/** "Documento de fulano", "Imagem de…", ou só o nome do arquivo: texto automático do WhatsApp, não é a mensagem. */
function textoReal(t) {
  t = String(t || '').trim();
  if (!t) return '';
  if (/^(documento|imagem|foto|arquivo|video|vídeo|audio|áudio|figurinha|pdf)\s+de\s+\S+$/i.test(t)) return '';
  if (/^[\w\-. ()]+\.(pdf|jpe?g|png|webp|heic|docx?|xlsx?|pptx?)$/i.test(t)) return '';
  return t;
}
/** Junta dois recados (mensagem + anexo que chegaram separados): um só recado e um só item na Agenda. */
function juntarRecados(destinoId, origemId, silencioso) {
  const d = D.recados.find(x => x.id === destinoId), o = D.recados.find(x => x.id === origemId);
  if (!d || !o || d === o) return;
  d.texto = [textoReal(d.texto), textoReal(o.texto)].filter(Boolean).join('\n\n');
  d.anexos = (d.anexos || []).concat(o.anexos || []);
  d.lido = d.lido && o.lido;
  if (new Date(o.recebidoEm) < new Date(d.recebidoEm)) d.recebidoEm = o.recebidoEm;
  const itD = (d.itens || []).filter(id => D.itens.some(i => i.id === id)), itO = (o.itens || []).filter(id => D.itens.some(i => i.id === id));
  if (itD.length && itO.length) D.itens = D.itens.filter(i => !itO.includes(i.id));          // fica só o item da mensagem
  else if (itO.length) { D.itens.forEach(i => { if (itO.includes(i.id)) i.recado = d.id; }); d.itens = itO; }
  const deAntes = d.de || o.de;
  if (d.texto) Object.assign(d, classificarRecado(d.texto, d.anexos), { filha: interpretar(d.texto).filha || (d.filha !== 'ambas' ? d.filha : o.filha) || 'ambas' });
  if (!d.de) d.de = deAntes;
  // o item da Agenda passa a ter o texto completo
  for (const i of D.itens) if (i.recado === d.id && d.texto && (!i.obs || !textoReal(i.obs) || i.obs.length < d.texto.length)) i.obs = d.texto;
  D.recados = D.recados.filter(x => x !== o);
  salvar();
  if (!silencioso) avisar('Mensagem e anexo juntos num recado só.');
}
/** Recado que combina com outro recebido há pouco (até 10 min): um tem só anexo, o outro só a mensagem. */
function parDoRecado(r) {
  const t0 = new Date(r.recebidoEm).getTime();
  const soAnexo = x => (x.anexos || []).length && !textoReal(x.texto), soTexto = x => textoReal(x.texto) && !(x.anexos || []).length;
  return D.recados.find(x => x !== r && !x.arquivado && Math.abs(new Date(x.recebidoEm).getTime() - t0) < 10 * 60000 &&
    ((soAnexo(r) && soTexto(x)) || (soTexto(r) && soAnexo(x))));
}
/** Conserta o que já chegou separado antes da 1.24. */
function juntarParesAntigos() {
  let n = 0;
  for (const r of D.recados.slice()) {
    if (!D.recados.includes(r)) continue;
    const par = parDoRecado(r);
    if (par) { const msg = textoReal(r.texto) ? r : par, anexo = msg === r ? par : r; juntarRecados(msg.id, anexo.id, true); n++; }
  }
  return n;
}
function receberRecado() {
  let t = '', anexos = [];
  try { t = A.textoRecebido(); } catch (e) { }
  try { anexos = JSON.parse(A.anexosRecebidos ? A.anexosRecebidos() : '[]') || []; } catch (e) { }
  try { const img = A.imagemRecebida ? A.imagemRecebida() : ''; if (img) anexos.push({ tipo: /\.pdf$/i.test(img) ? 'pdf' : 'imagem', uri: img, nome: '' }); } catch (e) { }
  t = textoReal(t);
  if (!t && !anexos.length) return;
  const r = Object.assign({ id: novoId(), texto: t, anexos, recebidoEm: new Date().toISOString(), lido: false },
    classificarRecado(t, anexos), { filha: interpretar(t).filha || 'ambas' });
  // anexo sem legenda + texto copiado há pouco (até 10 min): junta os dois
  if (!textoReal(t) && copiadoRecente && Date.now() - copiadoRecente.em < 10 * 60000 && !D.recados.some(x => x.texto === copiadoRecente.texto)) {
    r.texto = copiadoRecente.texto; Object.assign(r, classificarRecado(r.texto, anexos), { filha: interpretar(r.texto).filha || 'ambas' }); copiadoRecente = null;
  }
  D.recados.unshift(r); salvar();
  ultimoRecebido = Date.now();
  filtroRecados = 'todos';
  irPara('recados');
  // chegou o anexo depois da mensagem (ou o contrário)? vira um recado só
  const par = parDoRecado(r);
  if (par) { const msg = textoReal(r.texto) ? r : par, anexo = msg === r ? par : r; juntarRecados(msg.id, anexo.id); listarRecadosSeAberto(); classificarJanela(msg.id, true); return; }
  classificarJanela(r.id, true);
}
/** Janela para conferir/trocar a classificação (tipo, quem mandou, para qual filha) e pôr na agenda. */
function classificarJanela(id, recemChegado) {
  const r = D.recados.find(x => x.id === id); if (!r) return;
  const s = lerRecado(r);
  const chips = (lista, atual, campo) => lista.map(([v, n]) =>
    `<button type="button" class="chip ${atual === v ? 'ativo' : ''}" onclick="mudarRecado('${id}','${campo}','${v}',${recemChegado ? 'true' : 'false'})">${esc(n)}</button>`).join('');
  abrirJanela(`<h3>${recemChegado ? 'Recado guardado' : 'Classificar recado'}</h3>
    ${r.texto ? `<div class="cartao recado"><div class="texto">${esc(r.texto.length > 300 ? r.texto.slice(0, 300) + '…' : r.texto)}</div></div>` : ''}
    ${!textoReal(r.texto) ? `<div class="cartao" style="background:#FFF6D6;border-color:#F0D58A;font-size:14px">O WhatsApp mandou só o anexo, sem a mensagem.<br><b>Para juntar:</b> volte ao WhatsApp, segure a mensagem, toque em <b>Copiar</b> e abra o Estudos — o texto entra neste recado.
      <div class="botoes" style="margin-top:8px"><button class="btn claro" onclick="escreverTexto('${id}')">Escrever um resumo</button></div></div>` : ''}
    ${(r.anexos || []).length ? `<div class="pequeno" style="margin-bottom:8px">📎 ${plural(r.anexos.length, 'anexo guardado', 'anexos guardados')}: ${esc(r.anexos.map(a => a.nome || (a.tipo === 'pdf' ? 'PDF' : 'foto')).join(', '))}</div>` : ''}
    <label class="campo">Assunto<div class="escolhas">${chips(CATEGORIAS.map(c => [c[0], c[1]]), r.categoria, 'categoria')}</div></label>
    <label class="campo">Quem mandou<div class="escolhas">${chips([['', 'Não sei']].concat(ORIGENS.map(o => [o[0], o[0]])), r.de || '', 'de')}</div></label>
    <label class="campo">Para<div class="escolhas">${chips(D.filhas.map(f => [f.id, primeiroNome(f.nome)]).concat([['ambas', 'As duas']]), r.filha || 'ambas', 'filha')}</div></label>
    ${s.data || ['prova', 'tarefa', 'evento'].includes(r.categoria) ? `<div class="sugestao">${resumoSugestao(s)}</div>` : ''}
    ${(() => { const outros = D.recados.filter(x => x.id !== id && !x.arquivado && Math.abs(new Date(x.recebidoEm) - new Date(r.recebidoEm)) < 2 * 86400000).slice(0, 4);
      return outros.length ? `<label class="campo">Juntar com outro recado (mensagem e anexo que vieram separados)<div class="escolhas">${outros.map(x => { const d = new Date(x.recebidoEm);
        return `<button type="button" class="chip" onclick="juntarRecados(textoReal(D.recados.find(y=>y.id==='${id}').texto)?'${id}':'${x.id}', textoReal(D.recados.find(y=>y.id==='${id}').texto)?'${x.id}':'${id}');classificarJanela(D.recados.some(y=>y.id==='${id}')?'${id}':'${x.id}');listarRecadosSeAberto()">${(x.anexos || []).length ? '📎 ' : ''}${esc((textoReal(x.texto) || (x.anexos[0] || {}).nome || 'recado').slice(0, 28))} · ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}</button>`; }).join('')}</div></label>` : ''; })()}
    <div class="botoes" style="margin-top:12px"><button class="btn" onclick="porNaAgenda('${id}')">Pôr na agenda</button><button class="btn claro" onclick="fecharJanela();desenhar()">${recemChegado ? 'Só guardar' : 'Pronto'}</button></div>`);
}
function escreverTexto(id) {
  abrirJanela(`<h3>Texto do recado</h3>
    <label class="campo">Do que se trata<textarea id="fTextoRecado" style="min-height:120px" placeholder="Ex.: Autorização do passeio ao museu, entregar até 05/12"></textarea></label>
    <div class="botoes"><button class="btn" onclick="const t=$('#fTextoRecado').value.trim(); if(t) juntarTexto('${id}', t)">Guardar</button><button class="btn claro" onclick="classificarJanela('${id}')">Voltar</button></div>`);
  setTimeout(() => { const e = $('#fTextoRecado'); if (e) e.focus(); }, 50);
}
function mudarRecado(id, campo, valor, recem) {
  const r = D.recados.find(x => x.id === id); if (!r) return;
  r[campo] = valor; salvar(); classificarJanela(id, recem);
}
function verAnexo(id, k, pag) {
  const r = D.recados.find(x => x.id === id); const a = r && r.anexos && r.anexos[k]; if (!a) return;
  const imgs = a.tipo === 'pdf' ? (a.paginas || []) : [a.uri];
  abrirJanela(`<h3>${esc(a.nome || (a.tipo === 'pdf' ? 'PDF' : 'Foto'))}</h3>
    ${imgs.length ? imgs.map((u, i) => `${imgs.length > 1 ? `<div class="pequeno" style="margin:8px 0 4px">Página ${i + 1} de ${imgs.length}</div>` : ''}<img src="${esc(u)}" style="width:100%;border:1px solid var(--linha);border-radius:8px">`).join('')
      : '<div class="cartao vazio">Não consegui mostrar este arquivo aqui.</div>'}
    <div class="botoes" style="margin-top:10px"><button class="btn claro" onclick="fecharJanela()">Fechar</button></div>`);
}
/** Texto copiado (ex.: recado copiado no WhatsApp): oferece guardar como recado, uma vez por texto. */
let copiadoRecente = null;   // { texto, em } — para juntar a um anexo que chegue sem legenda
window.__textoCopiado = t => {
  t = String(t || '').trim();
  copiadoRecente = { texto: t, em: Date.now() };
  // se acabou de chegar um anexo sem texto, junta direto
  const semTexto = D.recados.find(r => !textoReal(r.texto) && (r.anexos || []).length && Date.now() - new Date(r.recebidoEm).getTime() < 10 * 60000);
  if (semTexto && t) { juntarTexto(semTexto.id, t); return; }
  if (Date.now() - ultimoRecebido < 5000) return;   // o compartilhamento já abriu a janela do recado
  if (!t || D.recados.some(r => r.texto === t) || !$('#janela').classList.contains('escondido')) return;
  textoCopiadoPendente = t;
  abrirJanela(`<h3>Guardar o texto copiado?</h3>
    <div class="cartao recado"><div class="texto">${esc(t.length > 400 ? t.slice(0, 400) + '…' : t)}</div></div>
    <div class="botoes"><button class="btn" onclick="guardarCopiado()">Guardar como recado</button><button class="btn claro" onclick="fecharJanela()">Agora não</button></div>
    <div class="pequeno" style="margin-top:8px">Dica: no WhatsApp, segure a mensagem da escola, toque em <b>Copiar</b> e abra o Estudos.</div>`);
};
let textoCopiadoPendente = '';
function guardarCopiado() {
  const t = textoCopiadoPendente;
  const r = Object.assign({ id: novoId(), texto: t, anexos: [], recebidoEm: new Date().toISOString(), lido: false }, classificarRecado(t), { filha: interpretar(t).filha || 'ambas' });
  D.recados.unshift(r); salvar(); fecharJanela(); irPara('recados'); classificarJanela(r.id, true);
}
window.__recadoRecebido = receberRecado;
window.__voltouAoApp = () => {
  try { iconeDoDia(); } catch (e) { }
  if (recarregarDados()) { desenhar(); }
  importarCapturas(); receberRecado();
  if ($('#janela').classList.contains('escondido') && (aba === 'inicio' || aba === 'recados')) desenhar();
  else if (!$('#janela').classList.contains('escondido') && $('#blocoEscuta')) $('#blocoEscuta').outerHTML = blocoEscuta();
};

let buscaRecados = '';
function telaRecados() {
  let h = `<div class="botoes" style="margin-bottom:10px"><button class="btn" onclick="colarRecado()">Colar recado</button></div>`;
  h += `<label class="campo" style="margin-bottom:6px"><input id="busca" placeholder="Procurar nos recados" value="${esc(buscaRecados)}" oninput="buscaRecados=this.value;listarRecados()"></label>`;
  if (!A.escutaPermitida()) h += `<div class="cartao clicavel" style="border-left:5px solid var(--laranja)" onclick="abrirAjustes();setTimeout(()=>$('#blocoEscuta')&&$('#blocoEscuta').scrollIntoView(),200)">🔔 <b>Trazer os recados do ClassApp sozinho</b><div class="pequeno">O Estudos copia as notificações do ClassApp para cá assim que elas chegam. Falta ligar uma vez ›</div></div>`;
  h += '<div id="listaRecados">' + htmlRecados() + '</div>';
  h += `<div class="pequeno" style="padding:6px 4px"><b>Do WhatsApp para cá, dois jeitos:</b><br>1. Segure a mensagem › <b>Copiar</b> › abra o Estudos: ele pergunta se quer guardar o texto copiado.<br>2. Em fotos e arquivos: <b>Compartilhar</b> › <b>Estudos</b>.</div>`;
  return h;
}
function listarRecados() { $('#listaRecados').innerHTML = htmlRecados(); }
let filtroRecados = 'todos', anoRecados = null;
function htmlRecados() {
  const b = sem(buscaRecados);
  const at = anoLetivoAtual(), velhos = [...new Set(D.recados.map(anoDoRecado).filter(a => a < at))].sort((a, b) => b - a);
  const anoTopo = velhos.length ? '<div class="filtros">' + [[null, 'Ano letivo ' + at]].concat(velhos.map(a => [a, String(a)]))
    .map(([v, n]) => `<button class="chip ${anoRecados === v ? 'ativo' : ''}" onclick="anoRecados=${v};listarRecados()">${n}</button>`).join('') + '</div>' : '';
  const base = D.recados.filter(r => (anoRecados ? anoDoRecado(r) === anoRecados : anoDoRecado(r) >= at) && (filtroRecados === 'arquivados' ? r.arquivado : !r.arquivado) && (!b || sem(r.texto + ' ' + (r.de || '') + ' ' + categoria(r.categoria)[1]).includes(b)));
  const cont = id => base.filter(r => r.categoria === id).length;
  let h = anoTopo + '<div class="filtros">' + [['todos', `Todos (${base.length})`], ['novos', `Novos (${base.filter(r => !r.lido).length})`]]
    .concat(CATEGORIAS.filter(c => cont(c[0])).map(c => [c[0], `${c[1]} (${cont(c[0])})`])).concat([['arquivados', 'Arquivados']])
    .map(([v, n]) => `<button class="chip ${filtroRecados === v ? 'ativo' : ''}" onclick="filtroRecados='${v}';listarRecados()">${esc(n)}</button>`).join('') + '</div>';
  const l = base.filter(r => filtroRecados === 'todos' || filtroRecados === 'arquivados' || (filtroRecados === 'novos' ? !r.lido : r.categoria === filtroRecados));
  if (!l.length) return h + '<div class="cartao vazio">Nenhum recado aqui.</div>';
  return h + l.map(r => {
    const cat = categoria(r.categoria);
    const anexos = (r.anexos || []).map((a, k) => a.tipo === 'imagem'
      ? `<img src="${esc(a.uri)}" onclick="verAnexo('${r.id}',${k})" style="width:100%;max-height:260px;object-fit:cover;border-radius:10px;margin:6px 0">`
      : `<div class="sugestao" onclick="verAnexo('${r.id}',${k})" style="cursor:pointer">📄 <b>${esc(a.nome || 'PDF')}</b>${a.paginas && a.paginas.length ? ' · ' + plural(a.paginas.length, 'página', 'páginas') + ' — toque para ler' : ''}</div>`).join('');
    const s = lerRecado(r);
    const feitos = (r.itens || []).length;
    const d = new Date(r.recebidoEm);
    return `<div class="cartao recado ${r.lido ? '' : 'novo'}" id="rec-${r.id}">
      <div style="margin-bottom:6px" onclick="classificarJanela('${r.id}')"><span class="etiqueta" style="--cor:${cat[2]}">${esc(cat[1])}</span>${r.de ? `<span class="tipo">${esc(r.de)}</span>` : ''}${etiquetaFilha(r.filha || 'ambas')}</div>
      <div class="quando">${r.origem ? 'Do ' + esc(r.origem) + ' · ' : ''}${r.origem ? '' : 'Guardado em '}${d.getDate()} ${MESES[d.getMonth()]}, ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}${feitos ? ' · ✓ já anotado na agenda' : ''}</div>
      ${textoReal(r.texto) ? `<div class="texto">${esc(r.texto)}</div>` : ''}
      ${anexos}
      ${textoReal(r.texto) ? `<div class="sugestao">${resumoSugestao(s)}</div>` : ''}
      <div class="botoes" style="margin-top:10px">
        <button class="btn" onclick="porNaAgenda('${r.id}')">${(r.itens || []).length ? 'Pôr de novo' : 'Pôr na agenda'}</button>
        <button class="btn claro" onclick="classificarJanela('${r.id}')">Classificar</button>
      </div>
      <div class="botoes" style="margin-top:8px">
        ${r.texto ? `<button class="btn claro" onclick="mandarNoGrupo(mensagemRecado('${r.id}'))">📤 Mandar no grupo</button>` : ''}
        <button class="btn claro" onclick="arquivarRecado('${r.id}')">${r.arquivado ? 'Desarquivar' : r.lido ? 'Arquivar' : 'Já vi'}</button>
      </div></div>`;
  }).join('');
}
/** Matérias de um item: as várias da avaliação (COC) ou a única. */
function materiasDoItem(i) {
  if (i.disciplinas && i.disciplinas.length) return [...new Set(i.disciplinas.map(d => (materiaDoBoletim(d) || {}).nome || d))];
  return i.materia ? [i.materia] : [];
}
function tipoDoAssunto(a) {
  return { prova: 'prova', tarefa: 'tarefa', autorizacao: 'tarefa', financeiro: 'tarefa', material: 'tarefa', evento: 'evento', calendario: 'evento' }[a] || 'aviso';
}
/** Título curto do comunicado: pula saudação e frases de abertura ("Queridas famílias", "Conforme informado…", "Encaminhamos o…"). */
function tituloDoRecado(texto) {
  const SAUDACAO = /^(queridas?|prezad[oa]s?|caros?|caras?|senhores?|senhoras?|srs?\.?|ola|oi|bom dia|boa tarde|boa noite|atencao|aviso|comunicado|informe|importante|familias?|pais e responsaveis|pais|responsaveis)\b[^.!?\n]{0,40}[,!:.]?$/;
  const frases = String(textoReal(texto) || '').split(/\n+/).map(x => x.trim()).filter(Boolean)
    .filter(x => !SAUDACAO.test(sem(x).replace(/[^a-z ,!:.]/g, '').trim()));
  let t = frases[0] || '';
  // tira aberturas e fica com a primeira ideia
  for (let k = 0; k < 3; k++) t = t.replace(/^(conforme (informado|combinado|comunicado)( anteriormente)?|como (ja )?(informado|combinado)( anteriormente)?|lembramos que|lembrando que|informamos que|comunicamos que|gostariamos de (informar|lembrar|comunicar) que|vimos por meio desta (informar que)?|por meio desta,?)\s*,?\s*/i, '')
    .replace(/^(conforme informado anteriormente|como informado anteriormente),?\s*/i, '');
  t = t.replace(/^(encaminhamos|enviamos|seguem?|compartilhamos|divulgamos|disponibilizamos|apresentamos)\s+(em anexo\s+)?(o|a|os|as)?\s*/i, '');
  t = t.split(/(?<=[a-zà-ú)])[,.;!?](\s|$)/i)[0].trim();
  t = t.replace(/[.;,!]+$/, '');
  if (t.length > 70) t = t.slice(0, 70).replace(/\s+\S*$/, '') + '…';
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
/** O que o app entende do recado, respeitando a classificação escolhida. */
function lerRecado(r) {
  const s = interpretar(textoReal(r.texto) || '');
  const m = sem(r.texto || '').match(/\b(\d{1,2}\/\d{1,2})\s*(a|ate|-)\s*(\d{1,2}\/\d{1,2})\b/);
  if (m) { const d1 = interpretar(m[1]).data, d2 = interpretar(m[3]).data; if (d1 && d2) s.data = diasAte(d1) >= 0 ? d1 : diasAte(d2) >= 0 ? d2 : d1; }
  s.tipo = r.categoria === 'prova' ? 'prova' : r.categoria === 'tarefa' ? (s.tipo === 'trabalho' ? 'trabalho' : 'tarefa')
    : ['autorizacao', 'financeiro', 'material'].includes(r.categoria) ? 'tarefa' : ['evento', 'calendario'].includes(r.categoria) ? 'evento' : (s.tipo === 'prova' ? 'aviso' : s.tipo);
  if (r.filha && r.filha !== 'ambas') s.filha = r.filha;
  return s;
}
function resumoSugestao(s) {
  const partes = ['<b>' + TIPOS[s.tipo].nome + '</b>'];
  if (s.materia) partes.push(esc(s.materia));
  partes.push(s.data ? esc(quando(s.data)) : 'sem data encontrada');
  if (s.filha) partes.push(esc(filha(s.filha).nome));
  return 'Entendi: ' + partes.join(' · ');
}
function colarRecado() {
  abrirJanela(`<h3>Colar recado</h3>
    <label class="campo">Mensagem da escola<textarea id="fRecado" style="min-height:160px" placeholder="Cole aqui o recado copiado do WhatsApp"></textarea></label>
    <div class="botoes"><button class="btn" onclick="guardarColado()">Guardar</button><button class="btn claro" onclick="fecharJanela()">Cancelar</button></div>`);
  setTimeout(() => { const e = $('#fRecado'); if (e) e.focus(); }, 50);
}
function guardarColado() {
  const t = $('#fRecado').value.trim();
  if (!t) { avisar('Cole o texto do recado.'); return; }
  const r = Object.assign({ id: novoId(), texto: t, anexos: [], recebidoEm: new Date().toISOString(), lido: false }, classificarRecado(t), { filha: interpretar(t).filha || 'ambas' });
  D.recados.unshift(r); salvar(); fecharJanela(); desenhar();
  classificarJanela(r.id, true);
}
/** Usa a classificação do recado (assunto, filha) e a data encontrada; só pergunta a data se não houver. */
function porNaAgenda(id, dataEscolhida) {
  const r = D.recados.find(x => x.id === id); if (!r) return;
  const s = lerRecado(r);
  const data = dataEscolhida !== undefined ? dataEscolhida : s.data;
  if (data === '' && dataEscolhida === undefined) {
    abrirJanela(`<h3>Qual é a data?</h3>
      <div class="pequeno" style="margin-bottom:10px">Não achei a data no recado. É o dia da prova, do evento ou o prazo de entrega.</div>
      <label class="campo">Data<input type="date" id="fDataRecado" value="${hojeISO(1)}"></label>
      <div class="botoes"><button class="btn" onclick="porNaAgenda('${id}', $('#fDataRecado').value)">Anotar</button><button class="btn claro" onclick="porNaAgenda('${id}', '')">Sem data</button></div>`);
    return;
  }
  const tipo = s.tipo;
  const daMateria = ['prova', 'tarefa'].includes(r.categoria);          // só prova e tarefa costumam ser de uma matéria
  const primeira = tituloDoRecado(r.texto) || categoria(r.categoria)[1];
  const titulo = daMateria && s.materia ? '' : primeira;
  const item = { id: novoId(), feito: false, criadoEm: new Date().toISOString(), tipo, filha: r.filha || s.filha || 'ambas', materia: daMateria ? s.materia : '',
    data: data || '', titulo, recado: r.id, assunto: r.categoria, origem: 'recado',
    // sem repetir no detalhe o que já está no título
    obs: textoReal(r.texto) || '' };
  D.itens.push(item);
  r.lido = true; (r.itens = r.itens || []).push(item.id);
  salvar(); fecharJanela(); desenhar();
  avisar(`Na Agenda: ${TIPOS[tipo].nome}${s.materia ? ' de ' + s.materia : ''} · ${quando(item.data)}.`, () => {
    D.itens = D.itens.filter(i => i.id !== item.id); r.itens = (r.itens || []).filter(x => x !== item.id); salvar(); desenhar();
  });
}
function transformar(id) {
  const r = D.recados.find(x => x.id === id); if (!r) return;
  const s = interpretar(r.texto);
  // Com a matéria encontrada, o título fica livre (o recado inteiro vai nos detalhes).
  const primeiraLinha = r.texto.split('\n').map(x => x.trim()).find(x => x.length > 3) || '';
  editarItem(null, {
    tipo: r.categoria === 'prova' ? 'prova' : r.categoria === 'tarefa' ? (s.tipo === 'trabalho' ? 'trabalho' : 'tarefa')
      : ['autorizacao', 'financeiro', 'material'].includes(r.categoria) ? 'tarefa' : r.categoria === 'evento' ? 'evento' : s.tipo,
    data: s.data, materia: s.materia, filha: (r.filha && r.filha !== 'ambas' ? r.filha : s.filha) || 'ambas',
    titulo: s.materia ? '' : (primeiraLinha.length > 60 ? primeiraLinha.slice(0, 60) + '…' : primeiraLinha), obs: r.texto, recado: r.id,
  });
  $('#janela h3').textContent = 'Pôr na agenda';
}
function arquivarRecado(id) {
  const r = D.recados.find(x => x.id === id); if (!r) return;
  if (!r.lido) { r.lido = true; salvar(); listarRecados(); return; }
  if (r.arquivado) { r.arquivado = false; salvar(); listarRecados(); return; }
  r.arquivado = true; salvar(); listarRecados();
  avisar('Recado arquivado.', () => { r.arquivado = false; salvar(); listarRecados(); });
}


// ------------------------------------------------------------ Portal de avaliações (Jornada COC) dentro do app
let portalAberto = 'coc';
function abrirPortal() { portalAberto = 'coc'; A.abrirPortal(D.ajustes.portal || 'https://jornada.coc.com.br'); }
function abrirEduxe() { portalAberto = 'eduxe'; A.abrirPortal(D.ajustes.portalNotas || 'https://svpaulo.eduxego.com.br/Pivot'); }
function blocoEduxe() {
  const u = D.ultimasNotas;
  return `<div class="cartao">
    <div class="principal" style="font-weight:700">📊 Notas — Eduxe Go</div>
    <div class="pequeno" style="margin:4px 0 10px">Entre com o login do Eduxe Go aqui dentro, abra o <b>boletim</b> de uma das meninas e toque em <b>Trazer para o Estudos</b>, no alto.</div>
    <button class="btn largo" onclick="abrirEduxe()">Trazer notas do Eduxe Go</button>
    ${u ? `<div class="pequeno" style="margin-top:8px">Última vez: ${new Date(u.em).getDate()} ${MESES[new Date(u.em).getMonth()]} · ${esc(u.filha)} · ${plural(u.qtd, 'nota', 'notas')}</div>` : ''}
  </div>`;
}
function blocoPortal() {
  const u = D.ultimoPortal;
  return `<div class="cartao">
    <div class="principal" style="font-weight:700">📝 Portal de avaliações</div>
    <div class="pequeno" style="margin:4px 0 10px">${esc((D.ajustes.portal || '').replace(/^https?:\/\//, ''))}. Entre com o login da escola aqui dentro, abra a página com as avaliações e toque em <b>Trazer para o Estudos</b>, no alto.</div>
    <div class="botoes"><button class="btn" onclick="verificarAvaliacoesCoc()">Verificar avaliações</button><button class="btn claro" onclick="trazerTudoCoc()">Trazer tudo</button></div>
    <div class="botoes" style="margin-top:8px"><button class="btn claro" onclick="abrirPortal()">Só abrir o portal</button></div>
    ${u ? `<div class="pequeno" style="margin-top:8px">Última vez: ${new Date(u.em).getDate()} ${MESES[new Date(u.em).getMonth()]} · ${plural(u.novas, 'avaliação anotada', 'avaliações anotadas')}</div>` : ''}
  </div>`;
}

const RE_DATA = new RegExp('\\b\\d{1,2}\\s*/\\s*\\d{1,2}(\\s*/\\s*\\d{2,4})?\\b|\\b\\d{1,2}\\s+de\\s+(janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)', 'i');
let achadosPortal = [], textoPortal = '';

/** Lê o texto da página do portal e encontra avaliações (linha com data + matéria por perto). */
function lerPortal(texto) {
  const linhas = texto.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const vistos = new Set(), achados = []; let passadas = 0;
  for (let k = 2; k < linhas.length; k++) {      // as 2 primeiras linhas são o título e o endereço da página
    const l = linhas[k];
    if (!RE_DATA.test(l) || l.length > 220) continue;
    const s = interpretar(l, true);
    if (!s.data) continue;
    const perto = linhas.slice(Math.max(2, k - 3), k);
    let materia = s.materia;
    for (let j = perto.length - 1; !materia && j >= 0; j--) materia = interpretar(perto[j]).materia;
    if (!materia && k + 1 < linhas.length && !RE_DATA.test(linhas[k + 1])) materia = interpretar(linhas[k + 1]).materia;
    if (diasAte(s.data) < 0) { passadas++; continue; }
    let titulo = l.replace(new RegExp(RE_DATA.source, 'gi'), '').replace(/\b(dispon[ií]vel\s+)?de\s+a\b/gi, '').replace(/\s{2,}/g, ' ').replace(/\b\d{1,2}:\d{2}\b/g, '').replace(/^[\s\-–:|•,]+|[\s\-–:|•,]+$/g, '');
    if (titulo.length < 4 && perto.length) titulo = perto[perto.length - 1];
    if (titulo.length > 90) titulo = titulo.slice(0, 90) + '…';
    const chave = s.data + '|' + materia + '|' + sem(titulo);
    if (vistos.has(chave)) continue; vistos.add(chave);
    achados.push({ data: s.data, materia, titulo, tipo: s.tipo === 'aviso' || s.tipo === 'evento' ? 'prova' : s.tipo, origem: l });
  }
  achados.sort(porData);
  return { achados, passadas };
}

// ------------------------------------------------------------ COC: "Trazer tudo" (relatórios, avaliações, início)
const COC = 'https://jornada.coc.com.br';
function trazerTudoCoc() {
  portalAberto = 'cocTudo';
  const ano = new Date().getFullYear();
  const roteiro = [
    { nome: 'inicio', titulo: 'o início', url: COC + '/painel/' },
    { nome: 'relatorios', titulo: 'o desempenho', url: `${COC}/relatorios-globais/estudante/?startDate=01-01-${ano}&endDate=31-12-${ano}&originType=BU&irt=false`, clicar: 'Avaliações Escolares' },
    { nome: 'disponiveis', titulo: 'as avaliações disponíveis', url: COC + '/atividades/avaliacoes/?aba=disponiveis', detalhes: 'futuras' },
    { nome: 'programadas', titulo: 'as avaliações programadas', url: COC + '/atividades/avaliacoes/?aba=programadas', detalhes: 'futuras' },
    { nome: 'finalizadas', titulo: 'as avaliações finalizadas', url: COC + '/atividades/avaliacoes/?aba=finalizadas', detalhes: true },
  ];
  A.abrirPortalCompleto(COC + '/painel/', JSON.stringify(roteiro));
}
const linhasDe = t => String(t || '').split('\n').map(x => x.replace(/[ \u00a0]+/g, ' ').trim()).filter(Boolean);
const STATUS_COC = /^(finalizad[oa]|sem respostas?|em andamento|nao iniciad[oa]|pendente|em correcao|aberta?|agendad[oa]|corrigid[oa]|nao realizad[oa])$/;
function pctDe(x) { const m = String(x || '').match(/^(\d{1,3})\s*%$/); return m ? Number(m[1]) : null; }

/** Relatórios › Meu desempenho: recomendações, hábitos, participação e desempenho por avaliação. */
function lerRelatorioCoc(texto) {
  const L = linhasDe(texto), t = sem(texto);
  const r = { recomendacoes: { estudar: [], quase: [], bem: [] }, habitos: {}, avaliacoes: [] };
  const ini = L.findIndex(x => sem(x) === 'recomendacoes');
  if (ini >= 0) {
    let fim = L.findIndex((x, i) => i > ini && /^habitos de estudo|^avaliacoes coc/.test(sem(x)));
    if (fim < 0) fim = L.length;
    let grupo = null;
    for (let i = ini + 1; i < fim; i++) {
      const x = sem(L[i]);
      if (x === 'precisa estudar mais') { grupo = 'estudar'; continue; }
      if (x === 'quase la') { grupo = 'quase'; continue; }
      if (x === 'mandou bem') { grupo = 'bem'; continue; }
      const m = L[i].match(/^(\d+)\s*[º°o]\s+(.+)$/);
      if (grupo && m) {
        const prox = L[i + 1] || '';
        const ehTema = prox && !/^(\d+)\s*[º°o]\s+/.test(prox) && !/^(precisa estudar mais|quase la|mandou bem|mostrar (mais|menos)|saiba mais)$/.test(sem(prox));
        r.recomendacoes[grupo].push({ pos: Number(m[1]), materia: m[2].trim(), temas: ehTema ? prox : '' });
        if (ehTema) i++;
      }
    }
  }
  const num = (re) => { const m = t.match(re); return m ? (/^nenhum/.test(m[1]) ? 0 : Number(m[1])) : null; };
  const turma = (re) => { const m = t.match(re); return m ? Number(m[1]) : null; };
  r.habitos = {
    conteudos: num(/(\d+|nenhum)\s+conteudos?\s+acessados?/), conteudosTurma: turma(/(?:\d+|nenhum)\s+conteudos?\s+acessados?[\s\S]{0,60}?media turma:\s*(\d+)/),
    minutos: num(/(\d+|nenhum)\s+minutos?\s+consumidos?/), minutosTurma: turma(/(?:\d+|nenhum)\s+minutos?\s+consumidos?[\s\S]{0,60}?media turma:\s*(\d+)/),
    listas: num(/(\d+|nenhuma)\s+listas?\s+respondidas?/), listasTurma: turma(/(?:\d+|nenhuma)\s+listas?\s+respondidas?[\s\S]{0,60}?media turma:\s*(\d+)/),
  };
  let m = t.match(/participacao[\s\S]{0,120}?(\d{1,3})\s*%/); r.participacao = m ? Number(m[1]) : null;
  m = t.match(/desempenho medio[\s\S]{0,120}?(\d{1,3})\s*%/); r.desempenho = m ? Number(m[1]) : null;
  m = texto.match(/Desempenho de ([A-ZÀ-Ú][A-ZÀ-Ú ]{3,60})/); r.nome = m ? m[1].trim() : '';
  // tabela: Nome | Status | Tipo de aplicação | Desempenho
  const vistos = new Set();
  for (let i = 0; i < L.length; i++) {
    let item = null;
    const cel = L[i].split('\t').map(x => x.trim()).filter(Boolean);
    if (cel.length >= 3 && pctDe(cel[cel.length - 1]) !== null && STATUS_COC.test(sem(cel[1]))) {
      item = { nome: cel[0], status: cel[1], tipo: cel.length > 3 ? cel[2] : '', pct: pctDe(cel[cel.length - 1]) };
    } else if (STATUS_COC.test(sem(L[i])) && i > 0) {
      let pct = null, tipo = '';
      for (let j = i + 1; j <= i + 4 && j < L.length; j++) { const v = pctDe(L[j]); if (v !== null) { pct = v; break; } if (!tipo) tipo = L[j]; }
      if (pct !== null) item = { nome: L[i - 1], status: L[i], tipo, pct };
    }
    if (item && !vistos.has(item.nome) && !/^status$|^nome$/i.test(item.nome)) { vistos.add(item.nome); r.avaliacoes.push(item); }
  }
  return r;
}
/** Atividades › Avaliações › Finalizadas: "Você entregou em 17/11" ou "Você não entregou". */
function lerFinalizadasCoc(texto) {
  const L = linhasDe(texto), saida = [];
  const ehStatus = x => /^voce (entregou em|nao entregou)/.test(sem(x));
  for (let i = 0; i < L.length; i++) {
    const x = sem(L[i]);
    if (!ehStatus(L[i])) continue;
    let nome = L[i - 2] || '', sub = L[i - 1] || '';
    if (!nome || ehStatus(nome) || /^(disponiveis|programadas|finalizadas)$/.test(sem(nome))) { nome = sub; sub = ''; }
    const d = L[i].match(/(\d{1,2}\/\d{1,2})/);
    saida.push({ nome, sub, entregue: !/nao entregou/.test(x), data: d ? d[1] : '' });
  }
  return saida;
}
function lerInicioCoc(texto) {
  const L = linhasDe(texto);
  const k = L.findIndex(x => sem(x) === 'estudante');
  const r = { nome: k > 0 ? L[k - 1].replace(/(\.\.\.|…)$/, '') : '', turma: k >= 0 ? (L[k + 1] || '') : '', agenda: [] };
  const a = L.findIndex(x => sem(x) === 'agenda'), b = L.findIndex((x, i) => i > a && /^criar lembrete/.test(sem(x)));
  if (a >= 0) for (const x of L.slice(a + 1, b > a ? b : a + 60)) {
    const y = sem(x);
    if (/^(dom|seg|ter|qua|qui|sex|sab|hoje|\d{1,2})$/.test(y) || /nenhum evento/.test(y) || /^\d{1,2} \w{3}\.? - \d{1,2}/.test(y)) continue;
    r.agenda.push(x);
  }
  return r;
}

/** Avaliações disponíveis/programadas: o nome fica acima da linha com a data ("Começa em 15/12 às 08:00"). */
/** Avaliações Disponíveis (abertas, fazer até…) e Programadas (abrem em…). O nome fica acima de "N disciplinas"/matéria/data. */
function lerFuturasCoc(texto, aba) {
  const L = linhasDe(texto), saida = [], vistos = new Set();
  const ehCabecalho = x => /^(avaliacoes|disponiveis|programadas|finalizadas|faca as provas.*|confira as proximas.*|acesse seus resultados.*|inicio|sala de aula|atividades|relatorios|termina (hoje|amanha|depois)|comeca (hoje|amanha|depois)|nenhuma atividade.*|\d+)$/.test(sem(x));
  const add = (nome, sub, data, origem, hora) => {
    if (!nome || ehCabecalho(nome)) return;
    const chave = sem(nome); if (vistos.has(chave)) return; vistos.add(chave);
    const s1 = interpretar(nome + ' ' + sub);
    saida.push({ aba, data, hora: hora || '', materia: s1.materia || (materiaDoBoletim(sub) || {}).nome || '', titulo: nome.length > 90 ? nome.slice(0, 90) + '…' : nome,
      sub, tipo: 'prova', origem: origem || nome });
  };
  for (let i = 0; i < L.length; i++) {
    if (!RE_DATA.test(L[i])) continue;
    const s0 = interpretar(L[i], true); if (!s0.data || diasAte(s0.data) < 0) continue;
    let nome = L[i - 1] || '', sub = '';
    if (/disciplinas?$/i.test(nome) || (materiaDoBoletim(nome) && L[i - 2])) { sub = nome; nome = L[i - 2] || sub; }
    // título com a data dentro ("VERIFICAÇÃO … - 16/11"): o próprio título
    const ehPrazo = x => /^(comec|inici|abre|abert|disponiv|termin|encerr|ate\b|prazo|entreg|voce|faca|responda|realize|de \d|das? \d)/.test(sem(x));
    while (ehPrazo(nome) && i - 1 >= 0) { const k = L.indexOf(nome); if (k <= 0) break; nome = L[k - 1]; }   // sobe até o nome
    if (/disciplinas?$/i.test(nome) || (materiaDoBoletim(nome) && L[L.indexOf(nome) - 1])) { sub = nome; nome = L[L.indexOf(nome) - 1] || sub; }
    if (L[i].length > 25 && !ehPrazo(L[i])) { nome = L[i]; sub = /disciplinas?$/i.test(L[i + 1] || '') || materiaDoBoletim(L[i + 1] || '') ? L[i + 1] : ''; }
    const hora = (L[i].match(/\b(\d{1,2})[:h](\d{2})\b/) || []).slice(1).join(':');
    const ja = saida.find(x => sem(x.titulo) === sem(nome));
    if (ja) { if (/^termin|^encerr|^prazo|^ate\b/.test(sem(L[i]))) { ja.prazo = s0.data; ja.horaPrazo = hora; if (aba === 'aberta') { ja.data = s0.data; ja.hora = hora; } } continue; }
    add(nome, sub, s0.data, L[i], hora);
    if (aba === 'programada' && /^termin|^encerr|^prazo|^ate\b/.test(sem(L[i]))) { const x = saida[saida.length - 1]; x.prazo = s0.data; x.horaPrazo = hora; x.data = ''; x.hora = ''; }
  }
  // avaliações sem data (ex.: aberta agora): nome logo acima de "N disciplinas" ou do nome da matéria
  for (let i = 1; i < L.length; i++) {
    if (!/^\d+ disciplinas?$/i.test(L[i]) && !(materiaDoBoletim(L[i]) && L[i - 1].length > 12)) continue;
    add(L[i - 1], L[i], '', L[i - 1]);
  }
  return saida;
}
/** Quadro "Desempenho" de cada avaliação: Nota Total 35/80, Acertos 22/50, 44%, 50 questões, agendado por, disciplinas. */
function lerQuadroCoc(texto) {
  const t = String(texto || ''), num = x => Number(String(x).replace(',', '.'));
  const d = {};
  let m = t.match(/Nota Total\s*([\d.,]+)\s*\/\s*([\d.,]+)/i); if (m) { d.nota = num(m[1]); d.notaMax = num(m[2]); }
  m = t.match(/Acertos\s*(\d+)\s*\/\s*(\d+)/i); if (m) { d.acertos = num(m[1]); d.questoes = num(m[2]); }
  m = t.match(/(\d{1,3})\s*%/); if (m) d.pct = num(m[1]);
  m = t.match(/(\d+)\s+quest[oõ]es/i); if (m && !d.questoes) d.questoes = num(m[1]);
  m = t.match(/Agendado por\s*\n?\s*([^\n]+)/i); if (m) d.agendadoPor = m[1].trim();
  m = t.match(/Disciplinas\s*\n?\s*([^\n]+)/i); if (m) d.disciplinas = m[1].trim().replace(/\.$/, '');
  // o portal às vezes põe o valor ACIMA do rótulo: usa a mesma leitura das avaliações abertas
  const f = lerQuadroFutura(t);
  if (f.disciplinas.length) d.disciplinas = f.disciplinas.join(', ');
  if (f.agendadoPor) d.agendadoPor = f.agendadoPor;
  return d;
}
/** Quadro de uma avaliação aberta/programada: prazo, questões, quem agendou, liberação de resultados e DISCIPLINAS.
    No portal, o valor vem acima do rótulo ("Língua Portuguesa, Sociologia" / "Disciplinas"). */
function lerQuadroFutura(texto) {
  const L = linhasDe(texto), d = {};
  const ROTULOS = /^(disciplinas|conteudo|agendado por|liberacao de resultados|voltar|iniciar prova|termina em.*|comeca em.*|depois do prazo.*)$/;
  const valorAcima = L.findIndex(x => sem(x) === 'conteudo') > 0 && /quest/.test(sem(L[L.findIndex(x => sem(x) === 'conteudo') - 1]));
  const valor = rot => {
    const k = L.findIndex(x => sem(x) === rot); if (k < 0) return '';
    const cands = valorAcima ? [L[k - 1], L[k + 1]] : [L[k + 1], L[k - 1]];
    return (cands.find(x => x && !ROTULOS.test(sem(x))) || '').trim();
  };
  let m = texto.match(/Termina em\s*(\d{1,2}\/\d{1,2})(?:,?\s*(?:às\s*)?(\d{1,2}:\d{2}))?/i);
  if (m) { d.prazo = interpretar(m[1], true).data; d.hora = m[2] || ''; }
  m = texto.match(/(?:Come[cç]a|Inicia|Abre) em\s*(\d{1,2}\/\d{1,2})(?:,?\s*(?:às\s*)?(\d{1,2}:\d{2}))?/i);
  if (m) { d.inicio = interpretar(m[1], true).data; d.horaInicio = m[2] || ''; }
  m = texto.match(/(\d+)\s+quest[oõ]es/i); if (m) d.questoes = Number(m[1]);
  d.agendadoPor = valor('agendado por');
  d.liberacao = valor('liberacao de resultados');
  const disc = valor('disciplinas');
  d.disciplinas = disc ? disc.replace(/\.$/, '').split(/\s*,\s*|\s+e\s+/).map(x => x.trim()).filter(Boolean) : [];
  return d;
}
function juntarDetalhesFuturas(futuras, json) {
  let det = [];
  try { det = JSON.parse(json || '[]'); } catch (e) { }
  for (const f of futuras) {
    const q = det.find(x => sem(x.titulo) === sem(f.titulo)) || det.find(x => sem(x.titulo).startsWith(sem(f.titulo).slice(0, 20)));
    if (!q || !q.texto) continue;
    const d = lerQuadroFutura(q.texto);
    Object.assign(f, { disciplinas: d.disciplinas, questoes: d.questoes, agendadoPor: d.agendadoPor, liberacao: d.liberacao });
    if (f.aba === 'aberta' && d.prazo) { f.data = d.prazo; f.hora = d.hora || f.hora; }
    if (f.aba === 'programada' && d.inicio) { f.data = d.inicio; f.hora = d.horaInicio || f.hora; }
    if (d.prazo && f.aba === 'programada') f.prazo = d.prazo;
    // uma disciplina só: vira a matéria do item
    if (d.disciplinas.length === 1) f.materia = (materiaDoBoletim(d.disciplinas[0]) || {}).nome || f.materia;
    else if (d.disciplinas.length > 1) f.materia = '';
  }
  return futuras;
}
const discTexto = l => !l || !l.length ? '' : l.length === 1 ? l[0] : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1];
function detalheFutura(a) {
  return [a.disciplinas && a.disciplinas.length ? discTexto(a.disciplinas) : '', a.questoes ? plural(a.questoes, 'questão', 'questões') : '',
    a.aba === 'programada' && a.prazo ? 'fazer até ' + dataCurta(a.prazo) + (a.horaPrazo ? ', ' + a.horaPrazo : '') : ''].filter(Boolean).join(' · ');
}
function juntarDetalhesCoc(finalizadas, json) {
  let det = [];
  try { det = JSON.parse(json || '[]'); } catch (e) { }
  for (const f of finalizadas) {
    const q = det.find(x => sem(x.titulo) === sem(f.nome)) || det.find(x => sem(x.titulo).startsWith(sem(f.nome).slice(0, 25)));
    if (q && q.texto) Object.assign(f, lerQuadroCoc(q.texto));
  }
  return finalizadas;
}
function verEntregaCoc(fid, k) {
  const f = D.coc[fid].finalizadas[k]; if (!f) return;
  const linha = (n, v) => v === undefined || v === '' ? '' : `<tr><td>${n}</td><td class="n tem">${esc(String(v))}</td></tr>`;
  const de10 = f.notaMax ? Math.round(f.nota / f.notaMax * 100) / 10 : null;
  abrirJanela(`<h3>${esc(f.nome)}</h3>
    <div class="pequeno" style="margin-bottom:10px">${f.entregue ? 'Entregue em ' + esc(f.data) : '<b style="color:var(--vermelho)">Não entregou</b>'}</div>
    ${f.nota !== undefined ? `<div class="cartao"><table class="notas">
      ${linha('Nota total', String(f.nota).replace('.', ',') + ' de ' + f.notaMax)}
      ${de10 !== null ? linha('Equivale a', fmt(de10) + ' de 10') : ''}
      ${linha('Acertos', f.acertos !== undefined ? f.acertos + ' de ' + f.questoes : undefined)}
      ${linha('Percentual', f.pct !== undefined ? f.pct + '%' : undefined)}
      ${linha('Agendado por', f.agendadoPor)}</table>
      ${f.disciplinas ? `<div class="pequeno" style="margin-top:8px"><b>Disciplinas:</b> ${esc(f.disciplinas)}</div>` : ''}</div>`
      : '<div class="cartao vazio">O portal não mostrou a nota desta avaliação.</div>'}
    <div class="pequeno" style="margin:4px 2px 10px">Para ver cada questão (<b>Conferir prova</b>) e o desempenho por disciplina (<b>Abrir relatório</b>), abra a avaliação no portal.</div>
    <div class="botoes"><button class="btn" onclick="fecharJanela();portalAberto='coc';A.abrirPortal('${COC}/atividades/avaliacoes/?aba=finalizadas')">Abrir no portal</button><button class="btn claro" onclick="fecharJanela()">Fechar</button></div>`);
}
let cocLido = null;
function lerCocTudo(passos, fidEsperado, silencioso) {
  const txt = n => (passos.find(p => p.nome === n) || {}).texto || '';
  const ini = lerInicioCoc(txt('inicio'));
  const rel = lerRelatorioCoc(txt('relatorios'));
  const rel2 = txt('relatorios_2') ? lerRelatorioCoc(txt('relatorios_2')) : { avaliacoes: [] };
  const nomesCoc = new Set(rel.avaliacoes.map(a => a.nome));
  const escolares = rel2.avaliacoes.filter(a => !nomesCoc.has(a.nome));
  const futuras = ['disponiveis', 'programadas'].flatMap(n => /sem avaliacoes (abertas|programadas)/.test(sem(txt(n))) ? []
    : juntarDetalhesFuturas(lerFuturasCoc(txt(n), n === 'disponiveis' ? 'aberta' : 'programada'), txt(n + '_detalhes')));
  const parcial = !passos.some(p => p.nome === 'relatorios');
  const nomeAluna = ini.nome || rel.nome;
  const fid = (D.filhas.find(f => { const n = sem(primeiroNome(f.nome)); return n.length > 2 && sem(nomeAluna).split(' ')[0] === n; }) || {}).id || '';
  cocLido = {
    em: new Date().toISOString(), nome: nomeAluna, turma: ini.turma, agenda: ini.agenda,
    recomendacoes: rel.recomendacoes, habitos: rel.habitos, participacao: rel.participacao, desempenho: rel.desempenho,
    avalCoc: rel.avaliacoes, avalEscolares: escolares, finalizadas: juntarDetalhesCoc(lerFinalizadasCoc(txt('finalizadas')), txt('finalizadas_detalhes')), futuras,
    textos: passos.map(p => ({ nome: p.nome, url: p.url, texto: String(p.texto || '').slice(0, 20000) })),
  };
  cocLido.filha = fid || fidEsperado || '';
  cocLido.parcial = parcial;
  if (silencioso) { if (!cocLido.filha) return null; return salvarCoc(true); }
  // verificar à mão: se já sei de quem é o login, vai direto para a Agenda (sem confirmar)
  if (parcial && cocLido.filha) { salvarCoc(); return; }
  if (parcial) { desenharResumoAvaliacoes(); return; }
  desenharResumoCoc();
}
function desenharResumoCoc() {
  const c = cocLido; if (!c) return;
  if (!c.filha || !filha(c.filha)) c.filha = D.filhas[0].id;
  const rec = c.recomendacoes, nao = c.finalizadas.filter(f => !f.entregue).length;
  const partes = [
    c.desempenho !== null ? `desempenho médio <b>${c.desempenho}%</b>` + (c.participacao !== null ? ` · participação <b>${c.participacao}%</b>` : '') : '',
    plural(c.avalCoc.length + c.avalEscolares.length, 'avaliação com resultado', 'avaliações com resultado'),
    plural(c.finalizadas.length, 'avaliação finalizada', 'avaliações finalizadas') + (nao ? ` (<b style="color:var(--vermelho)">${nao} não ${nao === 1 ? 'entregue' : 'entregues'}</b>)` : ''),
    `recomendações: ${rec.estudar.length} para estudar mais, ${rec.quase.length} quase lá, ${rec.bem.length} mandou bem`,
    c.futuras.length ? plural(c.futuras.length, 'avaliação futura vai para a Agenda', 'avaliações futuras vão para a Agenda') : 'nenhuma avaliação futura no momento',
  ].filter(Boolean);
  const vazio = !c.avalCoc.length && !c.finalizadas.length && !(rec.estudar.length + rec.quase.length + rec.bem.length) && c.desempenho === null;
  abrirJanela(`<h3>Trazido do COC</h3>
    ${c.nome ? `<div class="pequeno" style="margin-bottom:8px">${esc(c.nome)}${c.turma ? ' · ' + esc(c.turma) : ''}</div>` : ''}
    <label class="campo">Este login é de<div class="escolhas">${D.filhas.map(f =>
      `<button type="button" class="chip ${c.filha === f.id ? 'ativo' : ''}" onclick="cocLido.filha='${f.id}';desenharResumoCoc()">${esc(f.nome)}</button>`).join('')}</div></label>
    ${vazio ? `<div class="cartao vazio" style="text-align:left">Não consegui ler as páginas do COC. Toque em <b>Compartilhar o que foi lido</b> e me mande no Claude, que eu ajusto.</div>`
      : `<div class="cartao" style="line-height:1.7">${partes.map(x => '• ' + x).join('<br>')}</div>`}
    <div class="botoes"><button class="btn" onclick="salvarCoc()" ${vazio ? 'disabled' : ''}>Salvar</button><button class="btn claro" onclick="fecharJanela()">Cancelar</button></div>
    <div class="botoes" style="margin-top:8px"><button class="btn claro" onclick="compartilharLidoCoc()">Compartilhar o que foi lido</button></div>`);
}
function compartilharLidoCoc(fid) {
  const c = fid ? D.coc && D.coc[fid] : cocLido;
  if (!c || !c.textos) return;
  A.compartilhar(c.textos.map(p => `===== ${p.nome} (${p.url})\n${p.texto}`).join('\n\n'));
}
function salvarCoc(silencioso) {
  const c = cocLido, fid = c.filha;
  D.coc = D.coc || {};
  const antes = D.coc[fid] ? JSON.parse(JSON.stringify(D.coc[fid])) : null;
  const base = antes || { recomendacoes: { estudar: [], quase: [], bem: [] }, habitos: {}, avalCoc: [], avalEscolares: [], finalizadas: [], agenda: [], participacao: null, desempenho: null };
  const novo = c.parcial
    ? Object.assign({}, base, { futuras: c.futuras, nome: c.nome || base.nome, turma: c.turma || base.turma, em: base.em || c.em })
    : Object.assign({}, c);
  delete novo.filha; delete novo.parcial;
  novo.verificadoEm = new Date().toISOString();
  D.coc[fid] = novo;
  // avaliação que não estava na verificação anterior: aviso no celular agora
  const jaVistas = new Set(((antes && antes.futuras) || []).map(a => sem(a.titulo)));
  const recentes = c.futuras.filter(a => !jaVistas.has(sem(a.titulo)));
  D.avisosNovos = (D.avisosNovos || []).concat(recentes.map(a => ({ fid, a })));
  let novas = 0;
  const itensAntes = D.itens.length;
  const obsCoc = a => [a.aba === 'aberta' ? 'Disponível para fazer' + (a.data ? ' até ' + dataLonga(a.data) + (a.hora ? ' às ' + a.hora : '') : '') : 'Programada' + (a.data ? ': abre ' + dataLonga(a.data) + (a.hora ? ' às ' + a.hora : '') : ''),
    a.disciplinas && a.disciplinas.length ? 'Disciplinas: ' + discTexto(a.disciplinas) : '', a.questoes ? plural(a.questoes, 'questão', 'questões') : '',
    a.agendadoPor ? 'Agendado por ' + nomeBonito(a.agendadoPor) : '', a.liberacao ? 'Resultado: ' + a.liberacao.toLowerCase() : ''].filter(Boolean).join('\n');
  for (const a of c.futuras) {
    // item já criado antes: completa com o que o quadro mostrou (disciplinas, horário…)
    const ja = D.itens.find(i => i.origem === 'portal' && i.filha === fid && sem(i.cocTitulo || '') === sem(a.titulo));
    if (ja) {   // já importada: não duplica, só atualiza o que mudou
      ja.obs = 'Do COC: ' + obsCoc(a); ja.disciplinas = a.disciplinas || ja.disciplinas; if (a.data) ja.data = a.data;
      if (a.disciplinas && a.disciplinas.length > 1) ja.materia = ''; else if (a.materia && !ja.materia) ja.materia = a.materia;
      ja.titulo = (a.aba === 'aberta' ? 'COC aberta: ' : 'COC: ') + a.titulo;   // passou de programada para aberta
      continue;
    }
    const data = a.data || (a.aba === 'aberta' ? hojeISO() : (a.prazo || ''));      // programada ainda sem data: entra "sem data"
    if (D.itens.some(i => i.origem === 'portal' && (i.filha === fid) && sem(i.cocTitulo || '') === sem(a.titulo))) continue;
    if (a.data && jaExiste(a, fid)) continue;
    D.itens.push({ id: novoId(), feito: false, criadoEm: new Date().toISOString(), tipo: 'prova', filha: fid, materia: a.materia,
      data, titulo: (a.aba === 'aberta' ? 'COC aberta: ' : 'COC: ') + a.titulo, cocTitulo: a.titulo, disciplinas: a.disciplinas || [],
      obs: 'Do COC: ' + obsCoc(a), origem: 'portal' });
    novas++;
  }
  salvar();
  if (silencioso) { try { reagendarAvisos(); } catch (e) { } return { filha: fid, novas, abertas: c.futuras.length }; }
  // a sessão deste login passa a ser desta filha (para a verificação automática)
  try { A.guardarSessaoCoc(fid, filha(fid).nome); } catch (e) { }
  fecharJanela();
  if (c.parcial) irPara('inicio'); else { filhaNotas = fid; vistaNotas = 'coc'; irPara('notas'); }
  avisar((c.parcial ? 'Avaliações do COC de ' : 'COC de ') + filha(fid).nome + ' conferidas' + (novas ? ' · ' + plural(novas, 'nova na Agenda', 'novas na Agenda') : '') + '.',
    () => { if (antes) D.coc[fid] = antes; else delete D.coc[fid]; D.itens.splice(itensAntes); salvar(); desenhar(); });
}

// ------------------------------------------------------------ verificação rápida: só Disponíveis e Programadas
function verificarAvaliacoesCoc() {
  portalAberto = 'cocTudo';
  A.abrirPortalCompleto(COC + '/painel/', JSON.stringify([
    { nome: 'inicio', titulo: 'de quem é o login', url: COC + '/painel/' },
    { nome: 'disponiveis', titulo: 'as avaliações disponíveis', url: COC + '/atividades/avaliacoes/?aba=disponiveis', detalhes: 'futuras' },
    { nome: 'programadas', titulo: 'as avaliações programadas', url: COC + '/atividades/avaliacoes/?aba=programadas', detalhes: 'futuras' },
  ]));
}
function desenharResumoAvaliacoes() {
  const c = cocLido; if (!c) return;
  const abertas = c.futuras.filter(a => a.aba === 'aberta'), prog = c.futuras.filter(a => a.aba === 'programada');
  const linha = a => `<div class="item"><div class="texto"><div class="principal">${esc(a.titulo)}</div>${detalheFutura(a) ? `<div class="detalhe" style="color:var(--texto)">📚 ${esc(detalheFutura(a))}</div>` : ''}<div class="detalhe">${a.aba === 'aberta' ? (a.data ? 'fazer até ' + esc(dataCurta(a.data)) : 'aberta agora') : (a.data ? 'abre ' + esc(dataCurta(a.data)) + (a.hora ? ' às ' + a.hora : '') : 'programada')}${a.sub ? ' · ' + esc(a.sub) : ''}</div></div></div>`;
  abrirJanela(`<h3>Avaliações do COC</h3>
    ${c.nome ? `<div class="pequeno" style="margin-bottom:8px">${esc(c.nome)}${c.turma ? ' · ' + esc(c.turma) : ''}</div>` : ''}
    <label class="campo">Este login é de<div class="escolhas">${D.filhas.map(f =>
      `<button type="button" class="chip ${c.filha === f.id ? 'ativo' : ''}" onclick="cocLido.filha='${f.id}';desenharResumoAvaliacoes()">${esc(f.nome)}</button>`).join('')}</div></label>
    ${abertas.length || prog.length ? `<div class="cartao" style="padding-top:2px;padding-bottom:2px">${abertas.concat(prog).map(linha).join('')}</div>`
      : `<div class="cartao vazio">Nenhuma avaliação disponível ou programada agora.</div>`}
    <div class="botoes"><button class="btn" onclick="if(!cocLido.filha){avisar('Escolha de quem é o login.');return;}salvarCoc()">Salvar na Agenda</button><button class="btn claro" onclick="fecharJanela()">Cancelar</button></div>
    <div class="botoes" style="margin-top:8px"><button class="btn claro" onclick="compartilharLidoCoc()">Compartilhar o que foi lido</button></div>`);
}

// ------------------------------------------------------------ mensagens para o grupo da família (WhatsApp)
const EMOJI = { prova: '📝', trabalho: '📂', tarefa: '✏️', evento: '📅', aviso: '📣' };
function nomesDe(fid) { return fid === 'ambas' ? D.filhas.map(f => primeiroNome(f.nome)).join(' e ') : primeiroNome((filha(fid) || {}).nome || ''); }
function linhaItemTexto(i) {
  if (i.assunto && !i.materia && !['prova', 'tarefa'].includes(i.assunto)) return `📣 *${nomesDe(i.filha)}* — ${categoria(i.assunto)[1]}: ${i.titulo || ''}`.replace(/: $/, '');
  if (i.cocTitulo) return `${/^COC aberta/.test(i.titulo) ? '🟢' : '📝'} *${nomesDe(i.filha)}* — COC: ${i.cocTitulo}${i.disciplinas && i.disciplinas.length ? ' (' + discTexto(i.disciplinas) + ')' : ''}${/^COC aberta/.test(i.titulo) ? ' (prazo para fazer)' : ' (abre neste dia)'}`;
  return `${EMOJI[i.tipo] || '•'} *${nomesDe(i.filha)}* — ${TIPOS[i.tipo].nome}${i.materia ? ' de ' + i.materia : (i.disciplinas || []).length > 1 ? ' de ' + discTexto(materiasDoItem(i)) : ''}${i.titulo && i.titulo !== i.materia ? ': ' + i.titulo : ''}`;
}
function dataLonga(s) { const d = dataDe(s); return SEMANA[d.getDay()] + ', ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }
function mensagemItem(i) {
  return `${linhaItemTexto(i)}\n🗓️ ${i.data ? quando(i.data) + (diasAte(i.data) > 1 ? '' : ' (' + dataLonga(i.data) + ')') : 'sem data'}`;
}
function avaliacoesCocAbertas(fid) {
  const c = D.coc && D.coc[fid];
  if (!c || !c.futuras) return [];
  return c.futuras.filter(a => {
    const fimDe = a.aba === 'programada' ? (a.prazo || a.data) : a.data;
    if (fimDe && diasAte(fimDe) < 0) return false;                                      // prazo passou
    const item = D.itens.find(i => i.origem === 'portal' && i.filha === fid && sem(i.cocTitulo || '') === sem(a.titulo));
    return !(item && item.feito);                                                        // marcada como feita na Agenda
  });
}
function mensagemCoc(fids) {
  const blocos = [];
  for (const fid of fids) {
    const l = avaliacoesCocAbertas(fid); if (!l.length) continue;
    blocos.push(`*${nomesDe(fid)}*\n` + l.map(a => `${a.aba === 'aberta' ? '🟢' : '🗓️'} ${a.titulo}${a.disciplinas && a.disciplinas.length ? ' (' + discTexto(a.disciplinas) + ')' : ''} — ${a.aba === 'aberta' ? (a.data ? 'fazer até ' + dataLonga(a.data) + (a.hora ? ', ' + a.hora : '') : 'já está aberta') : (a.data ? 'abre ' + dataLonga(a.data) + (a.hora ? ' às ' + a.hora : '') : 'programada')}`).join('\n'));
  }
  return blocos.length ? '🔔 *Avaliações do portal COC*\n\n' + blocos.join('\n\n') : '';
}
function mensagemSemana() {
  const ini = hojeISO(), fim = hojeISO(6);
  const itens = D.itens.filter(i => !i.feito && i.data && i.data >= ini && i.data <= fim).sort(porData);
  const atrasados = D.itens.filter(i => !i.feito && i.data && diasAte(i.data) < 0 && i.tipo !== 'aviso' && i.tipo !== 'evento');
  let t = `📚 *Agenda escolar das meninas*\n_${dataLonga(ini)} a ${dataLonga(fim)}_\n`;
  if (!itens.length) t += '\nNada marcado na escola nesta semana. 🎉\n';
  let dia = '';
  for (const i of itens) {
    if (i.data !== dia) { dia = i.data; t += `\n*${diasAte(dia) === 0 ? 'Hoje' : diasAte(dia) === 1 ? 'Amanhã' : dataLonga(dia).replace(/^./, x => x.toUpperCase())}*\n`; }
    t += linhaItemTexto(i) + '\n';
  }
  if (atrasados.length) t += `\n⚠️ *Atrasados*\n` + atrasados.map(linhaItemTexto).join('\n') + '\n';
  // avaliações do COC que não estão nos dias acima (sem data ou depois desta semana)
  const naSemana = new Set(itens.filter(i => i.cocTitulo).map(i => sem(i.cocTitulo)));
  const restoCoc = D.filhas.map(f => ({ f, l: avaliacoesCocAbertas(f.id).filter(a => !naSemana.has(sem(a.titulo))) })).filter(x => x.l.length);
  if (restoCoc.length) t += '\n🔔 *Também no portal COC*\n' + restoCoc.map(({ f, l }) => l.map(a => `${a.aba === 'aberta' ? '🟢' : '🗓️'} *${primeiroNome(f.nome)}* — ${a.titulo} — ${a.aba === 'aberta' ? (a.data ? 'fazer até ' + dataLonga(a.data) + (a.hora ? ', ' + a.hora : '') : 'já está aberta') : (a.data ? 'abre ' + dataLonga(a.data) : 'data ainda não marcada')}`).join('\n')).join('\n') + '\n';
  return t.trim();
}
function mensagemRecado(id) {
  const r = D.recados.find(x => x.id === id); if (!r) return '';
  return `📣 *${categoria(r.categoria)[1]}*${r.de ? ' — ' + r.de : ''}${r.filha && r.filha !== 'ambas' ? ' (' + nomesDe(r.filha) + ')' : ''}\n\n${r.texto}` + ((r.anexos || []).length ? `\n\n📎 ${plural(r.anexos.length, 'anexo', 'anexos')} no app Estudos` : '');
}
function mandarNoGrupo(texto) { if (texto) A.mandarWhatsApp(texto); }

// ------------------------------------------------------------ avisos no celular
function quandoMs(dataISO, hhmm) {
  const [h, m] = String(hhmm || '07:00').split(':').map(Number);
  const d = dataDe(dataISO); d.setHours(h || 0, m || 0, 0, 0); return d.getTime();
}
function reagendarAvisos() {
  if (!D.ajustes.avisos) { A.agendarAvisos('[]'); return; }
  const agora = Date.now(), l = [];
  for (const i of D.itens) {
    if (i.feito || !i.data || diasAte(i.data) < 0 || !['prova', 'trabalho'].includes(i.tipo) && i.origem !== 'portal') continue;
    const quem = nomesDe(i.filha), oque = `${TIPOS[i.tipo].nome}${i.materia ? ' de ' + i.materia : ''}`;
    const aberta = i.cocTitulo && /^COC aberta/.test(i.titulo);
    const tAmanha = i.cocTitulo ? (aberta ? 'prazo da avaliação do COC termina amanhã' : 'avaliação do COC abre amanhã') : oque + ' amanhã';
    const tHoje = i.cocTitulo ? (aberta ? 'último dia para fazer a avaliação do COC' : 'avaliação do COC abre hoje') : oque + ' hoje';
    const desc = (i.cocTitulo ? i.cocTitulo + (i.disciplinas && i.disciplinas.length ? ' — ' + discTexto(i.disciplinas) : '') : '') || i.titulo || oque;
    const vesp = quandoMs(hojeISOde(i.data, -1), D.ajustes.horaVespera), dia = quandoMs(i.data, D.ajustes.horaDia);
    if (vesp > agora) l.push({ id: i.id + '-v', quando: vesp, titulo: `${quem}: ${tAmanha}`, texto: desc + ' · ' + dataLonga(i.data), whatsapp: mensagemItem(i) });
    if (dia > agora) l.push({ id: i.id + '-d', quando: dia, titulo: `${quem}: ${tHoje}`, texto: desc, whatsapp: mensagemItem(i) });
  }
  // avaliações do COC que acabaram de aparecer: aviso agora
  for (const { fid, a } of (D.avisosNovos || [])) {
    l.push({ id: 'coc-' + sem(a.titulo).slice(0, 40), quando: agora + 3000, titulo: `${nomesDe(fid)}: ${a.aba === 'aberta' ? 'avaliação aberta no COC' : 'nova avaliação programada no COC'}`,
      texto: a.titulo + (a.disciplinas && a.disciplinas.length ? ' — ' + discTexto(a.disciplinas) : '') + (a.data ? ' · ' + (a.aba === 'aberta' ? 'fazer até ' : 'abre ') + dataLonga(a.data) + (a.hora ? ' ' + a.hora : '') : ''), whatsapp: mensagemCoc([fid]) });
  }
  if ((D.avisosNovos || []).length) { D.avisosNovos = []; try { localStorage.setItem(CHAVE, JSON.stringify(D)); } catch (e) { } }
  l.sort((a, b) => a.quando - b.quando);
  A.agendarAvisos(JSON.stringify(l.slice(0, 120)));
}
function hojeISOde(s, desloc) { const d = dataDe(s); d.setDate(d.getDate() + desloc); return iso(d); }

// tela "COC" da aba Notas (só para ver)
const corPct = p => p === null || p === undefined ? '' : p >= 70 ? 'var(--verde)' : p >= 50 ? 'var(--laranja)' : 'var(--vermelho)';
function telaCoc(fid) {
  const c = D.coc && D.coc[fid];
  if (!c) return `<div class="cartao vazio" style="text-align:left">Ainda não trouxe nada do COC desta filha.<br><br>Toque abaixo, entre com o login dela no portal e, já dentro, toque em <b>Trazer tudo do COC</b>, no alto.</div>
    <div class="botoes"><button class="btn" onclick="trazerTudoCoc()">Trazer tudo do COC</button></div>`;
  const d = new Date(c.em);
  const ab = avaliacoesCocAbertas(fid);
  let h = ab.length ? `<h2 style="margin-top:4px">Abertas e programadas</h2><div class="cartao" style="padding-top:2px;padding-bottom:2px">` + ab.map(a =>
    `<div class="item"><div class="texto"><div class="principal">${esc(a.titulo)}</div>${detalheFutura(a) ? `<div class="detalhe" style="color:var(--texto)">📚 ${esc(detalheFutura(a))}</div>` : ''}<div class="detalhe">${a.aba === 'aberta' ? (a.data ? 'fazer até ' + esc(dataCurta(a.data)) + (a.hora ? ', ' + a.hora : '') : 'aberta agora') : (a.data ? 'abre ' + esc(dataCurta(a.data)) : 'programada')}${a.agendadoPor ? ' · ' + esc(nomeBonito(a.agendadoPor)) : ''}</div></div></div>`).join('') +
    `</div><div class="botoes" style="margin-bottom:8px"><button class="btn verde" onclick="mandarNoGrupo(mensagemCoc(['${fid}']))">📤 Mandar no grupo</button></div>` : '';
  h += `<div class="pequeno" style="padding:0 4px 8px"><b>Ano letivo ${new Date(c.em).getFullYear()}</b> · ${esc(c.turma || '')}${c.turma ? ' · ' : ''}atualizado em ${d.toLocaleDateString('pt-BR')} às ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}</div>`;
  if (c.desempenho !== null || c.participacao !== null) {
    h += `<div class="filhas">
      <div class="cartao"><div class="pequeno">Desempenho médio</div><div style="font-size:28px;font-weight:700;color:${corPct(c.desempenho)}">${c.desempenho ?? '—'}%</div><div class="pequeno">acertos nas avaliações feitas</div></div>
      <div class="cartao"><div class="pequeno">Participação</div><div style="font-size:28px;font-weight:700">${c.participacao ?? '—'}%</div><div class="pequeno">avaliações feitas do total</div></div></div>`;
  }
  const grupos = [['estudar', 'Precisa estudar mais', 'var(--vermelho)', '⚠️'], ['quase', 'Quase lá', 'var(--laranja)', '❗'], ['bem', 'Mandou bem', 'var(--verde)', '🏅']];
  if (grupos.some(([g]) => c.recomendacoes[g].length)) {
    h += '<h2>Recomendações do COC</h2>';
    for (const [g, nome, cor, ic] of grupos) {
      const l = c.recomendacoes[g]; if (!l.length) continue;
      h += `<div class="cartao" style="border-left:5px solid ${cor}"><div class="principal" style="font-weight:700;color:${cor};margin-bottom:6px">${ic} ${nome}</div>` +
        l.map(x => `<div style="margin:6px 0"><b>${esc(x.materia)}</b>${x.temas ? `<div class="pequeno">${esc(x.temas)}</div>` : ''}</div>`).join('') + '</div>';
    }
  }
  const listaAval = (titulo, l) => !l.length ? '' : `<h2>${titulo}</h2><div class="cartao" style="padding-top:2px;padding-bottom:2px">` + l.map(a =>
    `<div class="item"><div class="texto"><div class="principal">${esc(a.nome)}</div><div class="detalhe">${esc(a.status)}${a.tipo ? ' · ' + esc(a.tipo) : ''}</div></div>
     <div style="font-weight:700;font-size:17px;color:${/sem resposta/.test(sem(a.status)) ? 'var(--vermelho)' : corPct(a.pct)}">${a.pct}%</div></div>`).join('') + '</div>';
  h += listaAval('Avaliações COC', c.avalCoc) + listaAval('Avaliações escolares', c.avalEscolares || []);
  if (c.finalizadas.length) {
    h += '<h2>Avaliações finalizadas</h2><div class="cartao" style="padding-top:2px;padding-bottom:2px">' + c.finalizadas.map((f, k) =>
      `<div class="item" onclick="verEntregaCoc('${fid}',${k})"><div class="texto"><div class="principal">${esc(f.nome)}</div>
       <div class="detalhe">${f.nota !== undefined ? `Nota ${String(f.nota).replace('.', ',')} de ${f.notaMax}${f.acertos !== undefined ? ` · ${f.acertos} de ${f.questoes} acertos` : ''}` : esc(f.sub || '')}</div>
       <div class="detalhe" style="color:${f.entregue ? 'var(--verde)' : 'var(--vermelho)'};font-weight:600">${f.entregue ? '✓ entregue em ' + esc(f.data) : 'Não entregou'}</div></div>
       ${f.pct !== undefined ? `<div style="font-weight:700;font-size:17px;color:${corPct(f.pct)}">${f.pct}%</div>` : ''}</div>`).join('') + '</div>';
  }
  const hb = c.habitos || {};
  const linhaH = (nome, v, tm, un) => v === null || v === undefined ? '' :
    `<div class="item"><div class="texto"><div class="principal">${nome}</div><div class="detalhe">média da turma: ${tm ?? '—'}${un}</div></div><div style="font-weight:700;font-size:17px;color:${tm !== null && v < tm ? 'var(--laranja)' : 'var(--verde)'}">${v}${un}</div></div>`;
  const hh = linhaH('Conteúdos acessados (PDFs)', hb.conteudos, hb.conteudosTurma, '') + linhaH('Áudios e vídeos', hb.minutos, hb.minutosTurma, ' min') + linhaH('Listas de exercícios respondidas', hb.listas, hb.listasTurma, '');
  if (hh) h += `<h2>Hábitos de estudo</h2><div class="cartao" style="padding-top:2px;padding-bottom:2px">${hh}</div>`;
  if (c.agenda && c.agenda.length) h += `<h2>Agenda do COC</h2><div class="cartao">${c.agenda.map(x => `<div>${esc(x)}</div>`).join('')}</div>`;
  h += `<div class="botoes" style="margin-top:12px"><button class="btn" onclick="trazerTudoCoc()">Atualizar do COC</button></div>
    <div class="botoes" style="margin-top:8px"><button class="btn claro" onclick="compartilharLidoCoc('${fid}')">Algo saiu errado? Compartilhar o que foi lido</button></div>`;
  return h;
}

window.__textoPortal = texto => {
  textoPortal = texto || '';
  if (textoPortal.startsWith('##ESTUDOS-COC##')) {
    try { lerCocTudo(JSON.parse(textoPortal.slice(textoPortal.indexOf('\n') + 1))); } catch (e) { avisar('Não consegui ler o que veio do COC.'); }
    return;
  }
  if (portalAberto === 'eduxe') {
    const r = lerNotas(textoPortal);
    if (r.linhas.length) { notasPortal = r; desenharNotasPortal(); return; }
  }
  const { achados, passadas } = lerPortal(textoPortal);
  achadosPortal = achados;
  if (!D.ajustes.portalFilha || !filha(D.ajustes.portalFilha)) D.ajustes.portalFilha = D.filhas[0].id;
  desenharAchados(passadas);
};
function jaExiste(a, fid) {
  return D.itens.some(i => i.data === a.data && (i.filha === fid || i.filha === 'ambas') && (i.materia || '') === (a.materia || '') && i.tipo === a.tipo);
}
function desenharAchados(passadas) {
  const fid = D.ajustes.portalFilha;
  const titulo = textoPortal.split('\n')[0] || 'Portal';
  let h = `<h3>${portalAberto === 'eduxe' && !achadosPortal.length ? 'Notas do Eduxe Go' : 'Avaliações do portal'}</h3>
    <label class="campo">Este login é de<div class="escolhas">${D.filhas.map(f =>
      `<button type="button" class="chip ${fid === f.id ? 'ativo' : ''}" onclick="D.ajustes.portalFilha='${f.id}';salvar();desenharAchados(${passadas})">${esc(f.nome)}</button>`).join('')}</div></label>`;
  if (!achadosPortal.length) {
    h += `<div class="cartao vazio" style="text-align:left">Não encontrei ${portalAberto === 'eduxe' ? 'notas nem avaliações' : 'avaliações com data'} nesta página (<b>${esc(titulo)}</b>)${passadas ? `, só ${plural(passadas, 'data que já passou', 'datas que já passaram')}` : ''}.<br><br>
      Abra de novo o portal, entre na página que mostra ${portalAberto === 'eduxe' ? 'o <b>boletim</b> (as notas)' : 'a <b>lista de avaliações</b> (ou o calendário)'} e toque em <b>Trazer para o Estudos</b>.</div>
      <div class="botoes"><button class="btn" onclick="fecharJanela();portalAberto==='eduxe'?abrirEduxe():abrirPortal()">Abrir o portal de novo</button></div>
      <div class="botoes" style="margin-top:8px"><button class="btn claro" onclick="A.compartilhar(textoPortal)">Compartilhar o texto desta página</button></div>
      <div class="pequeno" style="margin-top:6px">Se a página certa também não funcionar, compartilhe o texto dela comigo no Claude para eu ajustar a leitura.</div>`;
    abrirJanela(h); return;
  }
  h += `<div class="pequeno" style="margin-bottom:8px">Encontrei ${plural(achadosPortal.length, 'avaliação', 'avaliações')}${passadas ? ` (e ignorei ${plural(passadas, 'que já passou', 'que já passaram')})` : ''}. Desmarque o que não quiser anotar.</div>`;
  h += '<div class="cartao" style="padding-top:2px;padding-bottom:2px">' + achadosPortal.map((a, k) => {
    const existe = jaExiste(a, fid);
    return `<label class="item" style="cursor:pointer">
      <input type="checkbox" class="achado" data-k="${k}" ${existe ? '' : 'checked'} style="width:24px;height:24px;flex:none;margin-top:2px">
      <div class="texto"><div class="principal"><span class="tipo ${a.tipo}">${TIPOS[a.tipo].nome}</span>${esc([a.materia, sem(a.titulo) === sem(a.materia) ? '' : a.titulo].filter(Boolean).join(' — '))}</div>
      <div class="detalhe">${esc(quando(a.data))}${existe ? ' · <b>já está na agenda</b>' : ''}</div></div></label>`;
  }).join('') + '</div>';
  h += `<div class="botoes"><button class="btn" onclick="anotarAchados()">Anotar na agenda</button><button class="btn claro" onclick="fecharJanela()">Cancelar</button></div>`;
  abrirJanela(h);
}
function anotarAchados() {
  const fid = D.ajustes.portalFilha;
  const marcados = [...document.querySelectorAll('.achado:checked')].map(c => achadosPortal[Number(c.dataset.k)]);
  const novos = marcados.map(a => ({
    id: novoId(), feito: false, criadoEm: new Date().toISOString(), tipo: a.tipo, filha: fid, materia: a.materia,
    data: a.data, titulo: sem(a.titulo) === sem(a.materia) ? '' : a.titulo, obs: 'Do portal: ' + a.origem, origem: 'portal',
  }));
  D.itens.push(...novos);
  D.ultimoPortal = { em: new Date().toISOString(), novas: novos.length };
  salvar(); fecharJanela(); desenhar();
  avisar(novos.length ? plural(novos.length, 'avaliação anotada', 'avaliações anotadas') + ' para ' + filha(fid).nome + '.' : 'Nada anotado.',
    novos.length ? () => { D.itens = D.itens.filter(i => !novos.includes(i)); salvar(); desenhar(); } : null);
}

// ------------------------------------------------------------ Notas do boletim (Eduxe Go)
const APELIDOS_MATERIA = {
  'lingua portuguesa': 'Português', 'portugues': 'Português', 'lingua inglesa': 'Inglês', 'ingles': 'Inglês',
  'matematica': 'Matemática', 'ciencias': 'Ciências', 'ciencias da natureza': 'Ciências', 'historia': 'História',
  'geografia': 'Geografia', 'arte': 'Arte', 'artes': 'Arte', 'educacao fisica': 'Educação Física', 'redacao': 'Redação',
  'ensino religioso': 'Ensino Religioso', 'ed fisica': 'Educação Física', 'ciencias sociais': 'Ciências Sociais', 'ed fis': 'Educação Física', 'producao de texto': 'Redação', 'producao textual': 'Redação',
};
/** Nome da matéria como está no app (ou o do boletim, se for uma matéria nova). */
function materiaDoBoletim(celula) {
  const n = sem(celula).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (n.length < 3 || n.length > 45) return null;
  const existente = D.materias.find(m => sem(m) === n);
  if (existente) return { nome: existente, nova: false };
  if (APELIDOS_MATERIA[n]) { const a = APELIDOS_MATERIA[n]; return { nome: D.materias.find(m => sem(m) === sem(a)) || a, nova: !D.materias.some(m => sem(m) === sem(a)) }; }
  return null;
}
function periodoDaCelula(c) {
  const t = sem(c).replace(/\s+/g, ' ').trim();
  let m = t.match(/^([1-4])\s*(o|a|º|°|ª)?\.?\s*(bim|tri|sem|etapa|per|b\b|t\b|unid|av)/) ||
          t.match(/^(?:bim|tri|sem|etapa|periodo|per|unid|b|t|n|av)\w*\.?\s*([1-4])$/);
  return m ? Number(m[1]) : 0;
}
function valorNota(c) {
  const t = String(c).trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  let v = Number(t);
  if (v > 10 && v <= 100) v = v / 10;
  return v >= 0 && v <= 10 ? Math.round(v * 100) / 100 : null;
}
const celulas = l => (l.includes('\t') ? l.split('\t') : l.split(/ {2,}/)).map(x => x.trim());

/** Lê o boletim: tabela com a matéria e as notas de cada bimestre. */
// ------- Boletim do Eduxe Go (COC São Luís): por bimestre AB, APB, ENE, SSL, VA e MB/MÉD; depois RS1/RS2, TP, FI, DE, MF, RES, AN
const COMPONENTES = {
  AB: 'Avaliação bimestral', APB: 'Aprendizagem baseada em projetos', ENE: 'Avaliação nacional COC',
  SSL: 'Simulado COC São Luís', VA: 'Verificação de aprendizagem', MB: 'Média do bimestre',
};
const ORDEM_COMP = ['AB', 'APB', 'ENE', 'SSL', 'VA'];
function codigoColuna(c) {
  const t = sem(c).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (['TP', 'FI', 'DE', 'MF', 'RES', 'AN', 'TF'].includes(t)) return { extra: t };
  if (t === 'MB' || t === 'MED' || t === 'MEDIA') return { comp: 'MB' };
  let m = t.match(/^RS?(\d)$/); if (m) return { rec: Number(m[1]) };
  if (t === 'APBL') return { comp: 'APB' };
  // qualquer outra sigla curta é uma avaliação (AB, APB, ENE, SSL, VA, DA…): cada série tem as suas
  if (/^[A-Z]{2,4}$/.test(t) && /^[A-ZÀ-Ú]{2,4}$/.test(String(c).trim())) return { comp: t };
  return null;
}
function nomeComp(c) { return COMPONENTES[c] || (D.legendas && D.legendas[c]) || c; }
function compsDe(det) { return Object.keys(det || {}).filter(c => c !== 'MB'); }
/** Legenda do boletim ("AB - AVALIAÇÃO BIMESTRAL"), para mostrar o nome de cada sigla. */
function lerLegendas(texto) {
  const re = /\b([A-Z][A-Z.]{1,5})\s*-\s*([A-ZÀ-Ú][A-ZÀ-Ú .]*?)(?=\s+[A-Z][A-Z.]{1,5}\s*-|\n|$)/g;
  let m, achou = 0;
  D.legendas = D.legendas || {};
  while ((m = re.exec(texto))) { const d = m[2].trim(); if (d.length > 3) { D.legendas[m[1]] = d.charAt(0) + d.slice(1).toLowerCase(); achou++; } }
  return achou;
}
function nomeBonito(n) {
  return n.toLowerCase().replace(/(^|[\s.])([a-zà-ú])/g, (x, a, b) => a + b.toUpperCase()).replace(/\s+/g, ' ').trim();
}
function lerBoletimEduxe(texto) {
  const linhas = texto.split('\n');
  let k0 = -1, esquema = null, comTab = true, rotulos = [];
  const tabela = [];   // a tabela como a escola mostra (para a visão "Boletim completo")
  for (let k = 0; k < linhas.length && k0 < 0; k++) {
    for (const tab of [true, false]) {
      const c = (tab ? linhas[k].split('\t') : linhas[k].trim().split(/\s+/)).map(x => x.trim());
      while (c.length && c[0] === '') c.shift();
      const cods = c.map(codigoColuna);
      if (cods.length >= 4 && cods.filter(x => x && x.comp).length >= 4 && cods.filter(Boolean).length >= cods.length - 1) {
        // as avaliações de cada bimestre são as siglas que aparecem antes da 1ª média (MB);
        // depois disso, sigla desconhecida (PO, MA…) é coluna do fim do boletim, não avaliação
        const doBimestre = new Set();
        for (const x of cods) { if (x && x.comp === 'MB') break; if (x && x.comp) doBimestre.add(x.comp); }
        cods.forEach((x, i) => { if (x && x.comp && x.comp !== 'MB' && !doBimestre.has(x.comp)) cods[i] = { extra: x.comp }; });
        let bim = 0, primeira = null; esquema = [];
        for (const x of cods) {
          if (x && x.comp && x.comp !== 'MB') { if (!primeira) primeira = x.comp; if (x.comp === primeira) bim++; }
          esquema.push(x ? Object.assign({ bim: x.comp ? Math.max(bim, 1) : 0 }, x) : {});
        }
        k0 = k; comTab = tab; rotulos = c.slice(0, esquema.length); break;
      }
    }
  }
  if (k0 < 0) return null;
  const saida = [];
  for (let k = k0 + 1; k < linhas.length; k++) {
    const l = linhas[k];
    let nome, vals;
    if (comTab) {
      const c = l.split('\t').map(x => x.trim());
      nome = c[0]; vals = c.slice(1);
    } else {
      const tk = l.trim().split(/\s+/);
      let i = 0; while (i < tk.length && valorNota(tk[i]) === null) i++;
      nome = tk.slice(0, i).join(' '); vals = tk.slice(i);
    }
    if (!nome || valorNota(nome) !== null || !/[A-Za-zÀ-ú]/.test(nome) || nome.length > 40) continue;
    const ehFalta = /total de faltas|^faltas$/.test(sem(nome));
    if (!ehFalta && /falta|total|legenda|avaliac|aprendiz|simulado|verificac|media|conselho|recupera/.test(sem(nome))) continue;
    if (!ehFalta && !vals.some(v => valorNota(v) !== null)) continue;
    let mapa = esquema;
    if (!comTab) {   // sem tabulação as células vazias somem: encaixa só nas colunas dos bimestres (e o TP)
      const nums = vals.filter(v => valorNota(v) !== null || /^\d+([.,]\d+)?$/.test(v));
      const soBim = esquema.filter(x => x.comp || x.extra === 'TP');
      mapa = nums.length === esquema.length ? esquema : soBim;
      vals = nums;
    }
    const alinhados = esquema.map(col => { const i = mapa.indexOf(col); return i >= 0 && vals[i] !== undefined ? vals[i] : ''; });
    if (ehFalta) { if (alinhados.some(Boolean)) tabela.push({ nome: 'Total de faltas', valores: alinhados, faltas: true }); continue; }
    const linha = { bims: {}, rec: {}, extra: {} };
    mapa.forEach((col, i) => {
      const bruto = vals[i]; if (bruto === undefined || bruto === '') return;
      if (col.extra) {   // colunas do fim: pontos (TP/PO) ficam como estão, sem converter
        const n = Number(String(bruto).replace(',', '.'));
        linha.extra[col.extra] = isNaN(n) ? bruto : n; return;
      }
      const v = valorNota(bruto);
      if (v === null || isNaN(v)) return;
      if (col.comp) (linha.bims[col.bim] = linha.bims[col.bim] || {})[col.comp] = v;
      else if (col.rec) linha.rec[col.rec] = v;
      else if (col.extra) linha.extra[col.extra] = v;
    });
    if (!Object.keys(linha.bims).length) continue;
    const mat = materiaDoBoletim(nome) || { nome: nomeBonito(nome), nova: !D.materias.some(m => sem(m) === sem(nome)) };
    const valores = {};
    for (const [b, comp] of Object.entries(linha.bims)) {
      if (comp.MB !== undefined) valores[b] = comp.MB;
      else { const vs = compsDe(comp).map(x => comp[x]).filter(x => x !== undefined); if (vs.length) valores[b] = Math.round(vs.reduce((a, c) => a + c, 0) / vs.length * 10) / 10; }
    }
    saida.push({ materia: mat.nome, nova: mat.nova, valores, detalhes: linha.bims, rec: linha.rec, extra: linha.extra });
    tabela.push({ nome: mat.nome, valores: alinhados });
  }
  if (!saida.length) return null;
  const t = sem(texto);
  const sugerida = D.filhas.find(f => { const n = sem(primeiroNome(f.nome)); return n.length > 2 && n !== 'filha' && new RegExp('\\b' + n + '\\b').test(t); });
  let serie = (texto.match(/\bAno\s*\n\s*(\d)\b/i) || [])[1];
  if (!serie) {   // tabela "Curso | Ano | Série" com os valores na linha de baixo
    const ls = texto.split('\n');
    for (let k = 0; k + 1 < ls.length && !serie; k++) {
      const c = ls[k].split('\t').map(x => x.trim()), i = c.findIndex(x => /^ano$/i.test(x));
      if (i >= 0) { const v = (ls[k + 1].split('\t')[i] || '').trim(); if (/^\d$/.test(v)) serie = v; }
    }
  }
  const anoLetivo = Number((texto.match(/Ano Letivo\s*\n?\s*(20\d\d)/i) || texto.match(/\b(20\d\d)\s*\/\s*[12]\b/) || [])[1]) || anoLetivoAtual();
  lerLegendas(texto);
  const legenda = [], vistas = new Set();
  const reL = /\b([A-Z][A-Z.]{1,5})\s*-\s*([A-ZÀ-Ú][A-ZÀ-Ú .]*?)(?=\s+[A-Z][A-Z.]{1,5}\s*-|\n|$)/g;
  let mL; while ((mL = reL.exec(texto))) { const d = mL[2].trim(); if (d.length > 3 && !vistas.has(mL[1])) { vistas.add(mL[1]); legenda.push([mL[1], d]); } }
  return { linhas: saida, filha: sugerida ? sugerida.id : '', serie, ano: anoLetivo, completo: true, bruto: { rotulos, esquema, linhas: tabela, legenda, serie } };
}

function lerNotas(texto) {
  const eduxe = lerBoletimEduxe(texto);
  if (eduxe) return eduxe;
  const linhas = texto.split('\n');
  let colunas = null;            // posição da coluna -> bimestre
  const achadas = new Map();
  for (let k = 0; k < linhas.length; k++) {
    const c = celulas(linhas[k]);
    const per = c.map(periodoDaCelula);
    if (per.filter(Boolean).length >= 2) { colunas = per; continue; }
    let pos = c.findIndex(x => materiaDoBoletim(x));
    let mat = pos >= 0 ? materiaDoBoletim(c[pos]) : null;
    // matéria que o app ainda não tem (ex.: Filosofia), numa tabela com cabeçalho de bimestres
    if (!mat && colunas && c[0] && valorNota(c[0]) === null && c.slice(1).some(x => valorNota(x) !== null) &&
        /^[A-Za-zÀ-ú][A-Za-zÀ-ú .]{2,40}$/.test(c[0]) && !/falta|media|total|result|situac|frequen|aluno|turma|nota|soma|recup/.test(sem(c[0]))) {
      pos = 0; mat = { nome: c[0].replace(/\s+/g, ' '), nova: true };
    }
    if (!mat) continue;
    let resto = c.slice(pos + 1), base = pos + 1;
    // boletim em pé: a matéria numa linha e as notas na seguinte
    if (!resto.some(x => valorNota(x) !== null) && k + 1 < linhas.length) {
      const prox = celulas(linhas[k + 1]);
      if (prox.length && prox.every(x => x === '' || x === '-' || x === '—' || valorNota(x) !== null || /^[a-z]{1,3}$/i.test(x))) { resto = prox; base = -1; k++; }
    }
    const valores = {};
    const P = D.ajustes.periodos;
    if (colunas && base >= 0) {
      colunas.forEach((p, idx) => { if (p && p <= P && idx < c.length) { const v = valorNota(c[idx]); if (v !== null) valores[p] = v; } });
    }
    if (!Object.keys(valores).length) {
      const nums = resto.map(valorNota);
      if (resto.length && resto.length <= P + 4) nums.slice(0, P).forEach((v, i) => { if (v !== null) valores[i + 1] = v; });
    }
    if (Object.keys(valores).length && !achadas.has(mat.nome)) achadas.set(mat.nome, { materia: mat.nome, nova: mat.nova, valores });
  }
  // de qual filha é o boletim: o nome que aparece na página
  const t = sem(texto);
  const sugerida = D.filhas.find(f => { const n = sem(primeiroNome(f.nome)); return n.length > 2 && n !== 'filha' && new RegExp('\\b' + n + '\\b').test(t); });
  return { linhas: [...achadas.values()], filha: sugerida ? sugerida.id : '' };
}

function colarBoletim() {
  abrirJanela(`<h3>Colar boletim</h3>
    <div class="pequeno" style="margin-bottom:10px">No Chrome, abra o boletim do Eduxe Go, segure o dedo sobre o texto › <b>Selecionar tudo</b> › <b>Copiar</b>. Depois cole aqui.</div>
    <label class="campo">Boletim copiado<textarea id="fBoletim" style="min-height:180px" placeholder="Cole aqui"></textarea></label>
    <div class="botoes"><button class="btn" onclick="lerBoletimColado()">Ler as notas</button><button class="btn claro" onclick="fecharJanela()">Cancelar</button></div>`);
}
function lerBoletimColado() {
  const t = $('#fBoletim').value;
  if (!t.trim()) { avisar('Cole o boletim primeiro.'); return; }
  portalAberto = 'eduxe';
  window.__textoPortal('Boletim colado\ncolado\n' + t);
}
let notasPortal = { linhas: [], filha: '' };
function desenharNotasPortal() {
  if (notasPortal.filha) D.ajustes.notasFilha = notasPortal.filha;
  if (!D.ajustes.notasFilha || !filha(D.ajustes.notasFilha)) D.ajustes.notasFilha = D.filhas[0].id;
  const fid = D.ajustes.notasFilha, P = D.ajustes.periodos, min = D.ajustes.mediaMinima, ano = notasPortal.ano || anoLetivoAtual();
  let novas = 0, mudaram = 0;
  let h = `<h3>Notas do Eduxe Go — ano letivo ${ano}</h3>
    <label class="campo">Este boletim é de<div class="escolhas">${D.filhas.map(f =>
      `<button type="button" class="chip ${fid === f.id ? 'ativo' : ''}" onclick="notasPortal.filha='';D.ajustes.notasFilha='${f.id}';salvar();desenharNotasPortal()">${esc(f.nome)}</button>`).join('')}</div></label>
    <div class="cartao"><table class="notas"><tr><th>Matéria</th>${Array.from({ length: P }, (_, k) => `<th>${k + 1}º</th>`).join('')}</tr>`;
  for (const l of notasPortal.linhas) {
    h += `<tr><td>${esc(l.materia)}${l.nova ? ' <span class="tipo">nova</span>' : ''}</td>`;
    for (let p = 1; p <= P; p++) {
      const v = l.valores[p];
      const atual = notasDe(fid, ano).find(x => x.materia === l.materia && x.periodo === p);
      const muda = v !== undefined && (!atual || Number(atual.valor) !== v);
      if (muda) { if (atual) mudaram++; else novas++; }
      h += `<td class="n ${v !== undefined ? 'tem' : ''} ${v !== undefined && v < min ? 'baixa' : ''}" style="${muda ? 'background:#FFF6D6' : ''}">${v === undefined ? '—' : fmt(v)}</td>`;
    }
    h += '</tr>';
  }
  h += `</table></div>
    <div class="pequeno" style="margin-bottom:10px">${novas || mudaram ? `Em amarelo, o que vai mudar: ${[novas ? plural(novas, 'nota nova', 'notas novas') : '', mudaram ? plural(mudaram, 'nota alterada', 'notas alteradas') : ''].filter(Boolean).join(' e ')}.` : 'Todas estas notas já estão no app.'}</div>
    ${notasPortal.completo ? `<div class="pequeno" style="margin-bottom:10px">Na tabela, a média de cada bimestre. Também vou guardar a nota de cada avaliação (${esc([...new Set(notasPortal.linhas.flatMap(l => Object.values(l.detalhes || {}).flatMap(compsDe)))].join(', '))}), a recuperação e o total de pontos — toque numa nota, na aba Notas, para ver.</div>` : ''}
    <div class="botoes"><button class="btn" onclick="salvarNotasPortal()">Salvar notas</button><button class="btn claro" onclick="fecharJanela()">Cancelar</button></div>
    <div class="botoes" style="margin-top:8px"><button class="btn claro" onclick="A.compartilhar(textoPortal)">Alguma nota saiu errada? Compartilhar a página</button></div>`;
  abrirJanela(h);
}
function salvarNotasPortal() {
  const fid = D.ajustes.notasFilha, ano = notasPortal.ano || anoLetivoAtual(), k = ch(fid, ano);
  const antes = { notas: JSON.parse(JSON.stringify(D.notas)), materias: D.materias.slice(), boletim: JSON.parse(JSON.stringify(D.boletim || {})), ordem: JSON.parse(JSON.stringify(D.ordemMaterias || {})), bruto: JSON.parse(JSON.stringify(D.boletimBruto || {})) };
  let qtd = 0;
  for (const l of notasPortal.linhas) {
    if (!D.materias.includes(l.materia)) D.materias.push(l.materia);
    for (const [p, v] of Object.entries(l.valores)) {
      if (Number(p) > D.ajustes.periodos) continue;
      let n = notasDe(fid, ano).find(x => x.materia === l.materia && x.periodo === Number(p));
      if (!n) { n = { id: novoId(), filha: fid, materia: l.materia, periodo: Number(p), ano }; D.notas.push(n); }
      if (Number(n.valor) !== v) { n.valor = v; n.obs = 'Do Eduxe Go'; qtd++; }
      if (l.detalhes && l.detalhes[p]) n.detalhe = l.detalhes[p];
    }
    if (l.rec || l.extra) {
      D.boletim = D.boletim || {};
      (D.boletim[k] = D.boletim[k] || {})[l.materia] = { rec: l.rec || {}, extra: l.extra || {} };
    }
  }
  D.ordemMaterias = D.ordemMaterias || {};
  D.ordemMaterias[k] = notasPortal.linhas.map(l => l.materia);   // mesma ordem do Eduxe Go
  if (notasPortal.bruto) { D.boletimBruto = D.boletimBruto || {}; D.boletimBruto[k] = Object.assign({ em: new Date().toISOString() }, notasPortal.bruto); }
  D.ultimasNotas = { em: new Date().toISOString(), filha: filha(fid).nome, qtd };
  filhaNotas = fid; anoNotas = ano;
  salvar(); fecharJanela(); irPara('notas');
  avisar(qtd ? plural(qtd, 'nota salva', 'notas salvas') + ' para ' + filha(fid).nome + ' (' + ano + ').' : 'Nenhuma nota mudou.',
    qtd ? () => { D.notas = antes.notas; D.materias = antes.materias; D.boletim = antes.boletim; D.ordemMaterias = antes.ordem; D.boletimBruto = antes.bruto; salvar(); desenhar(); } : null);
}

// ------------------------------------------------------------ Atalhos (apps e sites da escola)
function telaAtalhos() {
  let h = blocoPortal() + blocoEduxe() + '<h2>Apps e sites</h2><div class="atalhos">' + D.atalhos.filter(a => a.alvo || a.id !== 'a3').map(a => a.alvo
    ? `<button class="atalho" onclick="abrirAtalho('${a.id}')"><div class="n">${esc(a.nome)}</div><div class="d">${esc(a.tipo === 'app' ? a.rotulo || 'App' : a.alvo.replace(/^https?:\/\//, ''))}</div></button>`
    : `<button class="atalho pendente" onclick="editarAtalho('${a.id}')"><div class="n">${esc(a.nome)}</div><div class="d">Toque para escolher o app ou o site</div></button>`).join('') + '</div>';
  h += `<div class="botoes" style="margin-top:14px"><button class="btn claro" onclick="editarAtalho()">+ Novo botão</button></div>`;
  if (D.atalhos.some(a => a.alvo)) h += `<div class="pequeno" style="padding:10px 4px">Para mudar um botão, segure-o.</div>`;
  setTimeout(() => document.querySelectorAll('.atalho:not(.pendente)').forEach((b, k) => {
    const a = D.atalhos.filter(x => x.alvo)[k];
    let t; b.addEventListener('touchstart', () => { t = setTimeout(() => { t = 'longo'; editarAtalho(a.id); }, 600); }, { passive: true });
    b.addEventListener('touchend', e => { if (t === 'longo') e.preventDefault(); clearTimeout(t); });
    b.addEventListener('contextmenu', e => { e.preventDefault(); editarAtalho(a.id); });
  }), 0);
  return h;
}
function abrirAtalho(id) {
  const a = D.atalhos.find(x => x.id === id); if (!a || !a.alvo) return editarAtalho(id);
  if (a.tipo === 'app') { if (!A.abrirApp(a.alvo)) avisar('Esse app não está instalado.'); }
  else A.abrirLink(a.alvo);
}
let atalhoEditando = null;
function editarAtalho(id) {
  const a = id ? D.atalhos.find(x => x.id === id) : { nome: '', tipo: 'app', alvo: '' };
  atalhoEditando = Object.assign({}, a, { id: id || '' });
  if (!atalhoEditando.tipo) atalhoEditando.tipo = 'app';
  desenharAtalho();
}
function desenharAtalho() {
  const a = atalhoEditando;
  abrirJanela(`<h3>${a.id ? 'Botão' : 'Novo botão'}</h3>
    <label class="campo">Nome do botão<input id="fANome" value="${esc(a.nome)}" placeholder="Ex.: Agenda da escola"></label>
    <label class="campo">Abre<div class="escolhas">
      <button type="button" class="chip ${a.tipo === 'app' ? 'ativo' : ''}" onclick="atalhoEditando.nome=$('#fANome').value;atalhoEditando.tipo='app';desenharAtalho()">Um app do celular</button>
      <button type="button" class="chip ${a.tipo === 'link' ? 'ativo' : ''}" onclick="atalhoEditando.nome=$('#fANome').value;atalhoEditando.tipo='link';if(atalhoEditando.alvo&&!/^http/.test(atalhoEditando.alvo))atalhoEditando.alvo='';desenharAtalho()">Um site ou grupo</button>
    </div></label>
    ${a.tipo === 'app'
      ? `<label class="campo">App<button type="button" class="btn claro largo" style="margin-top:6px" onclick="atalhoEditando.nome=$('#fANome').value;escolherApp()">${a.alvo && !/^http/.test(a.alvo) ? esc(a.rotulo || a.alvo) + ' (trocar)' : 'Escolher app instalado'}</button></label>`
      : `<label class="campo">Endereço<input id="fAAlvo" inputmode="url" value="${esc(/^http/.test(a.alvo) ? a.alvo : '')}" placeholder="https://… (portal, caderno digital ou link do grupo)"></label>`}
    <div class="botoes"><button class="btn" onclick="salvarAtalho()">Salvar</button><button class="btn claro" onclick="fecharJanela()">Cancelar</button></div>
    ${a.id ? `<div class="botoes" style="margin-top:10px"><button class="btn perigo" onclick="apagarAtalho('${a.id}')">Apagar botão</button></div>` : ''}`);
}
let modoEscolha = 'atalho';
function escolherApp(modo) {
  modoEscolha = modo || 'atalho';
  abrirJanela('<h3>Escolha o app</h3><div class="vazio">Procurando os apps…</div>');
  A.listarApps();
}
window.__appsInstalados = json => {
  const l = JSON.parse(json);
  abrirJanela(`<h3>Escolha o app</h3>
    <label class="campo"><input id="fBuscaApp" placeholder="Procurar" oninput="filtrarApps(this.value)"></label>
    <div class="lista-apps">${l.map(x => `<button data-n="${esc(sem(x.nome))}" onclick="appEscolhido('${esc(x.pacote)}','${esc(x.nome).replace(/'/g, "\\'")}')">${esc(x.nome)}<br><small>${esc(x.pacote)}</small></button>`).join('') || '<div class="vazio">Não encontrei apps.</div>'}</div>
    <div class="botoes" style="margin-top:10px"><button class="btn claro" onclick="modoEscolha==='escuta'?abrirAjustes():desenharAtalho()">Voltar</button></div>`);
};
function filtrarApps(v) { const b = sem(v); document.querySelectorAll('.lista-apps button').forEach(x => x.style.display = x.dataset.n.includes(b) ? '' : 'none'); }
function appEscolhido(pacote, nome) {
  if (modoEscolha === 'escuta') {
    if (!D.escuta.pacotes.some(x => x.pacote === pacote)) D.escuta.pacotes.push({ pacote, nome });
    salvar(); configurarEscuta(); abrirAjustes(); return;
  }
  atalhoEditando.alvo = pacote; atalhoEditando.rotulo = nome; atalhoEditando.tipo = 'app';
  if (!atalhoEditando.nome) atalhoEditando.nome = nome;
  desenharAtalho();
}
function salvarAtalho() {
  const a = atalhoEditando;
  a.nome = $('#fANome').value.trim();
  if (a.tipo === 'link') {
    let u = $('#fAAlvo').value.trim();
    if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
    a.alvo = u; a.rotulo = '';
  }
  if (!a.nome) { avisar('Dê um nome ao botão.'); return; }
  if (!a.alvo) { avisar(a.tipo === 'app' ? 'Escolha o app.' : 'Digite o endereço.'); return; }
  if (a.id) Object.assign(D.atalhos.find(x => x.id === a.id), a);
  else D.atalhos.push(Object.assign(a, { id: novoId() }));
  salvar(); fecharJanela(); desenhar();
}
function apagarAtalho(id) {
  const pos = D.atalhos.findIndex(x => x.id === id); if (pos < 0) return;
  const [v] = D.atalhos.splice(pos, 1); salvar(); fecharJanela(); desenhar();
  avisar('Botão apagado.', () => { D.atalhos.splice(pos, 0, v); salvar(); desenhar(); });
}

// ------------------------------------------------------------ Notificações dos apps da escola
function configurarEscuta() {
  try { A.configurarEscuta(JSON.stringify(D.escuta.pacotes.map(x => x.pacote)), JSON.stringify(D.escuta.grupos)); } catch (e) { }
}
/** Traz as notificações copiadas para Recados. Devolve quantas chegaram. */
function importarCapturas() {
  let l = [];
  try { l = JSON.parse(A.capturas(String(D.escuta.ultima || 0)) || '[]'); } catch (e) { return 0; }
  let n = 0;
  for (const c of l) {
    D.escuta.ultima = Math.max(D.escuta.ultima || 0, c.quando);
    const whats = /^com\.whatsapp/.test(c.pacote);
    const texto = (whats ? c.texto : [c.titulo && !String(c.texto).startsWith(c.titulo) ? c.titulo : '', c.texto].filter(Boolean).join('\n')).trim();
    if (!texto || D.recados.some(r => r.texto === texto || (r.texto && texto.length > 30 && r.texto.includes(c.texto)))) continue;
    const origem = whats ? 'WhatsApp' + (c.conversa ? ' — ' + c.conversa : (c.titulo ? ' — ' + c.titulo : '')) : (c.app || 'App da escola');
    const r = Object.assign({ id: novoId(), texto, anexos: [], origem, recebidoEm: new Date(c.quando).toISOString(), lido: false, automatico: true },
      classificarRecado(texto, []), { filha: interpretar(texto).filha || 'ambas' });
    if (!r.de && !whats && c.titulo) r.de = c.titulo.slice(0, 40);
    D.recados.unshift(r);
    n++;
  }
  if (l.length) salvar();
  return n;
}
function blocoEscuta() {
  const ok = !!A.escutaPermitida();
  const e = D.escuta;
  return `<div id="blocoEscuta">
    <div class="pequeno" style="margin-bottom:8px">O Estudos copia as notificações destes apps para <b>Recados</b>, já com a data e a matéria. Do WhatsApp, só os grupos que você escolher; conversas particulares nunca entram.</div>
    <div class="cartao" style="padding:10px 12px">${ok
      ? '<b style="color:var(--verde)">✓ Ligado</b>'
      : '<b style="color:var(--laranja)">Desligado</b> <span class="pequeno">— falta permitir o acesso às notificações</span><div class="botoes" style="margin-top:8px"><button class="btn verde" onclick="A.abrirPermissaoEscuta()">Permitir</button></div>' +
        '<div class="pequeno" style="margin-top:8px">Se o Android disser <b>“configuração restrita”</b> e não deixar ligar: toque em <a href="#" onclick="A.abrirInfoDoApp();return false">Informações do app</a> › <b>⋮</b> (canto de cima) › <b>Permitir configurações restritas</b>, e depois volte aqui em <b>Permitir</b>.</div>'}</div>
    <div class="pequeno" style="margin:8px 0 4px"><b>Apps</b></div>
    ${e.pacotes.map((x, k) => `<div class="linhaAjuste"><span style="flex:1">${esc(x.nome)}</span><button class="btn perigo" style="padding:6px 12px" onclick="tirarEscuta(${k})">Tirar</button></div>`).join('') || '<div class="pequeno">Nenhum.</div>'}
    <div class="botoes"><button class="btn claro" onclick="escolherApp('escuta')">+ App (ClassApp, WhatsApp…)</button></div>
    ${e.pacotes.some(x => /^com\.whatsapp/.test(x.pacote)) ? `
    <label class="campo" style="margin-top:12px">Grupos do WhatsApp (nomes ou parte deles, um por linha)
      <textarea id="fGrupos" style="min-height:70px" placeholder="Ex.: 8º ano B&#10;5º ano A" onchange="salvarGrupos(this.value)">${esc(e.grupos.join('\n'))}</textarea></label>` : ''}
  </div>`;
}
function tirarEscuta(k) { D.escuta.pacotes.splice(k, 1); salvar(); configurarEscuta(); $('#blocoEscuta').outerHTML = blocoEscuta(); }
function salvarGrupos(v) {
  D.escuta.grupos = v.split('\n').map(x => x.trim()).filter(Boolean);
  salvar(); configurarEscuta(); avisar('Grupos salvos.');
}

// ------------------------------------------------------------ Ajustes
function abrirAjustes() {
  const aj = D.ajustes;
  abrirJanela(`<h3>Ajustes</h3>
    <h2 style="margin-top:0">As meninas</h2>
    ${D.filhas.map(f => `<div class="linhaAjuste">
      <input type="color" id="cor_${f.id}" value="${esc(f.cor)}">
      <label class="campo" style="flex:2;margin:0"><input id="nome_${f.id}" value="${esc(f.nome)}" placeholder="Nome"></label>
      </div><div class="linhaAjuste" style="margin-top:-4px">
      <label class="campo" style="flex:1;margin:0">Série em ${anoLetivoAtual()}<input id="serie_${f.id}" value="${esc(serieDe(f))}" placeholder="Ex.: 7º ano"></label>
      <label class="campo" style="flex:1;margin:0">Em ${anoLetivoAtual() + 1}<input id="serieProx_${f.id}" value="${esc((f.series || {})[anoLetivoAtual() + 1] || '')}" placeholder="Próxima série"></label></div>`).join('')}
    <label class="campo">As aulas de ${anoLetivoAtual() + 1} começam em<input id="fInicioAulas" type="date" value="${esc(inicioAulas(anoLetivoAtual() + 1))}"></label>
    <div class="pequeno" style="margin:-6px 0 8px">Até essa data, o que vem da escola conta como ano letivo de ${anoLetivoAtual()}. Depois, o que for de ${anoLetivoAtual()} fica guardado à parte.</div>
    <h2>Recados automáticos (ClassApp)</h2>
    ${blocoEscuta()}
    <h2>Notas</h2>
    <div class="linhaAjuste">
      <label class="campo" style="flex:1;margin:0">Média mínima<input id="fMin" type="number" step="0.5" min="0" max="10" value="${esc(aj.mediaMinima)}"></label>
      <label class="campo" style="flex:1;margin:0">A escola divide o ano em<select id="fPer">${opcoes([['4', '4 bimestres'], ['3', '3 trimestres'], ['2', '2 semestres']], String(aj.periodos))}</select></label>
    </div>
    <label class="campo">Matérias (uma por linha)<textarea id="fMaterias" style="min-height:200px">${esc(D.materias.join('\n'))}</textarea></label>
    <div class="botoes"><button class="btn" onclick="salvarAjustes()">Salvar ajustes</button><button class="btn claro" onclick="fecharJanela()">Cancelar</button></div>

    <h2>Avisos no celular</h2>
    <label class="campo" style="display:flex;align-items:center;gap:10px"><input type="checkbox" id="fAvisos" ${aj.avisos ? 'checked' : ''} style="width:24px;height:24px;margin:0"> Avisar provas, trabalhos e avaliações do COC</label>
    <div class="linhaAjuste">
      <label class="campo" style="flex:1;margin:0">Na véspera, às<input id="fHoraV" type="time" value="${esc(aj.horaVespera)}"></label>
      <label class="campo" style="flex:1;margin:0">No dia, às<input id="fHoraD" type="time" value="${esc(aj.horaDia)}"></label>
    </div>
    ${A.avisosPermitidos() ? '' : `<div class="pequeno" style="color:var(--vermelho);margin:6px 0">O Android ainda não deixou o app mostrar avisos. <a href="#" onclick="A.pedirPermissaoAvisos();return false">Permitir avisos</a></div>`}
    <div class="botoes" style="margin-top:6px"><button class="btn claro" onclick="A.avisoDeTeste('Teste do app Estudos','Assim vai chegar o aviso da prova.', mensagemSemana())">Mandar um aviso de teste</button></div>
    <div class="pequeno" style="margin:6px 2px">Toque em <b>Salvar ajustes</b>, acima, para guardar as horas.</div>

    <h2>Verificar o COC sozinho</h2>
    ${(() => { let e = {}; try { e = JSON.parse(A.estadoVerificacao() || '{}'); } catch (x) { }
      const fs = (e.filhas || []).map(f => (filha(f) || {}).nome).filter(Boolean);
      return `<div class="pequeno" style="margin-bottom:8px">O app entra no portal escondido, confere <b>Disponíveis</b> e <b>Programadas</b> e põe o que for novo na Agenda, com aviso no celular. Usa o login de cada filha do último <b>Verificar avaliações</b> feito à mão.</div>
      <div class="linhaAjuste">
        <label class="campo" style="flex:1;margin:0">A cada<select id="fIntervalo">${opcoes([['0', 'Desligado'], ['60', '1 hora'], ['120', '2 horas'], ['240', '4 horas'], ['360', '6 horas'], ['720', '12 horas'], ['1440', '1 vez por dia']], String(e.minutos || 0))}</select></label>
        <label class="campo" style="flex:1;margin:0">Das<input id="fJanIni" type="number" min="0" max="23" value="${e.ini ?? 6}"></label>
        <label class="campo" style="flex:1;margin:0">às (h)<input id="fJanFim" type="number" min="1" max="24" value="${e.fim ?? 22}"></label>
      </div>
      <div class="pequeno" style="margin:6px 2px">Logins guardados: <b>${fs.length ? esc(fs.join(', ')) : 'nenhum ainda — faça um Verificar avaliações com o login de cada filha'}</b>${e.ultima ? ' · última vez: ' + new Date(e.ultima).toLocaleString('pt-BR').slice(0, 16) + (e.resultado && e.resultado !== 'ok' && !/novas/.test(e.resultado) ? ' (' + esc(String(e.resultado).slice(0, 60)) + ')' : '') : ''}</div>
      <div class="pequeno" style="margin:0 2px 6px">No Samsung: Configurações › Apps › Estudos › Bateria › <b>Sem restrições</b>, senão o Android pode atrasar a verificação.</div>`; })()}

    <h2>Cópia de segurança</h2>
    <div class="pequeno" style="margin-bottom:8px">As anotações ficam só neste celular. Salve uma cópia de vez em quando (no Google Drive, por exemplo).</div>
    <div class="botoes"><button class="btn claro" onclick="salvarCopia()">Salvar cópia</button><button class="btn claro" onclick="A.abrirBackup()">Restaurar cópia</button></div>

    <h2>Versão</h2>
    <div class="pequeno">Você está na versão <b>${esc(A.versao())}</b>. ${novaVersao ? `A versão <b>${esc(novaVersao.versao)}</b> já está pronta.` : ''}</div>
    <div class="botoes" style="margin-top:8px">
      <button class="btn claro" onclick="verificarAtualizacao();avisar('Procurando versão nova…')">Procurar versão nova</button>
      <button class="btn claro" onclick="A.abrirLink('https://github.com/'+A.repositorio()+'/releases')">Versões no GitHub</button>
    </div>`);
}
function salvarAjustes() {
  for (const f of D.filhas) {
    f.nome = $('#nome_' + f.id).value.trim() || f.nome;
    const at = anoLetivoAtual(); f.series = f.series || {};
    f.series[at] = $('#serie_' + f.id).value.trim(); f.series[at + 1] = $('#serieProx_' + f.id).value.trim();
    f.serie = f.series[at];
    f.cor = $('#cor_' + f.id).value;
  }
  if ($('#fInicioAulas') && $('#fInicioAulas').value) (D.ajustes.inicioAulas = D.ajustes.inicioAulas || {})[anoLetivoAtual() + 1] = $('#fInicioAulas').value;
  const min = Number(String($('#fMin').value).replace(',', '.'));
  if (!isNaN(min) && min >= 0 && min <= 10) D.ajustes.mediaMinima = min;
  D.ajustes.periodos = Number($('#fPer').value);
  D.ajustes.nomePeriodo = { 4: 'Bimestre', 3: 'Trimestre', 2: 'Semestre' }[D.ajustes.periodos];
  try { A.configurarVerificacao(Number($('#fIntervalo').value), Number($('#fJanIni').value) || 0, Number($('#fJanFim').value) || 24); } catch (e) { }
  D.ajustes.avisos = $('#fAvisos').checked;
  D.ajustes.horaVespera = $('#fHoraV').value || '19:00';
  D.ajustes.horaDia = $('#fHoraD').value || '07:00';
  if (D.ajustes.avisos && !A.avisosPermitidos()) A.pedirPermissaoAvisos();
  const ms = $('#fMaterias').value.split('\n').map(x => x.trim()).filter(Boolean);
  if (ms.length) D.materias = Array.from(new Set(ms));
  salvar(); fecharJanela(); desenhar(); avisar('Ajustes salvos.');
}
function salvarCopia() {
  A.salvarBackup(JSON.stringify(D, null, 1), 'estudos-copia-' + hojeISO() + '.json');
}
window.__backupAberto = texto => {
  try {
    const novo = JSON.parse(texto);
    if (!novo || !Array.isArray(novo.itens) || !Array.isArray(novo.filhas)) throw 0;
    const antigo = D; D = novo; salvar(); fecharJanela(); desenhar();
    avisar('Cópia restaurada.', () => { D = antigo; salvar(); desenhar(); });
  } catch (e) { avisar('Esse arquivo não é uma cópia do app Estudos.'); }
};

// ------------------------------------------------------------ modo escondido (verificação automática do COC)
const FUNDO = /[?&]fundo=1/.test(location.search);
window.__processarFundo = (texto, fid) => {
  let r = null;
  try {
    const passos = JSON.parse(String(texto).slice(String(texto).indexOf('\n') + 1));
    r = lerCocTudo(passos, fid, true);
    D.coc[fid].verificadoAuto = new Date().toISOString(); salvar();
  } catch (e) { r = { erro: String(e) }; }
  try { A.fundoPronto(JSON.stringify(r || {})); } catch (e) { }
};
/** Quando a verificação automática mexeu nos dados, a tela aberta recarrega. */
function recarregarDados() {
  try {
    const novo = JSON.parse(localStorage.getItem(CHAVE));
    if (novo && JSON.stringify(novo) !== JSON.stringify(D)) { D = novo; return true; }
  } catch (e) { }
  return false;
}

// ------------------------------------------------------------ começo
if (FUNDO) throw new Error('modo escondido: só processa');
try { classificarAntigos(); } catch (e) { }
try { if (!D.escuta.classapp) { D.escuta.classapp = true; if (!D.escuta.pacotes.some(x => x.pacote === 'br.com.classapp.ClassApp')) D.escuta.pacotes.unshift({ pacote: 'br.com.classapp.ClassApp', nome: 'ClassApp' }); salvar(); } } catch (e) { }
try {   // 1.32: série por ano letivo (2026: 7º e 4º; 2027: 8º e 5º)
  let m = false;
  for (const f of D.filhas) if (!f.series || !Object.keys(f.series).length) {
    const n = Number((String(f.serie || '').match(/\d+/) || [])[0]); f.series = {};
    if (n) { f.series[2027] = n + 'º ano'; f.series[2026] = (n - 1) + 'º ano'; }
    f.serie = f.series[anoLetivoAtual()] || f.serie; m = true;
  }
  if (m) salvar();
} catch (e) { }
try { let m = false; for (const i of D.itens) if ((i.disciplinas || []).length > 1 && i.materia) { i.materia = ''; m = true; } if (m) salvar(); } catch (e) { }
try {   // 1.29: tira da Agenda e do topo o "Termine até…" que a 1.27 leu como nome de avaliação
  const prazo = t => /^(termin|encerr|comec|inici|faca|responda|ate\b|prazo)/.test(sem(t || ''));
  const antes = D.itens.length;
  D.itens = D.itens.filter(i => !(i.origem === 'portal' && prazo(i.cocTitulo)));
  for (const f of Object.keys(D.coc || {})) if (D.coc[f].futuras) D.coc[f].futuras = D.coc[f].futuras.filter(a => !prazo(a.titulo));
  if (D.itens.length !== antes) salvar();
} catch (e) { }
try {
  let mud = false;
  for (const i of D.itens) {
    const r = i.recado && D.recados.find(x => x.id === i.recado); if (!r) continue;
    if (!i.assunto) { i.assunto = r.categoria; mud = true; }
    const ruim = !i.titulo || CATEGORIAS.some(c => i.titulo.startsWith(c[1] + ':')) || /^(queridas?|prezad|senhores|bom dia|boa tarde)/i.test(sem(i.titulo));
    if (ruim && !(i.materia && ['prova', 'tarefa'].includes(r.categoria))) { i.titulo = tituloDoRecado(r.texto) || categoria(r.categoria)[1]; mud = true; }
    if (!['prova', 'tarefa'].includes(r.categoria) && i.materia && !new RegExp(sem(i.materia)).test(sem(r.texto))) { i.materia = ''; mud = true; }
  }
  if (mud) salvar();
} catch (e) { }
try {
  const n = juntarParesAntigos();
  for (const r of D.recados) if (r.categoria === 'prova' && /aulas? de recuperac/.test(sem(r.texto)) && !/\bprova\b/.test(sem(r.texto))) r.categoria = 'calendario';
  for (const i of D.itens) { const r = i.recado && D.recados.find(x => x.id === i.recado); if (r && r.categoria === 'calendario' && i.tipo === 'prova') { i.tipo = 'evento'; i.data = lerRecado(r).data || i.data; } }
  salvar();
  if (n) setTimeout(() => avisar(plural(n, 'recado com anexo foi juntado', 'recados com anexo foram juntados') + ' à mensagem (e a Agenda ficou sem repetição).'), 900);
} catch (e) { }
try { separarPorAnoLetivo(); arrumarNomesMaterias(); consertarColunasFinais(); } catch (e) { }
try { if (D.ajustes.avisos && !A.avisosPermitidos() && !D.ajustes.pediuAvisos) { D.ajustes.pediuAvisos = true; salvar(); A.pedirPermissaoAvisos(); } reagendarAvisos(); } catch (e) { }
try { const n = limparDatasFalsasDoPortal(); if (n) setTimeout(() => avisar(plural(n, 'avaliação antiga do portal saiu', 'avaliações antigas do portal saíram') + ' da Agenda (eram do passado, não de 2027).'), 800); } catch (e) { }
configurarEscuta();
importarCapturas();
desenhar();
receberRecado();
verificarAtualizacao();
setInterval(() => { if (importarCapturas() && (aba === 'inicio' || aba === 'recados')) desenhar(); }, 20000);
