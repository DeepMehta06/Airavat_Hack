CREATE TABLE IF NOT EXISTS asha_workers (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  phone         TEXT UNIQUE NOT NULL,
  village       TEXT,
  district      TEXT,
  state         TEXT,
  password_hash TEXT NOT NULL,
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS patients (
  id                      TEXT PRIMARY KEY,
  asha_worker_id          TEXT NOT NULL,
  full_name               TEXT NOT NULL,
  dob                     DATE,
  age_years               INTEGER,
  age_months              INTEGER,
  gender                  TEXT,
  marital_status          TEXT,
  aadhar_last4            TEXT,
  phone                   TEXT,
  photo_path              TEXT,
  village                 TEXT,
  gram_panchayat          TEXT,
  taluka                  TEXT,
  district                TEXT,
  state                   TEXT,
  pin_code                TEXT,
  height_cm               REAL,
  weight_kg               REAL,
  bmi                     REAL,
  blood_group             TEXT DEFAULT 'unknown',
  bp_systolic             INTEGER,
  bp_diastolic            INTEGER,
  heart_rate_bpm          INTEGER,
  spo2_percent            REAL,
  temperature_f           REAL,
  hemoglobin_gpdl         REAL,
  blood_sugar_fasting     REAL,
  blood_sugar_pp          REAL,
  occupation              TEXT,
  education_level         TEXT,
  income_monthly_inr      INTEGER,
  diet_type               TEXT,
  meals_per_day           INTEGER,
  water_source            TEXT,
  sanitation              TEXT,
  cooking_fuel            TEXT,
  tobacco_use             TEXT DEFAULT 'never',
  alcohol_use             TEXT DEFAULT 'never',
  physical_activity       TEXT DEFAULT 'light',
  sleep_hours             REAL,
  chief_complaints        TEXT DEFAULT '[]',
  symptom_duration_days   INTEGER,
  pain_score              INTEGER,
  current_medications     TEXT DEFAULT '[]',
  known_allergies         TEXT DEFAULT '[]',
  chronic_conditions      TEXT DEFAULT '[]',
  past_surgeries          TEXT DEFAULT '[]',
  past_hospitalizations   TEXT DEFAULT '[]',
  immunization_history    TEXT DEFAULT '{}',
  family_history          TEXT DEFAULT '{}',
  pesticide_exposure      INTEGER DEFAULT 0,
  chemical_exposure       TEXT,
  agricultural_worker     INTEGER DEFAULT 0,
  crop_types              TEXT DEFAULT '[]',
  tb_patient              INTEGER DEFAULT 0,
  tb_treatment_start      DATE,
  tb_regimen              TEXT,
  diabetic                INTEGER DEFAULT 0,
  hypertensive            INTEGER DEFAULT 0,
  has_foot_ulcer          INTEGER DEFAULT 0,
  malnutrition_grade      TEXT,
  anemia_level            TEXT,
  is_pregnant             INTEGER DEFAULT 0,
  pregnancy_weeks         INTEGER,
  lmp_date                DATE,
  parity                  INTEGER,
  gravida                 INTEGER,
  abortions               INTEGER,
  anc_visits              INTEGER,
  delivery_type           TEXT,
  breastfeeding           INTEGER DEFAULT 0,
  registration_date       DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_updated            DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_visit_date         DATETIME,
  asha_worker_notes       TEXT,
  status                  TEXT DEFAULT 'active',
  FOREIGN KEY (asha_worker_id) REFERENCES asha_workers(id)
);

CREATE TABLE IF NOT EXISTS vitals_history (
  id              TEXT PRIMARY KEY,
  patient_id      TEXT NOT NULL,
  recorded_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
  weight_kg       REAL,
  bp_sys          INTEGER,
  bp_dia          INTEGER,
  heart_rate      INTEGER,
  spo2            REAL,
  temperature_f   REAL,
  hemoglobin      REAL,
  blood_sugar_f   REAL,
  blood_sugar_pp  REAL,
  notes           TEXT,
  FOREIGN KEY (patient_id) REFERENCES patients(id)
);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id                  TEXT PRIMARY KEY,
  patient_id          TEXT NOT NULL,
  asha_worker_id      TEXT NOT NULL,
  started_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
  ended_at            DATETIME,
  summary             TEXT,
  report_path         TEXT,
  primary_concern     TEXT,
  risk_flags          TEXT DEFAULT '[]',
  overall_risk_level  TEXT DEFAULT 'low',
  FOREIGN KEY (patient_id) REFERENCES patients(id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id               TEXT PRIMARY KEY,
  session_id       TEXT NOT NULL,
  role             TEXT NOT NULL,
  content          TEXT,
  image_paths      TEXT DEFAULT '[]',
  audio_path       TEXT,
  transcript       TEXT,
  input_type       TEXT DEFAULT 'text',
  confidence_score REAL,
  risk_level       TEXT,
  checklist        TEXT DEFAULT '[]',
  created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES chat_sessions(id)
);

CREATE TABLE IF NOT EXISTS sync_queue (
  id                  TEXT PRIMARY KEY,
  operation           TEXT,
  table_name          TEXT,
  record_id           TEXT,
  payload             TEXT,
  created_offline_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  synced              INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS gossip_packets (
  packet_id    TEXT PRIMARY KEY,
  chw_id       TEXT NOT NULL,
  created_at   DATETIME NOT NULL,
  received_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  relay_by     TEXT,
  payload      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gossip_packets_created_at
  ON gossip_packets(created_at);

CREATE INDEX IF NOT EXISTS idx_gossip_packets_chw_id
  ON gossip_packets(chw_id);
