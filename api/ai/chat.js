export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Gunakan metode POST' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY belum diatur di Vercel' });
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

    // Gabungkan data inspeksi / konteks dari frontend jika dikirim
    const rawContext = context || data || '';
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
        parts: [{ text: typeof systemInstruction === 'string' ? systemInstruction : JSON.stringify(systemInstruction) }]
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
    const reply =
      result?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Tidak ada respons dari model AI.';

    return res.status(200).json({ reply, text: reply, message: reply });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
