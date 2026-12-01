/* Roda DENTRO do portal do COC (aba Avaliações › Finalizadas): abre cada avaliação,
   lê o quadro "Desempenho" (nota total, acertos, %), fecha e passa para a próxima.
   Devolve tudo para o app por EstudosColeta.pronto(json). */
(async function () {
  const esperar = ms => new Promise(r => setTimeout(r, ms));
  const STATUS = /Voc[eê] (entregou em|n[aã]o entregou)/i;
  const resultado = [];
  try {
    // o "status" de cada cartão é o elemento mais interno com "Você entregou em…"
    const status = Array.from(document.querySelectorAll('body *')).filter(e =>
      STATUS.test(e.textContent || '') && !Array.from(e.children).some(c => STATUS.test(c.textContent || '')));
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
      alvo.scrollIntoView({ block: 'center' });
      alvo.click();
      let quadro = null;
      for (let t = 0; t < 12 && !quadro; t++) {
        await esperar(500);
        const cands = Array.from(document.querySelectorAll('body *')).filter(e => {
          const x = e.innerText || '';
          return /Nota Total/i.test(x) && /Acertos/i.test(x) && x.length < 3000;
        });
        cands.sort((a, b) => (b.innerText || '').length - (a.innerText || '').length);   // o maior que ainda é só o quadro
        quadro = cands[0] || null;
      }
      resultado.push({ titulo, texto: quadro ? quadro.innerText : '' });
      // fecha o quadro
      const fechar = quadro && (quadro.querySelector('[aria-label*="echar" i],[aria-label*="lose" i]') ||
        Array.from(quadro.querySelectorAll('button')).find(b => !(b.innerText || '').trim() || /^[×x✕]$/i.test((b.innerText || '').trim())));
      if (fechar) fechar.click();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await esperar(900);
    }
  } catch (e) { }
  EstudosColeta.pronto(JSON.stringify(resultado));
})();
