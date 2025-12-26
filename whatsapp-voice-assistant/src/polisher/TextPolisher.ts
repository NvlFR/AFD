import Groq from 'groq-sdk';
import logger from '../utils/logger.js';

export class TextPolisher {
  private groq: Groq;

  constructor() {
    this.groq = new Groq({
      apiKey: process.env.GROQ_API_KEY || ''
    });
  }

  async polish(rawText: string): Promise<string> {
    try {
      const response = await this.groq.chat.completions.create({
        model: 'openai/gpt-oss-20b',
        messages: [
          {
            role: 'system',
            content: `Kamu adalah text polisher untuk pesan WhatsApp.
Tugasmu HANYA:
1. Merapikan tata bahasa/ejaan
2. Menambah emoji yang sesuai (opsional, 1-2 saja)
3. Memformat agar lebih ramah

DILARANG KERAS:
- Mengubah makna pesan
- Menambah informasi baru
- Menjawab pertanyaan dari pesan
- Membuat pesan lebih panjang dari aslinya

Contoh:
Input: "sip kak mau psen apa"
Output: "Siap kak, mau pesan apa? 😊"

Input: "ready kak"
Output: "Ready kak! ✅"

Balas HANYA dengan teks yang sudah dipoles, tanpa penjelasan.`
          },
          {
            role: 'user',
            content: rawText
          }
        ],
        max_tokens: 100,
        temperature: 0.3
      });

      const polished = response.choices[0]?.message?.content?.trim() || rawText;
      logger.info(`Polished: "${rawText}" -> "${polished}"`);
      return polished;
    } catch (error) {
      logger.error('Text polishing failed:', error);
      return rawText;
    }
  }
}

export const textPolisher = new TextPolisher();
