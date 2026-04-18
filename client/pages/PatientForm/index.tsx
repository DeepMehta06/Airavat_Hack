import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, Save } from 'lucide-react';
import { useAuth } from '@/services/auth.context';
import { getPatientById, savePatientOffline } from '@/services/idb';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import type { Gender, Patient } from '@/types';
import { useI18n } from '@/i18n';

type FormState = {
  fullName: string;
  ageYears: string;
  gender: Gender;
  phone: string;
  village: string;
  isPregnant: boolean;
  complaints: string;
  symptomDurationDays: string;
  notes: string;
};

const DEFAULT_FORM: FormState = {
  fullName: '',
  ageYears: '',
  gender: 'female',
  phone: '',
  village: '',
  isPregnant: false,
  complaints: '',
  symptomDurationDays: '',
  notes: '',
};

function complaintsToArray(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function PatientForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { profile } = useAuth();
  const { toast } = useToast();
  const { t } = useI18n();

  const isEditMode = Boolean(id);
  const [saving, setSaving] = useState(false);
  const [existingPatient, setExistingPatient] = useState<Patient | null>(null);
  const [formData, setFormData] = useState<FormState>(DEFAULT_FORM);

  useEffect(() => {
    if (!id) return;

    getPatientById(id).then((patient) => {
      if (!patient) {
        toast({ title: t('Patient not found'), variant: 'destructive' });
        navigate('/patients');
        return;
      }

      setExistingPatient(patient);
      setFormData({
        fullName: patient.fullName ?? '',
        ageYears: patient.ageYears ? String(patient.ageYears) : '',
        gender: patient.gender,
        phone: patient.phone ?? '',
        village: patient.village ?? '',
        isPregnant: patient.isPregnant,
        complaints: patient.chiefComplaints.join(', '),
        symptomDurationDays: patient.symptomDurationDays ? String(patient.symptomDurationDays) : '',
        notes: patient.ashaWorkerNotes ?? '',
      });
    });
  }, [id, navigate, t, toast]);

  const canSubmit = useMemo(() => {
    return formData.fullName.trim().length > 1;
  }, [formData.fullName]);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async () => {
    if (!canSubmit) {
      toast({ title: t('Name is required'), description: t('Please enter patient full name.'), variant: 'destructive' });
      return;
    }

    setSaving(true);

    const patientId = existingPatient?.id ?? crypto.randomUUID();
    const now = new Date().toISOString();

    const patient: Patient = {
      id: patientId,
      ashaWorkerId: existingPatient?.ashaWorkerId ?? profile?.id ?? 'unknown',
      fullName: formData.fullName.trim(),
      ageYears: formData.ageYears ? Number(formData.ageYears) : undefined,
      gender: formData.gender,
      phone: formData.phone || undefined,
      village: formData.village || undefined,
      bloodGroup: existingPatient?.bloodGroup ?? 'unknown',
      chiefComplaints: complaintsToArray(formData.complaints),
      symptomDurationDays: formData.symptomDurationDays ? Number(formData.symptomDurationDays) : undefined,
      currentMedications: existingPatient?.currentMedications ?? [],
      knownAllergies: existingPatient?.knownAllergies ?? [],
      chronicConditions: existingPatient?.chronicConditions ?? [],
      pastSurgeries: existingPatient?.pastSurgeries ?? [],
      pastHospitalizations: existingPatient?.pastHospitalizations ?? [],
      immunizationHistory: existingPatient?.immunizationHistory ?? {},
      familyHistory: existingPatient?.familyHistory ?? {},
      pesticideExposure: existingPatient?.pesticideExposure ?? false,
      agriculturalWorker: existingPatient?.agriculturalWorker ?? false,
      cropTypes: existingPatient?.cropTypes ?? [],
      tbPatient: existingPatient?.tbPatient ?? false,
      diabetic: existingPatient?.diabetic ?? false,
      hypertensive: existingPatient?.hypertensive ?? false,
      hasFootUlcer: existingPatient?.hasFootUlcer ?? false,
      isPregnant: formData.gender === 'female' ? formData.isPregnant : false,
      breastfeeding: existingPatient?.breastfeeding ?? false,
      registrationDate: existingPatient?.registrationDate ?? now,
      lastUpdated: now,
      ashaWorkerNotes: formData.notes || undefined,
      status: existingPatient?.status ?? 'active',
    };

    try {
      await savePatientOffline(patient);
      toast({
        title: isEditMode ? t('Patient updated') : t('Patient registered'),
        description: isEditMode ? t('Basic profile updated successfully.') : t('Basic profile saved successfully.'),
      });
      navigate(`/patient/${patient.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-4">
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={() => navigate(isEditMode && existingPatient ? `/patient/${existingPatient.id}` : '/patients')}
          className="h-10 w-10 rounded-xl border border-[#E0EBE6] bg-white flex items-center justify-center text-emerald-700 hover:bg-emerald-50"
          aria-label="Back"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="flex-1">
          <h1 className="text-xl md:text-2xl font-bold text-emerald-950">
            {isEditMode ? t('Edit Patient Profile') : t('New Patient Profile')}
          </h1>
          <p className="text-sm text-emerald-700/80">{t('Basic info only for faster registration.')}</p>
        </div>
      </div>

      <Card className="border-[#E0EBE6] bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-emerald-950 text-lg">{t('Patient Basic Information')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="fullName">{t('Full Name')}</Label>
              <Input
                id="fullName"
                value={formData.fullName}
                onChange={(e) => updateField('fullName', e.target.value)}
                placeholder={t('Enter patient full name')}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="ageYears">{t('Age (Years)')}</Label>
              <Input
                id="ageYears"
                type="number"
                min={0}
                value={formData.ageYears}
                onChange={(e) => updateField('ageYears', e.target.value)}
                placeholder="e.g. 34"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="gender">{t('Gender')}</Label>
              <select
                id="gender"
                title={t('Gender')}
                aria-label={t('Gender')}
                value={formData.gender}
                onChange={(e) => updateField('gender', e.target.value as Gender)}
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="female">{t('Female')}</option>
                <option value="male">{t('Male')}</option>
                <option value="other">{t('Other')}</option>
                <option value="prefer_not_to_say">{t('Prefer not to say')}</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">{t('Phone (Optional)')}</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder={t('e.g. 9876543210')}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="village">{t('Village (Optional)')}</Label>
              <Input
                id="village"
                value={formData.village}
                onChange={(e) => updateField('village', e.target.value)}
                placeholder={t('Village name')}
              />
            </div>
          </div>

          {formData.gender === 'female' && (
            <div className="flex items-center justify-between rounded-xl border border-[#E0EBE6] bg-emerald-50/40 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-emerald-900">{t('Pregnancy Status')}</p>
                <p className="text-xs text-emerald-700/80">{t('Mark if patient is currently pregnant.')}</p>
              </div>
              <Switch
                checked={formData.isPregnant}
                onCheckedChange={(value) => updateField('isPregnant', value)}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="complaints">{t('Primary Complaints')}</Label>
            <Input
              id="complaints"
              value={formData.complaints}
              onChange={(e) => updateField('complaints', e.target.value)}
              placeholder={t('e.g. fever, cough, dizziness')}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="symptomDurationDays">{t('Symptom Duration (Days)')}</Label>
            <Input
              id="symptomDurationDays"
              type="number"
              min={0}
              value={formData.symptomDurationDays}
              onChange={(e) => updateField('symptomDurationDays', e.target.value)}
              placeholder="e.g. 3"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">{t('Notes (Optional)')}</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => updateField('notes', e.target.value)}
              placeholder={t('Any additional observations')}
              className="min-h-[96px]"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
        <Button
          type="button"
          variant="outline"
          className="border-[#E0EBE6]"
          onClick={() => navigate(isEditMode && existingPatient ? `/patient/${existingPatient.id}` : '/patients')}
        >
          {t('Cancel')}
        </Button>
        <Button
          type="button"
          onClick={handleSubmit}
          disabled={saving || !canSubmit}
          className="bg-emerald-600 hover:bg-emerald-500 text-white"
        >
          <Save className="w-4 h-4 mr-2" />
          {saving ? t('Saving...') : isEditMode ? t('Update Profile') : t('Save Patient')}
        </Button>
      </div>
    </div>
  );
}
