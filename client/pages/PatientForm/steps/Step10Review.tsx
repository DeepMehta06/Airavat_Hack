import { Loader2, Edit2 } from 'lucide-react';
import type { Patient } from '@/types';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
  onGoToStep: (step: number) => void;
  onSubmit: () => void;
  saving: boolean;
}

function SectionCard({ title, step, onEdit, children }: { title: string; step: number; onEdit: (s: number) => void; children: React.ReactNode }) {
  return (
    <div className="bg-white/5 border border-white/8 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-white font-semibold text-sm">{title}</h3>
        <button type="button" onClick={() => onEdit(step)} className="flex items-center gap-1 text-emerald-400 text-xs hover:text-emerald-300">
          <Edit2 className="w-3 h-3" /> Edit
        </button>
      </div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string | number | boolean | null }) {
  if (value === undefined || value === null || value === '' || value === false) return null;
  return (
    <div className="flex justify-between text-xs">
      <span className="text-white/40">{label}</span>
      <span className="text-white/80 font-medium">{String(value)}</span>
    </div>
  );
}

function Tags({ items }: { items: string[] }) {
  if (!items.length) return <span className="text-white/30 text-xs">None</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {items.map(i => <span key={i} className="text-xs bg-emerald-600/20 text-emerald-300 px-2 py-0.5 rounded-full">{i}</span>)}
    </div>
  );
}

export default function Step10Review({ formData, onGoToStep, onSubmit, saving }: StepProps) {
  return (
    <div className="space-y-4">
      <p className="text-white/40 text-sm">Review all entered information before submitting.</p>

      <SectionCard title="Personal Details" step={0} onEdit={onGoToStep}>
        <Row label="Full Name" value={formData.fullName} />
        <Row label="DOB / Age" value={formData.dob ?? (formData.ageYears ? `${formData.ageYears}y ${formData.ageMonths ?? 0}m` : undefined)} />
        <Row label="Gender" value={formData.gender} />
        <Row label="Marital Status" value={formData.maritalStatus} />
        <Row label="Phone" value={formData.phone} />
      </SectionCard>

      <SectionCard title="Location" step={1} onEdit={onGoToStep}>
        <Row label="Village" value={formData.village} />
        <Row label="District" value={formData.district} />
        <Row label="State" value={formData.state} />
        <Row label="PIN" value={formData.pinCode} />
      </SectionCard>

      <SectionCard title="Physical & Vitals" step={2} onEdit={onGoToStep}>
        <Row label="Height" value={formData.heightCm ? `${formData.heightCm} cm` : undefined} />
        <Row label="Weight" value={formData.weightKg ? `${formData.weightKg} kg` : undefined} />
        <Row label="BMI" value={formData.bmi} />
        <Row label="Blood Group" value={formData.bloodGroup} />
        <Row label="BP" value={formData.bpSystolic ? `${formData.bpSystolic}/${formData.bpDiastolic} mmHg` : undefined} />
        <Row label="SpO2" value={formData.spo2Percent ? `${formData.spo2Percent}%` : undefined} />
        <Row label="Hemoglobin" value={formData.hemoglobinGpdl ? `${formData.hemoglobinGpdl} g/dL` : undefined} />
      </SectionCard>

      <SectionCard title="Chief Complaints" step={4} onEdit={onGoToStep}>
        <Tags items={formData.chiefComplaints ?? []} />
      </SectionCard>

      <SectionCard title="Chronic Conditions & Allergies" step={5} onEdit={onGoToStep}>
        <div className="text-xs text-white/40 mb-1">Conditions:</div>
        <Tags items={formData.chronicConditions ?? []} />
        <div className="text-xs text-white/40 mb-1 mt-2">Allergies:</div>
        <Tags items={formData.knownAllergies ?? []} />
      </SectionCard>

      {(formData.pesticideExposure || formData.agriculturalWorker) && (
        <SectionCard title="Occupational" step={7} onEdit={onGoToStep}>
          <Row label="Agricultural Worker" value={formData.agriculturalWorker ? 'Yes' : 'No'} />
          <Row label="Pesticide Exposure" value={formData.pesticideExposure ? 'Yes' : 'No'} />
          {formData.chemicalExposure && <Row label="Chemicals" value={formData.chemicalExposure} />}
        </SectionCard>
      )}

      {formData.gender === 'female' && (
        <SectionCard title="Reproductive Health" step={8} onEdit={onGoToStep}>
          <Row label="Pregnant" value={formData.isPregnant ? `Yes — ${formData.pregnancyWeeks ?? '?'} weeks` : 'No'} />
          <Row label="Gravida" value={formData.gravida} />
          <Row label="Parity" value={formData.parity} />
        </SectionCard>
      )}

      {/* Special flags */}
      <div className="flex flex-wrap gap-2">
        {formData.isPregnant && <span className="px-3 py-1.5 bg-purple-500/20 border border-purple-500/30 text-purple-300 text-xs font-bold rounded-full">🤰 PREGNANT</span>}
        {formData.tbPatient && <span className="px-3 py-1.5 bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold rounded-full">🫁 TB PATIENT</span>}
        {formData.diabetic && <span className="px-3 py-1.5 bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-bold rounded-full">🩸 DIABETIC</span>}
        {formData.hypertensive && <span className="px-3 py-1.5 bg-orange-500/20 border border-orange-500/30 text-orange-300 text-xs font-bold rounded-full">⬆️ HTN</span>}
        {formData.pesticideExposure && <span className="px-3 py-1.5 bg-yellow-500/20 border border-yellow-500/30 text-yellow-300 text-xs font-bold rounded-full">☠️ PESTICIDE</span>}
      </div>

      {/* Submit */}
      <button
        type="button"
        onClick={onSubmit}
        disabled={saving || !formData.fullName}
        className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm mt-4"
      >
        {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</> : '✔ Save & Register Patient'}
      </button>
    </div>
  );
}
