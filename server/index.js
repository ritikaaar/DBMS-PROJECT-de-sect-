import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

mongoose.set('bufferCommands', false);
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// ─── MongoDB Connection ──────────────────────────────────────────────────────────
let mongoConnected = true; // Skip MongoDB for now, using MySQL instead
mongoose.connect(process.env.MONGODB_URI)
  .then(() => { 
    console.log('Mongoose connected to MongoDB Atlas');
  })
  .catch((err) => { console.warn('MongoDB Connection Warning: Using MySQL only', err.message); });


// ─── MySQL Connection & Setup ──────────────────────────────────────────────────
let db;
async function setupMySQL() {
  try {
    // Connect without DB selected to create it if it doesn't exist
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
    });
    
    // Create database if it doesn't already exist
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME || 'desect'}\`;`);
    await connection.end();

    // Create a connection pool to the actual database
    db = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'desect',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });

    console.log('MySQL connected and database selected');

    // Create Tables
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create Views for specific roles so they can be queried like tables
    await db.query(`CREATE OR REPLACE VIEW puc_officer AS SELECT * FROM users WHERE role = 'puc_officer'`);
    await db.query(`CREATE OR REPLACE VIEW patrol_officer AS SELECT * FROM users WHERE role = 'patrol_officer'`);

    await db.query(`
      CREATE TABLE IF NOT EXISTS vehicles (
        id VARCHAR(50) PRIMARY KEY,
        regNo VARCHAR(50) NOT NULL UNIQUE,
        ownerName VARCHAR(255) NOT NULL,
        ownerMobile VARCHAR(20) DEFAULT '',
        fuelType VARCHAR(50) NOT NULL,
        bsStage VARCHAR(50) NOT NULL,
        regDate VARCHAR(50) DEFAULT '',
        vehicleClass VARCHAR(50) DEFAULT 'LMV',
        engineNo VARCHAR(100) DEFAULT '',
        chassisNo VARCHAR(100) DEFAULT '',
        makerModel VARCHAR(255) NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS emission_tests (
        id VARCHAR(50) PRIMARY KEY,
        vehicleId VARCHAR(50) NOT NULL,
        stationId VARCHAR(50) DEFAULT 's1',
        co2Level FLOAT NOT NULL,
        pmLevel FLOAT NOT NULL,
        testDate VARCHAR(50) NOT NULL,
        expiryDate VARCHAR(50) NOT NULL,
        result VARCHAR(50) NOT NULL,
        testedBy VARCHAR(255) NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS compliance (
        id VARCHAR(50) PRIMARY KEY,
        vehicleId VARCHAR(50) NOT NULL UNIQUE,
        pucExpiryDate VARCHAR(50) DEFAULT '',
        isZteCompliant BOOLEAN DEFAULT false,
        status VARCHAR(50) DEFAULT 'Non-Compliant',
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS penalties (
        id VARCHAR(50) PRIMARY KEY,
        vehicleId VARCHAR(50) NOT NULL,
        violationType VARCHAR(255) NOT NULL,
        fineAmount FLOAT NOT NULL,
        paymentStatus VARCHAR(50) DEFAULT 'Pending',
        issuedDate VARCHAR(50) NOT NULL,
        issuedBy VARCHAR(255) NOT NULL,
        location VARCHAR(255) DEFAULT '',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('MySQL Tables are ready! Dual-write enabled.');
  } catch (err) {
    if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('\\n--------------------------------------------------------------');
      console.error('⚠️ MySQL ERROR: Access Denied for user "root".');
      console.error('Please update the "DB_PASSWORD" variable in your .env file!');
      console.error('--------------------------------------------------------------\\n');
    } else {
      console.error('MySQL Setup Error:', err.message);
    }
  }
}

setupMySQL();

// Helper function for MySQL Dual-Write (Fire and Forgot / Catch Error)
async function mysqlQuery(query, params) {
  if (!db) return;
  try {
    await db.execute(query, params);
  } catch (err) {
    console.error('MySQL Dual-Write Error:', err.message);
  }
}


// ─── Schemas & Models ──────────────────────────────────────────────────────────

const userSchema = new mongoose.Schema({
  name:      { type: String, required: true },
  email:     { type: String, required: true, unique: true },
  password:  { type: String, required: true },
  role:      { type: String, required: true, enum: ['user', 'puc_officer', 'patrol_officer'] },
  createdAt: { type: Date, default: Date.now },
});

const vehicleSchema = new mongoose.Schema({
  regNo:        { type: String, required: true, unique: true },
  ownerName:    { type: String, required: true },
  ownerMobile:  { type: String, default: '' },
  fuelType:     { type: String, enum: ['Petrol', 'Diesel', 'CNG', 'EV'], required: true },
  bsStage:      { type: String, enum: ['BS-IV', 'BS-VI'], required: true },
  regDate:      { type: String, default: '' },
  vehicleClass: { type: String, default: 'LMV' },
  engineNo:     { type: String, default: '' },
  chassisNo:    { type: String, default: '' },
  makerModel:   { type: String, required: true },
  createdAt:    { type: Date, default: Date.now },
});

const emissionTestSchema = new mongoose.Schema({
  vehicleId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
  stationId:  { type: String, default: 's1' },
  co2Level:   { type: Number, required: true },
  pmLevel:    { type: Number, required: true },
  testDate:   { type: String, required: true },
  expiryDate: { type: String, required: true },
  result:     { type: String, enum: ['Pass', 'Fail'], required: true },
  testedBy:   { type: String, required: true },
  createdAt:  { type: Date, default: Date.now },
});

const complianceSchema = new mongoose.Schema({
  vehicleId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true, unique: true },
  pucExpiryDate: { type: String, default: '' },
  isZteCompliant:{ type: Boolean, default: false },
  status:        { type: String, enum: ['Compliant', 'Non-Compliant', 'Expired'], default: 'Non-Compliant' },
  updatedAt:     { type: Date, default: Date.now },
});

const penaltySchema = new mongoose.Schema({
  vehicleId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
  violationType: { type: String, required: true },
  fineAmount:    { type: Number, required: true },
  paymentStatus: { type: String, enum: ['Pending', 'Paid'], default: 'Pending' },
  issuedDate:    { type: String, required: true },
  issuedBy:      { type: String, required: true },
  location:      { type: String, default: '' },
  createdAt:     { type: Date, default: Date.now },
});

const User       = mongoose.model('User', userSchema);
const Vehicle    = mongoose.model('Vehicle', vehicleSchema);
const EmissionTest = mongoose.model('EmissionTest', emissionTestSchema);
const Compliance = mongoose.model('Compliance', complianceSchema);
const Penalty    = mongoose.model('Penalty', penaltySchema);

// ─── Helper: format doc for frontend ───────────────────────────────────────────
const fmtVehicle = (v) => ({
  id: v._id.toString(), regNo: v.regNo, ownerName: v.ownerName,
  ownerMobile: v.ownerMobile, fuelType: v.fuelType, bsStage: v.bsStage,
  regDate: v.regDate, vehicleClass: v.vehicleClass, engineNo: v.engineNo,
  chassisNo: v.chassisNo, makerModel: v.makerModel,
});

const fmtTest = (t) => ({
  id: t._id.toString(), vehicleId: t.vehicleId.toString(),
  stationId: t.stationId, co2Level: t.co2Level, pmLevel: t.pmLevel,
  testDate: t.testDate, expiryDate: t.expiryDate, result: t.result, testedBy: t.testedBy,
});

const fmtCompliance = (c) => ({
  id: c._id.toString(), vehicleId: c.vehicleId.toString(),
  pucExpiryDate: c.pucExpiryDate, isZteCompliant: c.isZteCompliant, status: c.status,
});

// ─── Auth Endpoints ─────────────────────────────────────────────────────────────

app.post('/api/auth/signup', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    const { name, email, password, role } = req.body;
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'All fields required' });
    }
    
    // Check if email already exists
    const [existing] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
    if (existing.length > 0) return res.status(400).json({ error: 'Email already registered' });
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = Date.now().toString();
    
    await db.execute(
      'INSERT INTO users (id, name, email, password, role) VALUES (?, ?, ?, ?, ?)',
      [userId, name, email, hashedPassword, role]
    );

    res.status(201).json({ message: 'User registered successfully', userId });
  } catch (err) {
    console.error('Signup error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    const { username, password } = req.body;
    
    const [users] = await db.execute(
      'SELECT * FROM users WHERE email = ? OR name = ?',
      [username, username]
    );
    
    if (users.length === 0) return res.status(401).json({ error: 'Invalid credentials' });
    
    const user = users[0];
    const isMatched = await bcrypt.compare(password, user.password);
    if (!isMatched) return res.status(401).json({ error: 'Invalid credentials' });
    
    res.json({ 
      success: true, 
      user: { id: user.id, name: user.name, email: user.email, role: user.role } 
    });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Vehicle Endpoints ──────────────────────────────────────────────────────────

app.get('/api/vehicles', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    const [vehicles] = await db.execute('SELECT * FROM vehicles ORDER BY createdAt ASC');
    res.json(vehicles);
  } catch (err) {
    console.error('Get vehicles error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vehicles', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    const { regNo, ownerName, ownerMobile, fuelType, bsStage, regDate, vehicleClass, engineNo, chassisNo, makerModel } = req.body;
    
    const [existing] = await db.execute('SELECT * FROM vehicles WHERE regNo = ?', [regNo]);
    if (existing.length > 0) return res.status(400).json({ error: 'Registration number already exists' });
    
    const vehicleId = Date.now().toString();
    await db.execute(
      `INSERT INTO vehicles (id, regNo, ownerName, ownerMobile, fuelType, bsStage, regDate, vehicleClass, engineNo, chassisNo, makerModel) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [vehicleId, regNo, ownerName, ownerMobile || '', fuelType, bsStage, regDate || '', vehicleClass || 'LMV', engineNo || '', chassisNo || '', makerModel]
    );

    res.status(201).json({ id: vehicleId, regNo, ownerName, ownerMobile, fuelType, bsStage, regDate, vehicleClass, engineNo, chassisNo, makerModel });
  } catch (err) {
    console.error('Create vehicle error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Emission Test Endpoints ────────────────────────────────────────────────────

app.get('/api/emission-tests', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    const [tests] = await db.execute('SELECT * FROM emission_tests ORDER BY createdAt ASC');
    res.json(tests);
  } catch (err) {
    console.error('Get emission tests error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/emission-tests', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    const { vehicleId, stationId, co2Level, pmLevel, testDate, expiryDate, result, testedBy } = req.body;
    
    const testId = Date.now().toString();
    await db.execute(
      `INSERT INTO emission_tests (id, vehicleId, stationId, co2Level, pmLevel, testDate, expiryDate, result, testedBy) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [testId, vehicleId, stationId || 's1', co2Level, pmLevel, testDate, expiryDate, result, testedBy]
    );

    // Auto-update compliance
    const isPass = result === 'Pass';
    const [complianceExists] = await db.execute('SELECT * FROM compliance WHERE vehicleId = ?', [vehicleId]);
    
    if (complianceExists.length > 0) {
      await db.execute(
        `UPDATE compliance SET pucExpiryDate = ?, isZteCompliant = ?, status = ? WHERE vehicleId = ?`,
        [expiryDate, isPass ? 1 : 0, isPass ? 'Compliant' : 'Non-Compliant', vehicleId]
      );
    } else {
      const compId = Date.now().toString();
      await db.execute(
        `INSERT INTO compliance (id, vehicleId, pucExpiryDate, isZteCompliant, status) VALUES (?, ?, ?, ?, ?)`,
        [compId, vehicleId, expiryDate, isPass ? 1 : 0, isPass ? 'Compliant' : 'Non-Compliant']
      );
    }

    // Auto-issue penalty on fail
    if (!isPass) {
      const penaltyId = Date.now().toString();
      await db.execute(
        `INSERT INTO penalties (id, vehicleId, violationType, fineAmount, paymentStatus, issuedDate, issuedBy) 
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [penaltyId, vehicleId, 'Failed Emission Test', 5000, 'Pending', testDate, testedBy]
      );
    }

    res.status(201).json({ id: testId, vehicleId, stationId, co2Level, pmLevel, testDate, expiryDate, result, testedBy });
  } catch (err) {
    console.error('Create emission test error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Compliance Endpoints ───────────────────────────────────────────────────────

app.get('/api/compliance', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    const [records] = await db.execute('SELECT * FROM compliance ORDER BY updatedAt ASC');
    res.json(records);
  } catch (err) {
    console.error('Get compliance error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Penalty Endpoints ──────────────────────────────────────────────────────────

app.get('/api/penalties', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    const [penalties] = await db.execute('SELECT * FROM penalties ORDER BY createdAt ASC');
    res.json(penalties);
  } catch (err) {
    console.error('Get penalties error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/penalties', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    const { vehicleId, violationType, fineAmount, paymentStatus, issuedDate, issuedBy, location } = req.body;
    
    const penaltyId = Date.now().toString();
    await db.execute(
      `INSERT INTO penalties (id, vehicleId, violationType, fineAmount, paymentStatus, issuedDate, issuedBy, location) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [penaltyId, vehicleId, violationType, fineAmount, paymentStatus || 'Pending', issuedDate, issuedBy, location || '']
    );

    res.status(201).json({ id: penaltyId, vehicleId, violationType, fineAmount, paymentStatus, issuedDate, issuedBy, location });
  } catch (err) {
    console.error('Create penalty error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/penalties/:id/pay', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'Database not ready' });
    
    await db.execute('UPDATE penalties SET paymentStatus = ? WHERE id = ?', ['Paid', req.params.id]);
    
    const [penalty] = await db.execute('SELECT * FROM penalties WHERE id = ?', [req.params.id]);
    if (penalty.length === 0) return res.status(404).json({ error: 'Penalty not found' });
    
    res.json(penalty[0]);
  } catch (err) {
    console.error('Pay penalty error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;

// Start server - MySQL is ready, no need to wait for MongoDB
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
