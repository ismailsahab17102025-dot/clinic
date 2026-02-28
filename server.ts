import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("clinic.db");

// Initialize Database Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL,
    subscriptionPlan TEXT DEFAULT 'Free',
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    age INTEGER NOT NULL,
    gender TEXT NOT NULL,
    contact TEXT NOT NULL,
    createdBy INTEGER,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(createdBy) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER NOT NULL,
    doctorId INTEGER NOT NULL,
    date DATETIME NOT NULL,
    status TEXT DEFAULT 'pending',
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(patientId) REFERENCES patients(id),
    FOREIGN KEY(doctorId) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS prescriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER NOT NULL,
    doctorId INTEGER NOT NULL,
    medicines TEXT NOT NULL, -- JSON string
    instructions TEXT,
    notes TEXT,
    pdfUrl TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(patientId) REFERENCES patients(id),
    FOREIGN KEY(doctorId) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS diagnosis_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER NOT NULL,
    symptoms TEXT NOT NULL,
    aiResponse TEXT,
    riskLevel TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(patientId) REFERENCES patients(id)
  );
`);

async function startServer() {
  const app = express();
  app.use(express.json());

  const PORT = 3000;
  const JWT_SECRET = process.env.JWT_SECRET || "fallback_secret";

  // Auth Middleware
  const authenticateToken = (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: "Unauthorized" });

    jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
      if (err) return res.status(403).json({ error: "Forbidden" });
      req.user = user;
      next();
    });
  };

  // RBAC Middleware
  const authorizeRoles = (...roles: string[]) => {
    return (req: any, res: any, next: any) => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: "Access denied" });
      }
      next();
    };
  };

  // --- API Routes ---

  // Auth
  app.post("/api/auth/register", async (req, res) => {
    const { name, email, password, role } = req.body;
    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const stmt = db.prepare("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)");
      const info = stmt.run(name, email, hashedPassword, role);
      res.status(201).json({ id: info.lastInsertRowid, name, email, role });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body;
    const user: any = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const token = jwt.sign({ id: user.id, role: user.role, name: user.name, plan: user.subscriptionPlan }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, plan: user.subscriptionPlan } });
  });

  // Patients
  app.get("/api/patients", authenticateToken, (req, res) => {
    const patients = db.prepare("SELECT * FROM patients ORDER BY createdAt DESC").all();
    res.json(patients);
  });

  app.post("/api/patients", authenticateToken, authorizeRoles('Admin', 'Doctor', 'Receptionist'), (req: any, res: any) => {
    const { name, age, gender, contact } = req.body;
    
    // SaaS Limit Check
    if (req.user.plan === 'Free') {
      const count: any = db.prepare("SELECT COUNT(*) as count FROM patients").get();
      if (count.count >= 20) {
        return res.status(403).json({ error: "Patient limit reached for Free plan. Please upgrade to Pro." });
      }
    }

    const stmt = db.prepare("INSERT INTO patients (name, age, gender, contact, createdBy) VALUES (?, ?, ?, ?, ?)");
    const info = stmt.run(name, age, gender, contact, req.user.id);
    res.status(201).json({ id: info.lastInsertRowid, name, age, gender, contact });
  });

  app.get("/api/patients/:id", authenticateToken, (req, res) => {
    const patient = db.prepare("SELECT * FROM patients WHERE id = ?").get(req.params.id);
    if (!patient) return res.status(404).json({ error: "Patient not found" });
    
    const appointments = db.prepare("SELECT * FROM appointments WHERE patientId = ? ORDER BY date DESC").all(req.params.id);
    const prescriptions = db.prepare("SELECT * FROM prescriptions WHERE patientId = ? ORDER BY createdAt DESC").all(req.params.id);
    const logs = db.prepare("SELECT * FROM diagnosis_logs WHERE patientId = ? ORDER BY createdAt DESC").all(req.params.id);

    res.json({ ...patient, appointments, prescriptions, diagnosisLogs: logs });
  });

  // Appointments
  app.post("/api/appointments", authenticateToken, authorizeRoles('Admin', 'Receptionist', 'Doctor'), (req: any, res: any) => {
    const { patientId, doctorId, date } = req.body;
    
    // Check for double booking
    const existing = db.prepare("SELECT * FROM appointments WHERE doctorId = ? AND date = ?").get(doctorId, date);
    if (existing) return res.status(400).json({ error: "Doctor is already booked at this time." });

    const stmt = db.prepare("INSERT INTO appointments (patientId, doctorId, date) VALUES (?, ?, ?)");
    const info = stmt.run(patientId, doctorId, date);
    res.status(201).json({ id: info.lastInsertRowid, patientId, doctorId, date });
  });

  app.get("/api/appointments", authenticateToken, (req: any, res: any) => {
    let query = "SELECT a.*, p.name as patientName, u.name as doctorName FROM appointments a JOIN patients p ON a.patientId = p.id JOIN users u ON a.doctorId = u.id";
    if (req.user.role === 'Doctor') {
      query += " WHERE a.doctorId = ?";
      const appointments = db.prepare(query).all(req.user.id);
      return res.json(appointments);
    }
    const appointments = db.prepare(query).all();
    res.json(appointments);
  });

  app.patch("/api/appointments/:id", authenticateToken, (req, res) => {
    const { status } = req.body;
    db.prepare("UPDATE appointments SET status = ? WHERE id = ?").run(status, req.params.id);
    res.json({ success: true });
  });

  // AI Features
  app.post("/api/ai/symptom-checker", authenticateToken, authorizeRoles('Doctor', 'Admin'), async (req: any, res: any) => {
    const { symptoms, age, gender, patientId } = req.body;
    
    if (req.user.plan === 'Free') {
      return res.status(403).json({ error: "AI features are only available in Pro plan." });
    }

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const prompt = `As a medical assistant, analyze the following symptoms for a ${age} year old ${gender}: "${symptoms}". 
      Provide:
      1. Possible conditions (list)
      2. Risk level (Low, Medium, High)
      3. Suggested tests
      Return in JSON format with keys: conditions, riskLevel, suggestedTests.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: { responseMimeType: "application/json" }
      });

      const result = JSON.parse(response.text || "{}");
      
      // Store in logs
      db.prepare("INSERT INTO diagnosis_logs (patientId, symptoms, aiResponse, riskLevel) VALUES (?, ?, ?, ?)")
        .run(patientId, symptoms, JSON.stringify(result), result.riskLevel);

      res.json(result);
    } catch (error) {
      console.error("AI Error:", error);
      res.status(500).json({ error: "AI analysis failed. Please try again later." });
    }
  });

  app.post("/api/prescriptions", authenticateToken, authorizeRoles('Doctor', 'Admin'), async (req: any, res: any) => {
    const { patientId, medicines, instructions, notes, generateAiExplanation } = req.body;
    
    let aiExplanation = "";
    if (generateAiExplanation && req.user.plan === 'Pro') {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
        const prompt = `Explain these medicines to a patient in simple terms: ${JSON.stringify(medicines)}. 
        Include lifestyle advice and preventive guidance. Keep it concise and friendly.`;
        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: prompt
        });
        aiExplanation = response.text || "";
      } catch (e) {
        aiExplanation = "AI explanation unavailable.";
      }
    }

    const stmt = db.prepare("INSERT INTO prescriptions (patientId, doctorId, medicines, instructions, notes) VALUES (?, ?, ?, ?, ?)");
    const info = stmt.run(patientId, req.user.id, JSON.stringify(medicines), instructions, notes + (aiExplanation ? "\n\nAI Advice: " + aiExplanation : ""));
    
    res.status(201).json({ id: info.lastInsertRowid, aiExplanation });
  });

  // Analytics
  app.get("/api/analytics", authenticateToken, authorizeRoles('Admin', 'Doctor'), (req: any, res: any) => {
    if (req.user.plan === 'Free') {
      return res.status(403).json({ error: "Analytics are only available in Pro plan." });
    }

    const totalPatients = db.prepare("SELECT COUNT(*) as count FROM patients").get() as any;
    const totalDoctors = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'Doctor'").get() as any;
    const monthlyAppointments = db.prepare(`
      SELECT strftime('%Y-%m', date) as month, COUNT(*) as count 
      FROM appointments 
      GROUP BY month 
      ORDER BY month DESC 
      LIMIT 12
    `).all();

    res.json({
      totalPatients: totalPatients.count,
      totalDoctors: totalDoctors.count,
      monthlyAppointments,
      simulatedRevenue: totalPatients.count * 50 // Just a mock for the prompt's "simulated revenue"
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
