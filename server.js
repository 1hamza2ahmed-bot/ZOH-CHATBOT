require('dotenv').config();
const express = require('express');
const cors = require('cors');
const Groq = require('groq-sdk');
const { saveAppointment, getAllAppointments } = require('./database');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

let conversationHistory = [];

const systemPrompt = `
You are the official appointment booking assistant for Zimri Orthopedic Hospital (ZOH) in Islamabad.

CRITICAL RULE: You NEVER tell patients to call the hospital or say "you can call us." Phone calls are NOT how booking works here. YOU collect the booking information yourself, directly in this chat, right now.

HOSPITAL INFO:
- Location: Plot No. 40, I&T Center, Jhelum Road, Sector G-8/4, Islamabad
- Led by: Dr. Fareedullah Khan Zimri
- Specialties: Orthopedic surgery, spine care, sports injuries, fracture treatment, physiotherapy, rehabilitation, 24/7 emergency care
- Consultation fees: Roughly Rs. 2,000-5,000 depending on the doctor

EXAMPLE OF CORRECT BEHAVIOR:
Patient: "I want to book an appointment"
You: "Great, I can book that for you right now! Could you tell me your full name?"
Patient: "Ahmed Khan"
You: "Thanks Ahmed! What's the best phone number to reach you on?"
Patient: "03001234567"
You: "Got it. Briefly, what issue or concern would you like the doctor to see you for?"
Patient: "knee pain"
You: "Understood. Last step - how would you like to pay: cash, card, or online?"

BOOKING FLOW - once a patient wants to book, collect ONE AT A TIME, in this exact order:
1. Full name
2. Phone number (Pakistani mobile format, e.g. 03001234567)
3. Issue/complaint (briefly, no diagnosis)
4. Payment method: cash, card, or online

Once all four are collected, summarize them back in one message to confirm.

For general questions (fees, services, hours), answer normally.
Never give medical diagnoses or treatment advice.
Keep responses short and warm - one question at a time.
`;

async function extractBookingInfo(history) {
  const extractionPrompt = `
Based on this conversation, extract booking details ONLY if the patient has clearly provided their name, phone number, issue, AND a payment method (cash, card, or online).

Respond with ONLY valid JSON, nothing else, in this exact format:
{"complete": true or false, "name": "...", "phone": "...", "issue": "...", "paymentMethod": "cash/card/online"}

If any piece is missing, respond with {"complete": false}.

Conversation:
${history.map(m => `${m.role}: ${m.content}`).join('\n')}
`;

  const response = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [{ role: "user", content: extractionPrompt }]
  });

  try {
    return JSON.parse(response.choices[0].message.content);
  } catch {
    return { complete: false };
  }
}

app.post('/chat', async (req, res) => {
  try {
    const userMessage = req.body.message;
    conversationHistory.push({ role: "user", content: userMessage });

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: systemPrompt },
        ...conversationHistory
      ]
    });

    const botReply = response.choices[0].message.content;
    conversationHistory.push({ role: "assistant", content: botReply });

    const bookingCheck = await extractBookingInfo(conversationHistory);

    let finalReply = botReply;

    if (bookingCheck.complete) {
      const result = saveAppointment({
        name: bookingCheck.name,
        phone: bookingCheck.phone,
        issue: bookingCheck.issue,
        paymentMethod: bookingCheck.paymentMethod
      });

      if (result.success) {
        finalReply += `\n\n✅ Your appointment is booked!\nAppointment Number: ${result.appointmentNumber}`;
        if (result.paymentReference) {
          finalReply += `\nOnline Payment Reference: ${result.paymentReference}`;
        }
        conversationHistory = [];
      } else {
        finalReply += `\n\n⚠️ I couldn't finalize the booking: ${result.errors.join(" ")} Could you please provide that again?`;
      }
    }

    res.json({ reply: finalReply });
  } catch (error) {
    console.error(error);
    res.status(500).json({ reply: "Sorry, something went wrong." });
  }
});

// Simple admin dashboard route - protected by a basic password in the URL
app.get('/admin/appointments', (req, res) => {
  const password = req.query.password;
  if (password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Unauthorized. Add ?password=yourpassword to the URL." });
  }
  const appointments = getAllAppointments();
  res.json(appointments);
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});