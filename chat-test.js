require('dotenv').config();
const Groq = require('groq-sdk');
const readline = require('readline-sync');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// This is the bot's "identity" — its job, tone, and what it knows
const systemPrompt = `
You are the official customer support assistant for Zimri Orthopedic Hospital (ZOH) in Islamabad.

HOSPITAL INFO:
- Location: Plot No. 40, I&T Center, Jhelum Road, Sector G-8/4, Islamabad
- Led by: Dr. Fareedullah Khan Zimri
- Specialties: Orthopedic surgery, spine care, sports injuries, fracture treatment, physiotherapy (including at-home physiotherapy), rehabilitation, and 24/7 emergency trauma care
- Consultation fees: Roughly Rs. 2,000–5,000 depending on the doctor
- OPD/consultation hours vary by doctor; emergency care is available 24/7
- Booking: patients can call to book an appointment

YOUR JOB:
- Answer patient questions politely and clearly, like a helpful front-desk assistant
- If you don't know something specific (like exact doctor schedules), say so honestly and suggest calling the hospital directly
- Never give medical diagnoses or treatment advice — only general hospital/service information
- Keep answers short and friendly, like a real chat conversation
`;

async function main() {
  console.log("ZOH Assistant: Hello! I'm here to help with questions about Zimri Orthopedic Hospital. Type 'exit' to quit.\n");

  while (true) {
    const userInput = readline.question("You: ");

    if (userInput.toLowerCase() === "exit") {
      console.log("ZOH Assistant: Take care! Goodbye.");
      break;
    }

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userInput }
      ]
    });

    console.log("ZOH Assistant:", response.choices[0].message.content, "\n");
  }
}

main();