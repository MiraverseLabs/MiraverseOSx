import * as commsModule from './useCommsStore';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { generatePatientId, onFaithMedicalRegistered } from '../gameplay/OnboardingOrchestrator';
import {
  FAITH_DEPARTMENTS,
  FAITH_DOCTORS,
  FAITH_PHARMACY_CATALOG,
  INITIAL_TELEMETRY_HISTORY,
  type MedicalAppointment,
  type PrescriptionSupply,
  type TelemetryPoint,
  type WellnessCheckIn,
} from '../gameplay/Medical';

interface MedicalStoreState {
  patientId: string | null;
  intakeCompleted: boolean;
  speciesBiologyNote: string;
  appointments: MedicalAppointment[];
  prescriptions: PrescriptionSupply[];
  checkIns: WellnessCheckIn[];
  telemetryHistory: TelemetryPoint[];
  lastGroundingCycle: number | null;
  registerPatient: (input: { maid: string; displayName: string; speciesLabel?: string; personalEmail?: string }) => { ok: boolean; patientId: string; message: string };
  bookAppointment: (input: { doctorId: string; slot: string; reason: string }) => { ok: boolean; message: string; appointment?: MedicalAppointment };
  attendAppointment: (id: string, cycle?: number) => { ok: boolean; message: string; appointment?: MedicalAppointment };
  cancelAppointment: (id: string) => void;
  orderPharmacyItem: (productId: string, playerCredits: number) => { ok: boolean; cost: number; message: string };
  takeMedicationDose: (productId: string) => {
    ok: boolean;
    message: string;
    auraBoost?: number;
    staminaBoost?: number;
    clearsCondition?: string;
  };
  logWellnessCheckIn: (input: { mood: WellnessCheckIn['mood']; energy: number; note: string; cycle: number; aura: number; stamina: number; prism: number }) => WellnessCheckIn;
  completeGroundingExercise: (cycle: number) => { ok: boolean; message: string };
}

async function sendMedicalEmail(payload: { id: string; subject: string; body: string; sender?: string; senderAddress?: string }) {
  try {
    const { useCommsStore } = commsModule;
    const deliver = useCommsStore.getState()?.deliverInstitutionalEmail;
    if (typeof deliver !== 'function') return;
    deliver({
      id: payload.id,
      sender: payload.sender || 'Faith Medical Patient Portal',
      senderAddress: payload.senderAddress || 'intake@faithmed.aure',
      recipientAddress: 'citizen@auremail.aure',
      faction: 'Faith Medical Group',
      subject: payload.subject,
      body: payload.body,
      time: 'Just now',
      read: false,
      folder: 'inbox',
      accountType: 'institutional',
      category: 'institution',
      institutionalSeal: 'FAITH-MED-CLINICAL',
      attachment: null,
    });
  } catch {
    // Non-browser test environments may not mount useCommsStore.
  }
}

export const useMedicalStore = create<MedicalStoreState>()(
  persist(
    (set, get) => ({
      patientId: null,
      intakeCompleted: false,
      speciesBiologyNote: '',
      appointments: [],
      prescriptions: [
        {
          productId: 'rx-aura-tonic',
          name: 'Aura Stabilizer Tonic',
          dosesRemaining: 2,
          lastFilledAt: 'Cycle 28',
          auraBoost: 18,
          staminaBoost: 8,
        },
      ],
      checkIns: [],
      telemetryHistory: INITIAL_TELEMETRY_HISTORY,
      lastGroundingCycle: null,

      registerPatient: ({ maid, displayName, speciesLabel, personalEmail }) => {
        const existing = get().patientId;
        if (existing && get().intakeCompleted) {
          return { ok: true, patientId: existing, message: `Already registered with Faith Medical (Patient ID: ${existing}).` };
        }
        const patientId = existing || generatePatientId(maid);
        const bioNote = speciesLabel ? `Species & Resonance Baseline: ${speciesLabel}` : 'Standard Meridion physiology';
        set({ patientId, intakeCompleted: true, speciesBiologyNote: bioNote });
        onFaithMedicalRegistered({ maid, patientId, displayName, speciesLabel, personalEmail });
        return {
          ok: true,
          patientId,
          message: `Registered with Faith Medical Group! Persistent Patient ID: ${patientId}. You may now schedule your required initial baseline appointment.`,
        };
      },

      bookAppointment: ({ doctorId, slot, reason }) => {
        const doctor = FAITH_DOCTORS.find(d => d.id === doctorId);
        if (!doctor) return { ok: false, message: 'Select a Faith Medical clinician.' };
        if (!slot.trim() || !reason.trim()) return { ok: false, message: 'Choose a time slot and enter a visit reason.' };
        const dept = FAITH_DEPARTMENTS.find(d => d.id === doctor.departmentId);
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const appointment: MedicalAppointment = {
          id: `APT-${Math.floor(1000 + Math.random() * 9000)}`,
          doctorId: doctor.id,
          doctorName: doctor.name,
          department: dept?.name || doctor.specialty,
          slot: slot.trim(),
          reason: reason.trim(),
          status: 'scheduled',
          bookedAt: `Today · ${now}`,
        };
        set(s => ({ appointments: [appointment, ...s.appointments] }));
        void sendMedicalEmail({
          id: `MED-APT-${appointment.id}`,
          subject: `Appointment Confirmed: ${doctor.name} (${appointment.slot})`,
          body: `Your civic healthcare appointment with Faith Medical Group is confirmed (covered at 0 ₡ under MAID Civic Care).\n\n• Confirmation ID: ${appointment.id}\n• Clinician: ${doctor.name} (${doctor.title})\n• Location: ${doctor.location}\n• Time Slot: ${appointment.slot}\n• Visit Reason: ${appointment.reason}\n\nYou can review your visit details anytime at https://faithmed.aure/patient-portal or in your VITALS app.`,
        });
        return {
          ok: true,
          message: `Appointment ${appointment.id} confirmed with ${doctor.name} (${appointment.slot}). Confirmation emailed to AureMail.`,
          appointment,
        };
      },

      attendAppointment: (id, cycle = 1) => {
        const target = get().appointments.find(a => a.id === id);
        if (!target) return { ok: false, message: 'Appointment not found.' };
        if (target.status === 'completed') return { ok: true, message: `Visit ${target.id} was already attended.`, appointment: target };
        if (target.status === 'cancelled') return { ok: false, message: 'Cancelled visits cannot be attended. Book a new appointment.' };
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const completed: MedicalAppointment = { ...target, status: 'completed' };
        set(s => ({
          appointments: s.appointments.map(a => (a.id === id ? completed : a)),
          checkIns: [
            {
              id: `chk-visit-${target.id}`,
              at: `Cycle ${cycle} · ${now}`,
              cycle,
              mood: 'Balanced' as const,
              energy: 92,
              note: `Attended Faith Medical visit ${target.id} with ${target.doctorName} (${target.department}).`,
            },
            ...s.checkIns,
          ].slice(0, 30),
        }));
        void sendMedicalEmail({
          id: `MED-VISIT-${target.id}`,
          subject: `Visit Completed: ${target.doctorName} (${target.id})`,
          body: `Thank you for attending your visit at Faith Medical Group.\n\n• Visit ID: ${target.id}\n• Clinician: ${target.doctorName} (${target.department})\n• Completed: Cycle ${cycle} · ${now}\n• Summary: Baseline intake and bio-aura evaluation recorded on your patient chart.\n\nReview your updated records anytime in Faith Medical Patient Portal or VITALS.`,
        });
        return {
          ok: true,
          message: `Attended visit ${target.id} with ${target.doctorName}. Intake summary recorded and sent to AureMail.`,
          appointment: completed,
        };
      },

      cancelAppointment: id =>
        set(s => ({
          appointments: s.appointments.map(a => (a.id === id ? { ...a, status: 'cancelled' } : a)),
        })),

      orderPharmacyItem: (productId, playerCredits) => {
        const product = FAITH_PHARMACY_CATALOG.find(p => p.id === productId);
        if (!product) return { ok: false, cost: 0, message: 'Pharmacy item not found.' };
        if (playerCredits < product.cost) {
          return { ok: false, cost: 0, message: `Insufficient Credits (${product.cost} ₡ required, ${playerCredits} ₡ available).` };
        }
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        set(s => {
          const existing = s.prescriptions.find(p => p.productId === product.id);
          if (existing) {
            return {
              prescriptions: s.prescriptions.map(p =>
                p.productId === product.id
                  ? { ...p, dosesRemaining: p.dosesRemaining + product.doses, lastFilledAt: `Today · ${now}` }
                  : p,
              ),
            };
          }
          return {
            prescriptions: [
              {
                productId: product.id,
                name: product.name,
                dosesRemaining: product.doses,
                lastFilledAt: `Today · ${now}`,
                clearsCondition: product.clearsCondition,
                auraBoost: product.auraBoost,
                staminaBoost: product.staminaBoost,
              },
              ...s.prescriptions,
            ],
          };
        });

        // Dispatch physical pharmacy parcel to Suite 4B via Meridion Post (which also emails a receipt to AureMail!)
        void import('./usePostalStore')
          .then(({ usePostalStore }) => {
            usePostalStore.getState().enqueueIncomingDelivery({
              id: `POST-RX-${product.id}-${Date.now()}`,
              kind: 'parcel',
              carrier: 'Meridion Post',
              senderName: 'Faith Compounding Pharmacy',
              senderAddress: '88 Lantern Boulevard, Sector 2, Aureline, Orynvell OR-2088, Meridion',
              title: `Faith Pharmacy Order: ${product.name} (${product.doses} doses)`,
              description: `${product.description} Doses are synced to your VITALS medication tracker.`,
              rewards: { xp: 10, itemName: `${product.name} (Pharmacy Pack)` },
              status: 'delivered',
            });
          })
          .catch(() => {});

        return {
          ok: true,
          cost: product.cost,
          message: `Filled ${product.name} (+${product.doses} doses added to VITALS · ${product.cost} ₡). Physical pack delivered via Meridion Post.`,
        };
      },

      takeMedicationDose: productId => {
        const supply = get().prescriptions.find(p => p.productId === productId);
        if (!supply || supply.dosesRemaining <= 0) {
          return { ok: false, message: 'No doses remaining. Refill at faithmed.aure/pharmacy.' };
        }
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        set(s => ({
          prescriptions: s.prescriptions.map(p =>
            p.productId === productId
              ? { ...p, dosesRemaining: p.dosesRemaining - 1, lastTakenAt: `Today · ${now}` }
              : p,
          ),
        }));
        return {
          ok: true,
          auraBoost: supply.auraBoost,
          staminaBoost: supply.staminaBoost,
          clearsCondition: supply.clearsCondition,
          message: `Took 1 dose of ${supply.name} (+${supply.auraBoost}% Aura, +${supply.staminaBoost} Stamina${supply.clearsCondition ? `, cleared ${supply.clearsCondition}` : ''}).`,
        };
      },

      logWellnessCheckIn: ({ mood, energy, note, cycle, aura, stamina, prism }) => {
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const entry: WellnessCheckIn = {
          id: `chk-${Date.now()}`,
          at: `Cycle ${cycle} · ${now}`,
          cycle,
          mood,
          energy,
          note: note.trim() || `Logged ${mood.toLowerCase()} check-in.`,
        };
        set(s => ({
          checkIns: [entry, ...s.checkIns].slice(0, 30),
          telemetryHistory: [...s.telemetryHistory.slice(-7), { label: `C${cycle}`, aura, stamina, prism }],
        }));
        return entry;
      },

      completeGroundingExercise: cycle => {
        if (get().lastGroundingCycle === cycle) {
          return { ok: false, message: 'You already completed guided aura stabilization this cycle.' };
        }
        set({ lastGroundingCycle: cycle });
        return { ok: true, message: 'Aura stabilization complete: +10% Aura Integrity and +8 Stamina.' };
      },
    }),
    {
      name: 'miraverse-medical-v1',
    },
  ),
);
