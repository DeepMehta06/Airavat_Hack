# Aarogya Sampark - Complete Page Inventory

**Project**: Aarogya Sampark (Health Connection)  
**Total Pages**: 16 Core Pages + 5 Modal/Component Overlays  
**Status**: Ready for Stitch Design Generation

---

## 🎯 PAGE STRUCTURE BY CATEGORY

### **TIER 1: PUBLIC PAGES (No Authentication Required)**

#### 1. **Landing Page** ✅ READY
- **File**: `stitch/landing_page_pro_edition_balanced_opacity/code.html`
- **URL**: `/`
- **Purpose**: Marketing/welcome page for unauthenticated users
- **Key Sections**:
  - Hero section with project name & value proposition
  - Features overview (3-4 cards: Offline, Secure, AI-Powered, Accessible)
  - How it works (step-by-step guide)
  - Call-to-action buttons (Sign In / Get Started)
  - Footer with links (About, Contact, Privacy)
- **User Journey**: Primary landing → [Sign In] → Login page
- **Design Notes**: 
  - Real ASHA worker hero image (1920x600px)
  - Bento grid layout for features
  - Green + rust accent colors
  - Mobile-responsive (320px→1280px)

---

### **TIER 2: AUTHENTICATION PAGES (Public + Conditional)**

#### 2. **Login Page** ❌ NEEDS DESIGN
- **File**: `stitch/login/code.html`
- **URL**: `/login`
- **Purpose**: Phone + OTP authentication
- **Key Elements**:
  - Logo/branding (Aarogya Sampark)
  - Phone number input (+91 format)
  - OTP input (6 digits, auto-focus)
  - Primary button: "Sign In"
  - Secondary button: "Don't have account? Register"
  - Optional: Biometric login (fingerprint icon)
  - Error states & validation messages
- **User Flow**: 
  1. Enter phone number
  2. Click "Send OTP"
  3. Receive SMS with OTP (Twilio integration)
  4. Enter 6-digit code
  5. Click "Sign In" → Redirect to `/onboarding` or `/dashboard`
- **Design Notes**:
  - Centered form (90% width mobile, 400px desktop max)
  - Light green header bar with logo
  - Touch-friendly inputs (44px height)
  - Focus states should show green border (#1F6B4A)

#### 3. **Register Page** ❌ NEEDS DESIGN
- **File**: `stitch/register/code.html`
- **URL**: `/register`
- **Purpose**: New CHW registration
- **Key Elements**:
  - Step indicator (3 steps: Phone, Profile, Verification)
  - Step 1: Phone number + verification
  - Step 2: Profile form (Name, Email, Region, Facility)
  - Step 3: Terms acceptance + final confirmation
  - Next/Back buttons for step navigation
  - Progress bar showing completion
- **User Flow**: Register → Phone verification → Profile setup → Complete
- **Design Notes**:
  - Multi-step form with progress indicator
  - Similar styling to Login page
  - Validation on each field
  - Success screen after completion

---

### **TIER 3: ONBOARDING & SETUP (After First Login)**

#### 4. **Onboarding Page** ❌ NEEDS DESIGN
- **File**: `stitch/onboarding/code.html`
- **URL**: `/onboarding`
- **Purpose**: CHW profile setup + training
- **Key Sections**:
  - Welcome message
  - Video/carousel (how to use the app)
  - CHW profile form fields:
    - Full name
    - Facility name
    - Region/district
    - Phone number (pre-filled)
    - Years of experience
  - Training checklist:
    - Understand offline functionality
    - Learn how to use Maternal analysis
    - Learn TB adherence tracking
    - Pesticide exposure assessment
  - "Start Using App" button
- **User Flow**: Login → Onboarding → Dashboard
- **Design Notes**:
  - Warm, welcoming tone
  - Illustrations for tutorial sections
  - Carousel/tab navigation between sections
  - Progress indicator (Step 1 of 3 type)

---

### **TIER 4: MAIN DASHBOARD & NAVIGATION**

#### 5. **Dashboard (Home)** ✅ READY
- **File**: `stitch/dashboard_pro_edition/code.html`
- **URL**: `/dashboard` or `/` (after auth)
- **Purpose**: Main hub after login
- **Key Components** (Bento Grid 6 cards):
  - **Card 1 (Large, 2 cols)**: Welcome card with CHW name, patient count, alerts
    - Image of ASHA worker
    - Quick stats: "12 Patients | 3 Alerts"
    - Button: "Start New Analysis"
  - **Card 2 (Small)**: Maternal Health
    - Icon + title
    - "8 Active Cases"
    - Progress bar: 6/8 monitored (75%)
    - Button: "Analyze"
  - **Card 3 (Small)**: TB Adherence
    - Icon + title
    - "4 Active Cases"
    - Progress bar: 3/4 compliant (75%)
    - Button: "Analyze"
  - **Card 4 (Small)**: Pesticide Exposure
    - Icon + title
    - "2 At Risk"
    - Status indicator (yellow/orange)
    - Button: "Analyze"
  - **Card 5 (Large, 2 cols)**: Quick Actions (4-grid)
    - Add Patient
    - View Reports
    - Check Alerts
    - Settings
  - **Card 6 (Full width)**: Offline Status
    - Green/Red indicator
    - "Connected - All data synced"
    - Last sync timestamp
    - Alternative: "Offline Mode - Changes will sync when online"
- **Navigation**: Top header + bottom nav (mobile)
- **Design Notes**:
  - Real healthcare facility image (if available)
  - Responsive grid (1 col mobile, 2 col tablet, 3 col desktop)
  - Shadow effects on cards
  - Hover state animations

---

### **TIER 5: ANALYSIS PAGES (Decision Support)**

#### 6. **Maternal Health Analysis** ✅ READY
- **File**: `stitch/maternal_health_mobile_optimized/code.html`
- **URL**: `/analysis/maternal`
- **Purpose**: Assess maternal hemorrhage risk
- **Key Sections**:
  - **Header**: Back button + "Maternal Health Analysis"
  - **Input Section** (can collapse on mobile):
    - Grid (1 col mobile, 2 col desktop)
    - Patient info fields:
      - Age (18-50)
      - Parity (0-10)
      - Previous hemorrhage (Yes/No toggle)
      - Current hemoglobin (g/dL) input
      - Systolic BP (mmHg)
      - Diastolic BP (mmHg)
      - Pregnancy weeks
      - Vaginal bleeding (Yes/No)
    - Button: "Analyze Risk"
  - **Results Section** (appears after analysis):
    - Card 1: Risk Level badge
      - Large badge: HIGH / MEDIUM / LOW (color-coded)
      - Confidence score (%)
      - Risk score bar (0-100 gradient)
      - Immediate action required: YES/NO
      - Escalation: Hospital / Clinic / Home
    - Card 2: Clinical Reasoning (expandable)
      - Bullet points explaining why
      - Major/Contributing/Minor factors
    - Card 3: Recommendations (checkboxes)
      - Actionable tasks for CHW
      - Pre-filled recommendations
    - Button: "Save Assessment"
- **User Flow**: Dashboard [Analyze] → Input data → View results → Save
- **Design Notes**:
  - Mobile-optimized input fields
  - Large, readable risk badges
  - Smooth expand/collapse animations
  - Input validation inline

#### 7. **TB Adherence Analysis** ❌ NEEDS DESIGN
- **File**: `stitch/tb_adherence/code.html`
- **URL**: `/analysis/tb`
- **Purpose**: Monitor TB treatment adherence & relapse risk
- **Key Sections**:
  - **Header**: Back button + "TB Adherence Monitoring"
  - **Input Section**:
    - Months on treatment (0-24) slider
    - Doses missed (0-30)
    - Days since last dose
    - Cough frequency (dropdown: None/Mild/Moderate/Severe)
    - Appetite loss (Yes/No toggle)
    - Weight change (kg)
    - Estimated adherence rate (%)
    - Button: "Analyze Adherence"
  - **Results Section**:
    - Card 1: Adherence Score
      - Large score (0-100)
      - Risk level (COMPLIANT / AT RISK / HIGH RISK)
      - Relapse probability (%)
    - Card 2: Adherence Indicators (checklist)
      - Checked items: ✓ Taking regularly, ✓ No side effects
      - Unchecked: ☐ Following schedule, ☐ Weight improving
    - Card 3: Action Plan
      - Next counseling session date
      - Medication refill due date
      - Follow-up test info (sputum smear)
    - Button: "Save Assessment"
- **Design Notes**:
  - Similar layout to Maternal but with progress/adherence focus
  - Use checkmarks for positive indicators
  - Color-code risk levels (green/yellow/red)

#### 8. **Pesticide Exposure Analysis** ❌ NEEDS DESIGN
- **File**: `stitch/pesticide_exposure/code.html`
- **URL**: `/analysis/pesticide`
- **Purpose**: Assess pesticide poisoning risk
- **Key Sections**:
  - **Header**: Back button + "Pesticide Exposure Assessment"
  - **Input Section**:
    - Type of pesticide (dropdown/search)
    - Frequency (Daily/Weekly/Monthly/Rare)
    - Duration of exposure (years slider)
    - Protective equipment (Yes/No)
    - Route of exposure (Skin/Inhalation/Ingestion/Multiple-choice)
    - Symptoms present (multi-select checklist)
    - Last exposure (hours/days ago)
    - Button: "Assess Risk"
  - **Results Section**:
    - Card 1: Poisoning Risk
      - Classification: LOW / MODERATE / HIGH
      - Pesticide class identified
      - Probability (%)
      - Immediate action needed: YES/NO
    - Card 2: Symptoms to Monitor (checklist)
      - Detected symptoms marked ✓
      - Missing symptoms shown ✗
      - "Report immediately if symptoms develop"
    - Card 3: Safety Recommendations
      - Recommended actions (checkboxes)
      - Exposure avoidance period
      - PPE recommendations
      - When to seek clinic visit
    - Button: "Save Assessment"
- **Design Notes**:
  - Warning tone for high-risk exposures
  - Clear symptom checklist with descriptions
  - Safety badge with icon

---

### **TIER 6: PATIENT & DATA MANAGEMENT**

#### 9. **Patient Management Page** ❌ NEEDS DESIGN
- **File**: `stitch/patient_management/code.html`
- **URL**: `/patients`
- **Purpose**: View, search, and manage CHW's patient list
- **Key Components**:
  - **Header Bar**: 
    - Search field (search by name/ID)
    - Filter button (by status, age, region)
    - Add Patient button (+ icon)
  - **Patient List** (card-based on desktop, list on mobile):
    - Per patient card:
      - Name + ID
      - Age + Gender
      - Last analysis date
      - Status indicators (Maternal: 3 cases, TB: 1 case, Pesticide: Last checked 5d ago)
      - 3-dot menu (View / Edit / Archive)
    - Responsive: 1 column mobile, 2-3 columns tablet/desktop
  - **Empty State**: If no patients, show "Add your first patient" with CTA
  - **Pagination/Scroll**: Load more or pagination
- **User Flow**: Dashboard → Patients → Click patient → View history
- **Design Notes**:
  - Search with real-time filtering
  - Patient status color coding
  - Hover effects on cards
  - Swipe actions on mobile (delete/archive)

#### 10. **Patient Detail View** ❌ NEEDS DESIGN
- **File**: `stitch/patient_detail/code.html`
- **URL**: `/patient/:id`
- **Purpose**: View individual patient profile & history
- **Key Sections**:
  - **Header**: Back button + Patient name + Edit icon
  - **Patient Info Card**:
    - Photo (if exists) or avatar
    - Name, ID, Age, Gender, Phone
    - Facility, Region
    - Registration date
  - **Medical History Timeline**:
    - Maternal assessments (chronological)
    - TB adherence checks
    - Pesticide exposure assessments
    - Each with: Date, Type, Result (Risk level), Action taken
  - **Quick Stats**:
    - Total assessments: X
    - High-risk assessments: Y
    - Last assessment date: Z
  - **Buttons**:
    - New Assessment
    - Edit Patient
    - View Full History
- **Design Notes**:
  - Timeline/vertical card design
  - Color-coded result badges
  - Expandable cards for more details

#### 11. **History & Reports Page** ❌ NEEDS DESIGN
- **File**: `stitch/history_reports/code.html`
- **URL**: `/history`
- **Purpose**: View all assessments with filtering & export
- **Key Components**:
  - **Filters Bar**:
    - Date range picker (From / To)
    - Type filter (Maternal / TB / Pesticide / All)
    - Patient filter (dropdown)
    - Risk level filter (High / Medium / Low / All)
    - Button: Apply / Reset filters
  - **Results Table** (desktop) / **Card List** (mobile):
    - Columns: Date | Patient | Type | Risk | Status | Action
    - Sortable by: Date, Risk level, Type
    - Per row actions: View, Edit, Delete, Export
  - **Pagination/Scroll**: Show 10-20 per page
  - **Export Section**:
    - Export as CSV button
    - Export as PDF button
    - Date range dropdown
- **User Flow**: Dashboard → History → Filter/Search → Click to view → Export
- **Design Notes**:
  - Responsive table (horizontal scroll on mobile)
  - Color-coded risk levels
  - Hover/active states for rows
  - Loading state for exports

---

### **TIER 7: SETTINGS & USER PROFILE**

#### 12. **Settings Page** ❌ NEEDS DESIGN
- **File**: `stitch/settings/code.html`
- **URL**: `/settings`
- **Purpose**: App configuration & preferences
- **Key Sections**:
  - **Profile Section**:
    - Profile photo (avatar)
    - Full name (editable)
    - Phone number (read-only or editable)
    - Facility name
    - Region/district
    - Button: Edit Profile
  - **App Preferences**:
    - Language toggle (English / Hindi / future: Tamil, Marathi)
    - Dark mode toggle
    - Notification settings (checkboxes):
      - ☑ High-risk alerts
      - ☑ Sync reminders
      - ☐ Weekly reports
      - ☑ Offline mode notifications
  - **Data & Privacy**:
    - Data encryption status (Green badge: "Enabled")
    - Last backup date
    - Button: Manual Backup
    - Button: View Privacy Policy
    - Button: View Terms of Service
  - **Offline Data**:
    - Cache size indicator (MB used / available)
    - Button: Clear Cache
    - Sync status indicator
    - Last sync: 2 minutes ago
  - **Security**:
    - Biometric authentication toggle
    - Session timeout (dropdown: 15min / 30min / 1hr)
    - Button: Change Password / PIN
  - **Danger Zone**:
    - Button: Logout
    - Button: Reset All Data (confirmation modal)
  - **App Info**:
    - Version number
    - Device info (OS, device name)
    - Contact support link
- **Design Notes**:
  - Toggle switches for all boolean settings
  - Grouped sections with dividers
  - Confirmation dialogs for destructive actions

#### 13. **Profile Edit Page** ❌ NEEDS DESIGN
- **File**: `stitch/profile_edit/code.html`
- **URL**: `/settings/profile`
- **Purpose**: Edit CHW profile information
- **Key Elements**:
  - Photo upload field
  - Form fields (editable):
    - Full name
    - Email
    - Facility name
    - Region dropdown
    - Years of experience
    - Specialization (optional)
  - Buttons: Save / Cancel
- **Design Notes**:
  - Form validation
  - Photo preview
  - Success message after save

---

### **TIER 8: ALERTS & NOTIFICATIONS**

#### 14. **Alerts Page** ❌ NEEDS DESIGN
- **File**: `stitch/alerts/code.html`
- **URL**: `/alerts`
- **Purpose**: Display high-risk alerts requiring immediate action
- **Key Components**:
  - **Filter Tabs**: All / Unread / High Risk / Urgent
  - **Alert List**:
    - Per alert card:
      - Risk badge (HIGH/MEDIUM/LOW)
      - Alert title ("High-risk maternal case")
      - Patient name + ID
      - Description (brief)
      - Time ago (e.g., "1 hour ago")
      - Action button: View / Dismiss
    - Visual priority (high-risk cards at top in red)
  - **Empty State**: "No alerts - All good!"
- **User Flow**: Dashboard → Alerts → Click alert → View patient/assessment
- **Design Notes**:
  - Red color for high-risk items
  - Animated pulse on critical alerts
  - Swipe-to-dismiss on mobile

---

### **TIER 9: HELP & SUPPORT**

#### 15. **Help & FAQs Page** ❌ NEEDS DESIGN
- **File**: `stitch/help_faqs/code.html`
- **URL**: `/help`
- **Purpose**: In-app help documentation & FAQs
- **Key Sections**:
  - **Search**: Find help by keyword
  - **FAQ Accordion** (expandable):
    - How to get started?
    - How do I add a new patient?
    - What does "high risk" mean?
    - How does offline mode work?
    - How is my data secure?
    - How do I reset the app?
    - (10-15 common questions)
  - **Video Tutorials** (if available):
    - How to use Maternal analysis (2min)
    - TB adherence tracking (1.5min)
    - Pesticide assessment (1.5min)
  - **Contact Support**:
    - Email link
    - Phone number
    - Support form
- **Design Notes**:
  - Accordion collapse/expand
  - Search with highlighting
  - Videos embedded (YouTube/local)

#### 16. **About Page** ❌ NEEDS DESIGN
- **File**: `stitch/about/code.html`
- **URL**: `/about`
- **Purpose**: Project overview & team info
- **Key Content**:
  - Project mission statement
  - Team/organization info
  - Acknowledgments/partners
  - Version info
  - License
  - Links: Privacy Policy, Terms of Service
- **Design Notes**:
  - Simple, informational layout
  - Team photos (if available)
  - Partner logos

---

## 📋 MODAL/OVERLAY COMPONENTS (Not full pages)

These are dialog/modal overlays (not separate routes):

#### **Modal 1: Confirmation Dialog** (Generic)
- Used for: Logout, Delete assessment, Reset data
- Elements: Icon + Title + Message + Buttons (Cancel / Confirm)

#### **Modal 2: Session Timeout Warning**
- Appears after 20 min of inactivity
- Elements: Timer countdown + "Keep Session Active" / "Logout" buttons
- Auto-redirect to login after timeout

#### **Modal 3: Offline Sync Status**
- Shows pending changes during offline mode
- Elements: List of unsaved items + Sync status + Manual sync button

#### **Modal 4: Data Export Dialog**
- Used for exporting reports
- Elements: File format selector, date range, preview, download button

#### **Modal 5: Image Upload/Camera**
- For patient photo or profile picture
- Elements: Camera button / Gallery button / Upload progress

---

## 📊 SUMMARY TABLE

| # | Page Name | File | URL | Status | Priority |
|---|-----------|------|-----|--------|----------|
| 1 | Landing Page | `landing_page_pro_edition_balanced_opacity/code.html` | `/` | ✅ Ready | P0 |
| 2 | Login | `login/code.html` | `/login` | ❌ Needs | P0 |
| 3 | Register | `register/code.html` | `/register` | ❌ Needs | P1 |
| 4 | Onboarding | `onboarding/code.html` | `/onboarding` | ❌ Needs | P0 |
| 5 | Dashboard | `dashboard_pro_edition/code.html` | `/dashboard` | ✅ Ready | P0 |
| 6 | Maternal Analysis | `maternal_health_mobile_optimized/code.html` | `/analysis/maternal` | ✅ Ready | P0 |
| 7 | TB Adherence | `tb_adherence/code.html` | `/analysis/tb` | ❌ Needs | P0 |
| 8 | Pesticide Exposure | `pesticide_exposure/code.html` | `/analysis/pesticide` | ❌ Needs | P0 |
| 9 | Patient Management | `patient_management/code.html` | `/patients` | ❌ Needs | P1 |
| 10 | Patient Detail | `patient_detail/code.html` | `/patient/:id` | ❌ Needs | P1 |
| 11 | History & Reports | `history_reports/code.html` | `/history` | ❌ Needs | P1 |
| 12 | Settings | `settings/code.html` | `/settings` | ❌ Needs | P1 |
| 13 | Profile Edit | `profile_edit/code.html` | `/settings/profile` | ❌ Needs | P2 |
| 14 | Alerts | `alerts/code.html` | `/alerts` | ❌ Needs | P1 |
| 15 | Help & FAQs | `help_faqs/code.html` | `/help` | ❌ Needs | P2 |
| 16 | About | `about/code.html` | `/about` | ❌ Needs | P2 |

---

## 🚀 PRIORITY ROADMAP

### **Phase 1 (P0 - Critical First):**
Pages to design & build immediately:
1. ✅ Landing Page (already have)
2. ✅ Dashboard (already have)
3. ✅ Maternal Analysis (already have)
4. ❌ Login Page → You design in Stitch
5. ❌ Onboarding Page → You design in Stitch
6. ❌ TB Adherence → You design in Stitch (can base on Maternal)
7. ❌ Pesticide Exposure → You design in Stitch (can base on Maternal)

### **Phase 2 (P1 - Important Next):**
1. Patient Management
2. Patient Detail
3. History & Reports
4. Settings
5. Alerts

### **Phase 3 (P2 - Nice to Have):**
1. Profile Edit (simplified, can be part of Settings)
2. Help & FAQs
3. About
4. Register (if needed early, else later)

---

## 📝 DESIGN HANDOFF TO STITCH

**For each page you design in Stitch, provide:**
1. HTML file: `/stitch/{page-name}/code.html`
2. Screenshot: `/stitch/{page-name}/screen.png`
3. Image assets used (link to sources)
4. Any custom fonts/icons referenced

**Design Guidelines (Reuse):**
- Color: Green #1F6B4A, Rust #8B4513, Neutrals
- Font: Inter (all weights)
- Icons: Material Symbols Outlined (24px default)
- Spacing: 8px base grid
- Responsive: Mobile (320px) → Tablet (600px) → Desktop (1024px+)
- No emojis, professional styling only
- Bento grid layouts where applicable

---

**Ready for you to start designing! Which pages from Phase 1 would you like to begin with?**
