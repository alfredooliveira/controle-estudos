/* Roda DENTRO do portal do COC (aba Avaliações › Finalizadas): abre cada avaliação,
   lê o quadro "Desempenho" (nota total, acertos, %), fecha e passa para a próxima.
   Devolve tudo para o app por EstudosColeta.pronto(json). */
(async function () {
  const esperar = ms => new Promise(r => setTimeout(r, ms));
  const futuras = window.__modoColeta === 'futuras';
  // finalizadas: "Você entregou em…"; disponíveis/programadas: "Termina em…", "Começa em…", "2 disciplinas"
  const STATUS = futuras ? /^(Termina em|Come[cç]a em|Inicia em|Abre em|Dispon[ií]vel at[eé]|\d+ disciplinas?)\b/i : /Voc[eê] (entregou em|n[aã]o entregou)/i;
  const PROIBIDO = /iniciar prova|come[cç]ar prova|fazer prova|responder|entregar|enviar/i;
  const resultado = [];
  try {
    // o "status" de cada cartão é o elemento mais interno com "Você entregou em…"
    const status = Array.from(document.querySelectorAll('body *')).filter(e =>
      !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(e.tagName) && e.getClientRects().length &&
      STATUS.test((e.textContent || '').trim()) && !Array.from(e.children).some(c => STATUS.test((c.textContent || '').trim())));
    const cartoes = [];
    for (const st of status) {
      let c = st;
      while (c.parentElement && (c.innerText || '').split('\n').filter(x => x.trim()).length < 3) c = c.parentElement;
      if (!cartoes.includes(c)) cartoes.push(c);
    }
    for (const card of cartoes.slice(0, 20)) {
      const titulo = (card.innerText || '').split('\n').map(x => x.trim()).filter(Boolean)[0] || '';
      // clica no elemento mais interno com o título (o clique "sobe" até quem abre o quadro)
      const alvo = Array.from(card.querySelectorAll('*')).filter(e => (e.innerText || '').trim() === titulo).pop() || card;
      if (PROIBIDO.test(alvo.innerText || '')) continue;
      alvo.scrollIntoView({ block: 'center' });
      alvo.click();
      let quadro = null;
      for (let t = 0; t < 12 && !quadro; t++) {
        await esperar(500);
        const cands = Array.from(document.querySelectorAll('body *')).filter(e => {
          if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(e.tagName) || !e.getClientRects().length) return false;   // só o que aparece na tela
          const x = e.innerText || '';
          if (x.length >= 3000) return false;
          return futuras ? (/Agendado por/i.test(x) && /Disciplinas/.test(x) && /Termina|Come[cç]a|Inicia|Abre|quest/i.test(x))
                         : (/Nota Total/i.test(x) && /Acertos/i.test(x));
        });
        cands.sort((a, b) => (b.innerText || '').length - (a.innerText || '').length);   // o maior que ainda é só o quadro
        quadro = cands[0] || null;
      }
      resultado.push({ titulo, texto: quadro ? quadro.innerText : '' });
      // fecha o quadro
      const botoes = quadro ? Array.from(quadro.querySelectorAll('button,[role=button],a')) : [];
      const fechar = quadro && (quadro.querySelector('[aria-label*="echar" i],[aria-label*="lose" i]') ||
        botoes.find(b => /^voltar$/i.test((b.innerText || '').trim())) ||
        botoes.find(b => !PROIBIDO.test(b.innerText || '') && (!(b.innerText || '').trim() || /^[×x✕]$/i.test((b.innerText || '').trim()))));
      if (fechar) fechar.click();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await esperar(900);
    }
  } catch (e) { }
  EstudosColeta.pronto(JSON.stringify(resultado));
})();
