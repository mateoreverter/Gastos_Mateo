export default async function handler(req, res) {
  try {
    const raw = String(req.query.symbols || '');
    const symbols = [...new Set(raw.split(',').map(s => s.trim()).filter(Boolean))].slice(0, 20);
    if (!symbols.length) return res.status(400).json({ error: 'symbols requerido' });

    const quotes = await Promise.all(symbols.map(async (symbol) => {
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m&includePrePost=false`;
        const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        const result = j?.chart?.result?.[0];
        if (!result) throw new Error('Sin datos');
        const meta = result.meta || {};
        const closes = result.indicators?.quote?.[0]?.close || [];
        const last = [...closes].reverse().find(v => Number.isFinite(Number(v)));
        const price = Number(meta.regularMarketPrice ?? last);
        const previousClose = Number(meta.previousClose ?? meta.chartPreviousClose);
        return {
          symbol,
          price: Number.isFinite(price) ? price : null,
          previousClose: Number.isFinite(previousClose) ? previousClose : null,
          currency: meta.currency || '',
          exchange: meta.exchangeName || meta.fullExchangeName || '',
          marketState: meta.marketState || '',
          time: meta.regularMarketTime || null,
          changePercent: Number.isFinite(previousClose) && previousClose !== 0 && Number.isFinite(price)
            ? (price - previousClose) / previousClose * 100 : null
        };
      } catch (e) {
        return { symbol, error: String(e?.message || e) };
      }
    }));

    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    return res.status(200).json({ quotes, updatedAt: Date.now() });
  } catch (e) {
    return res.status(500).json({ error: String(e?.message || e) });
  }
}
