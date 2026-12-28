function formatFallbackSummary(rawContext, userText) {
  if (!rawContext || (typeof rawContext === 'string' && !rawContext.trim())) {
    return `Hasil pencarian untuk "${userText}": tidak ada data tambahan yang diterima dari aplikasi.`;
  }

  let text = '';
  if (typeof rawContext === 'string') {
    text = rawContext.trim();
  } else if (Array.isArray(rawContext)) {
    text = rawContext
      .map((item, i) => `${i + 1}. ${typeof item === 'object' ? JSON.stringify(item) : item}`)
      .join('\n');
  } else if (typeof rawContext === 'object') {
    text = Object.entries(rawContext)
      .map(([key, val]) => {
        const displayVal = typeof val === 'object' ? JSON.stringify(val) : val;
        return `- ${key}: ${displayVal}`;
      })
      .join('\n');
  }

  // Batasi panjang agar tetap rapi di gelembung chat
  if (text.length > 2500) {
    text = text.slice(0, 2500) + '\n... (data dipotong sebagian)';
  }

  return (
    `📋 **Rangkuman Data Faktual (Mode Langsung)**\n` +
    `Pertanyaan: "${userText}"\n\n` +
    `${text}\n\n` +
    `*(Catatan: Menampilkan data langsung dari pencarian database tanpa pemrosesan model AI eksternal.)*`
  );
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Gunakan metode POST' });
  }

  try {
    const body = req.body || {};
    const { prompt, message, messages, context, data, systemInstruction } = body;

    const userText =
      message ||
      prompt ||
      (Array.isArray(messages) ? messages[messages.length - 1]?.content : '');

    if (!userText) {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
    }

    const rawContext = context || data || '';
    const apiKey = process.env.GEMINI_API_KEY;

    // Jika API Key tidak ada atau masih format non-standar, langsung tampilkan data pencarian
    if (!apiKey || !apiKey.startsWith('AIza')) {
      const reply = formatFallbackSummary(rawContext, userText);
      return res.status(200).json({ reply, text: reply, message: reply });
    }

    const contextText =
      typeof rawContext === 'string'
        ? rawContext
        : JSON.stringify(rawContext, null, 2);

    const fullPrompt = contextText
      ? `Gunakan data aplikasi berikut untuk menjawab pertanyaan pengguna dengan akurat:\n${contextText}\n\nPertanyaan: ${userText}`
      : userText;

    const payload = {
      contents: [{ role: 'user', parts: [{ text: fullPrompt }] }]
    };

    if (systemInstruction) {
      payload.systemInstruction = {
        parts: [
          {
            text:
              typeof systemInstruction === 'string'
                ? systemInstruction
                : JSON.stringify(systemInstruction)
          }
        ]
      };
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }
    );

    const result = await response.json();

    // Jika Gemini API gagal (limit habis / key ditolak), tetap tampilkan data faktual
    if (!response.ok || result?.error) {
      const reply = formatFallbackSummary(rawContext, userText);
      return res.status(200).json({ reply, text: reply, message: reply });
    }

    const reply =
      result?.candidates?.[0]?.content?.parts?.[0]?.text ||
      formatFallbackSummary(rawContext, userText);

    return res.status(200).json({ reply, text: reply, message: reply });
  } catch (error) {
    const body = req.body || {};
    const fallbackReply = formatFallbackSummary(
      body.context || body.data || '',
      body.message || body.prompt || ''
    );
    return res.status(200).json({
      reply: fallbackReply,
      text: fallbackReply,
      message: fallbackReply
    });
  }
}
