// English spelling -> Marathi (Devanagari) using Azure Translator transliteration
const URL =
  'https://api.cognitive.microsofttranslator.com/transliterate?api-version=3.0&language=mr&fromScript=Latn&toScript=Deva';

export async function toMarathi(text) {
  const value = (text || '').trim();
  const key = process.env.AZURE_TRANSLATOR_KEY;
  if (!value || !key) return null;
  if (/[\u0900-\u097F]/.test(value)) return value; // already Marathi

  try {
    const res = await fetch(URL, {
      method: 'POST',
           headers: {
        'Content-Type': 'application/json',
        'Ocp-Apim-Subscription-Key': key,
        ...(process.env.AZURE_TRANSLATOR_REGION && {
          'Ocp-Apim-Subscription-Region': process.env.AZURE_TRANSLATOR_REGION,
        }),
      },
      body: JSON.stringify([{ Text: value }]),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const [result] = await res.json();
    return result?.text?.slice(0, 80) || null;
  } catch (err) {
    console.error('Marathi transliteration failed:', err.message);
    return null; // the app then shows the English name
  }
}
