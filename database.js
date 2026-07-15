const Database = require('better-sqlite3');
const db = new Database('hospital.db');

// PATIENTS TABLE — stores each unique patient once
db.exec(`
  CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone_number TEXT NOT NULL UNIQUE,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

// APPOINTMENTS TABLE — linked to a patient via patient_id
db.exec(`
  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_number TEXT UNIQUE NOT NULL,
    patient_id INTEGER NOT NULL,
    issue TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_reference TEXT,
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patient_id) REFERENCES patients(id)
  )
`);

function generateAppointmentNumber() {
  const random = Math.floor(100000 + Math.random() * 900000);
  return `ZOH-${random}`;
}

function generatePaymentReference() {
  const random = Math.floor(100000 + Math.random() * 900000);
  return `PAY-${random}`;
}

// Basic validation — keeps junk data out of the database
function validateBookingInput({ name, phone, issue, paymentMethod }) {
  const errors = [];

  if (!name || name.trim().length < 2) {
    errors.push("Name is missing or too short.");
  }

  const cleanedPhone = (phone || "").replace(/[\s-]/g, "");
  if (!/^(\+92|0)?3\d{9}$/.test(cleanedPhone)) {
    errors.push("Phone number doesn't look like a valid Pakistani mobile number.");
  }

  if (!issue || issue.trim().length < 2) {
    errors.push("Issue/complaint is missing.");
  }

  if (!["cash", "card", "online"].includes((paymentMethod || "").toLowerCase())) {
    errors.push("Payment method must be cash, card, or online.");
  }

  return { valid: errors.length === 0, errors };
}

// Finds an existing patient by phone, or creates a new one
function findOrCreatePatient(name, phone) {
  const cleanedPhone = phone.replace(/[\s-]/g, "");

  const existing = db.prepare(`SELECT * FROM patients WHERE phone_number = ?`).get(cleanedPhone);
  if (existing) return existing;

  const stmt = db.prepare(`INSERT INTO patients (full_name, phone_number) VALUES (?, ?)`);
  const result = stmt.run(name.trim(), cleanedPhone);

  return { id: result.lastInsertRowid, full_name: name.trim(), phone_number: cleanedPhone };
}

// Main function: validates, finds/creates patient, creates appointment
function saveAppointment({ name, phone, issue, paymentMethod }) {
  const validation = validateBookingInput({ name, phone, issue, paymentMethod });
  if (!validation.valid) {
    return { success: false, errors: validation.errors };
  }

  const patient = findOrCreatePatient(name, phone);
  const appointmentNumber = generateAppointmentNumber();
  const method = paymentMethod.toLowerCase();
  const paymentReference = method === "online" ? generatePaymentReference() : null;

  const stmt = db.prepare(`
    INSERT INTO appointments (appointment_number, patient_id, issue, payment_method, payment_reference)
    VALUES (?, ?, ?, ?, ?)
  `);
  stmt.run(appointmentNumber, patient.id, issue.trim(), method, paymentReference);

  return { success: true, appointmentNumber, paymentReference };
}

// Gets all appointments with patient info joined in — used for the admin dashboard
function getAllAppointments() {
  return db.prepare(`
    SELECT 
      appointments.appointment_number,
      patients.full_name,
      patients.phone_number,
      appointments.issue,
      appointments.payment_method,
      appointments.payment_reference,
      appointments.status,
      appointments.created_at
    FROM appointments
    JOIN patients ON appointments.patient_id = patients.id
    ORDER BY appointments.created_at DESC
  `).all();
}

module.exports = { saveAppointment, getAllAppointments };