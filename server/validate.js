const { z } = require('zod')
const constants = require('./constants.js')

const { isToothNumber, TOOTH_STATUSES, APPOINTMENT_STATUSES, PDA_CODES, TOOTH_SURFACE_CODES } = constants

const toothStatusEnum = z.enum(Object.values(TOOTH_STATUSES))
const appointmentStatusEnum = z.enum(Object.values(APPOINTMENT_STATUSES))
const pdaCodeEnum = z.enum(PDA_CODES)
const toothSurfaceEnum = z.enum(TOOTH_SURFACE_CODES)

function isValidClinicTime(t) {
  if (!/^\d{2}:\d{2}$/.test(t)) return false
  const [hour, minute] = t.split(':').map(Number)
  return hour >= 9 && hour < 17 && minute >= 0 && minute <= 59
}

const patientFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().regex(/^(09|\+63)\d{9}$/, 'Enter a valid PH mobile number (e.g. 09171234567 or +639171234567)'),
  email: z.string().trim().email('Invalid email address'),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  address: z.string().optional().default(''),
  notes: z.string().max(1000, 'Notes must be under 1000 characters').optional().default(''),
})

const patientNotesSchema = z.object({
  notes: z.string().max(1000, 'Notes must be under 1000 characters').optional().default(''),
})

const appointmentFormSchema = z.object({
  patientId: z.string().min(1, 'Patient is required'),
  date: z.string().min(1, 'Date is required'),
  time: z.string().min(1, 'Time is required').refine(
    isValidClinicTime,
    'Appointments must be scheduled between 09:00 and 16:59'
  ),
  type: z.string().min(1, 'Type is required'),
  notes: z.string().max(1000, 'Notes must be under 1000 characters').optional().default(''),
  status: appointmentStatusEnum.optional().default('scheduled'),
  paymentMethod: z.enum(['pay', 'hmo']).optional().default('pay'),
  hmoCompany: z.string().max(200).optional().default(''),
  hmoProvider: z.string().max(200).optional().default(''),
  hmoInsuranceNo: z.string().max(100).optional().default(''),
  hmoAccountNo: z.string().max(100).optional().default(''),
  hmoBirthDate: z.string().optional().default(''),
}).refine(
  (d) => d.paymentMethod !== 'hmo' || (d.hmoCompany && d.hmoProvider && d.hmoInsuranceNo && d.hmoAccountNo && d.hmoBirthDate),
  { message: 'All HMO fields are required', path: ['hmoCompany'] }
)

const appointmentUpdateSchema = z.object({
  status: appointmentStatusEnum.optional(),
  notes: z.string().max(1000, 'Notes must be under 1000 characters').optional(),
  time: z.string().min(1).optional().refine(
    (t) => !t || isValidClinicTime(t),
    'Appointments must be scheduled between 09:00 and 16:59'
  ),
  type: z.string().min(1).optional(),
  date: z.string().min(1).optional(),
})

const paymentFormSchema = z.object({
  paymentMethod: z.string().min(1, 'Payment method is required'),
  paidAmount: z.coerce.number().min(0.01, 'Amount must be greater than 0'),
})

const toothUpdateSchema = z.object({
  status: toothStatusEnum,
  conditionCode: pdaCodeEnum.nullable().optional(),
  surfaces: z.array(toothSurfaceEnum).max(5).optional(),
  notes: z.string().max(1000, 'Notes must be under 1000 characters').nullable().optional(),
  treatmentPlan: z.string().max(2000, 'Treatment plan must be under 2000 characters').nullable().optional(),
  xrayData: z
    .string()
    .max(4_000_000, 'X-ray image too large')
    .refine((s) => s.startsWith('data:image/'), 'Invalid image data')
    .nullable()
    .optional(),
  xrayFilename: z.string().max(255).nullable().optional(),
  removeXray: z.boolean().optional(),
})

const validToothNumberSchema = z.coerce.number().int().refine(isToothNumber, 'Invalid tooth number')

const toothBulkUpdateSchema = z.object({
  toothNumbers: z.array(validToothNumberSchema).min(1, 'Select at least one tooth').max(52),
  status: toothStatusEnum,
  conditionCode: pdaCodeEnum.nullable().optional(),
  notes: z.string().max(1000, 'Notes must be under 1000 characters').nullable().optional(),
})

const patientXraySchema = z.object({
  xrayData: z
    .string()
    .max(4_200_000, 'X-ray image too large')
    .refine((s) => s.startsWith('data:image/'), 'Invalid image data')
    .optional(),
  removeXrayIndex: z.number().int().min(0).optional(),
  removeXray: z.boolean().optional(),
})

const patientImageSchema = z.object({
  category: z.enum(['xray', 'pre-op', 'post-op']),
  imageData: z
    .string()
    .max(4_200_000, 'Image too large')
    .refine((s) => s.startsWith('data:image/'), 'Invalid image data')
    .optional(),
  removeIndex: z.number().int().min(0).optional(),
  removeAll: z.boolean().optional(),
})

const treatmentScopeEnum = z.enum([
  'full-mouth',
  'upper-permanent',
  'lower-permanent',
  'upper-primary',
  'lower-primary',
])

const treatmentFormSchema = z.object({
  patientId: z.string().min(1, 'Patient is required'),
  // null = full-mouth procedure (e.g. cleaning); no per-tooth record is written.
  toothNumber: z.union([validToothNumberSchema, z.null()]).optional().default(null),
  // Optional multi-tooth array (e.g. [11, 21] or upper/lower arch).
  toothNumbers: z.array(validToothNumberSchema).max(52).optional(),
  scope: treatmentScopeEnum.nullable().optional(),
  updateTeethStatus: z.boolean().optional(),
  procedure: z.string().min(2, 'Procedure is required'),
  medicines: z.string().max(500, 'Medicines must be under 500 characters').optional().default(''),
  notes: z.string().max(1000, 'Notes must be under 1000 characters').optional().default(''),
  cost: z.coerce.number().min(0, 'Cost must be a positive number'),
  followUpDate: z.string().nullable().optional(),
})

const googleCredentialSchema = z.object({
  credential: z.string().min(1, 'Google credential is required'),
})

const treatmentUpdateSchema = z.object({
  procedure: z.string().min(2).optional(),
  medicines: z.string().max(500, 'Medicines must be under 500 characters').optional(),
  notes: z.string().max(1000, 'Notes must be under 1000 characters').optional(),
  cost: z.coerce.number().min(0).optional(),
  followUpDate: z.string().nullable().optional(),
})

const intraoralExamSchema = z.object({
  periodontalScreening: z.array(z.string().max(100)).max(10).optional().default([]),
  occlusionClass: z.string().max(50).optional().default(''),
  occlusionFindings: z.array(z.string().max(100)).max(10).optional().default([]),
  appliances: z.array(z.string().max(100)).max(10).optional().default([]),
  appliancesOther: z.string().max(200).optional().default(''),
  tmd: z.array(z.string().max(100)).max(10).optional().default([]),
  examNotes: z.string().max(1000).optional().default(''),
})

const patientVitalsSchema = z.object({
  patientNo: z.string().max(50).optional().default(''),
  temperature: z.string().max(30).optional().default(''),
  bloodPressure: z.string().max(30).optional().default(''),
  pulse: z.string().max(30).optional().default(''),
  oxygenSaturation: z.string().max(30).optional().default(''),
  bloodType: z.string().max(10).optional().default(''),
  bleedingTime: z.string().max(30).optional().default(''),
})

const medicalHistorySchema = z.object({
  previousDentist: z.string().max(150).optional().default(''),
  lastDentalVisit: z.string().max(50).optional().default(''),
  consultationReason: z.string().max(300).optional().default(''),
  physicianName: z.string().max(150).optional().default(''),
  physicianSpecialty: z.string().max(150).optional().default(''),
  physicianAddress: z.string().max(250).optional().default(''),
  physicianPhone: z.string().max(50).optional().default(''),
  goodHealth: z.boolean().nullable().optional().default(null),
  goodHealthDetails: z.string().max(300).optional().default(''),
  underTreatment: z.boolean().nullable().optional().default(null),
  treatmentCondition: z.string().max(300).optional().default(''),
  seriousIllness: z.boolean().nullable().optional().default(null),
  seriousIllnessDetails: z.string().max(300).optional().default(''),
  hospitalized: z.boolean().nullable().optional().default(null),
  hospitalizedDetails: z.string().max(300).optional().default(''),
  takingMedication: z.boolean().nullable().optional().default(null),
  medicationDetails: z.string().max(300).optional().default(''),
  hasAllergies: z.boolean().nullable().optional().default(null),
  allergyDetails: z.string().max(300).optional().default(''),
  consumesAlcohol: z.boolean().nullable().optional().default(null),
  alcoholFrequency: z.string().max(150).optional().default(''),
  smokes: z.boolean().nullable().optional().default(null),
  difficultExtraction: z.boolean().nullable().optional().default(null),
  pregnant: z.boolean().nullable().optional().default(null),
  nursing: z.boolean().nullable().optional().default(null),
  birthControlPills: z.boolean().nullable().optional().default(null),
  conditions: z.array(z.string().max(100)).max(50).optional().default([]),
  otherCondition: z.string().max(200).optional().default(''),
})

const informedConsentSchema = z.object({
  acknowledgedClauses: z
    .array(z.string().trim().min(1).max(50))
    .refine(
      (clauses) => new Set(clauses).size >= 10,
      'Please acknowledge all 10 informed consent clauses'
    ),
  signedBy: z.string().trim().min(2, 'Please type your full name as signature').max(150),
  relationship: z.string().max(60).optional().default('Patient'),
})

const paperConsentSchema = z.object({
  onFile: z.boolean(),
  signedDate: z.string().max(40).optional().default(''),
  notes: z.string().max(300).optional().default(''),
})

const patientIntakeDetailsSchema = z.object({
  nickname: z.string().max(80).optional().default(''),
  sex: z.enum(['', 'Male', 'Female', 'Other']).optional().default(''),
  religion: z.string().max(80).optional().default(''),
  nationality: z.string().max(80).optional().default(''),
  occupation: z.string().max(120).optional().default(''),
  homePhone: z.string().max(40).optional().default(''),
  officeAddress: z.string().max(250).optional().default(''),
  officePhone: z.string().max(40).optional().default(''),
  spouseName: z.string().max(150).optional().default(''),
  spouseOccupation: z.string().max(120).optional().default(''),
  emergencyContactName: z.string().max(150).optional().default(''),
  emergencyContactPhone: z.string().max(40).optional().default(''),
  guardianName: z.string().max(150).optional().default(''),
  guardianOccupation: z.string().max(120).optional().default(''),
  referredBy: z.string().max(150).optional().default(''),
  medicalHistory: medicalHistorySchema.optional(),
})

// Optional-without-defaults variant so PUT /api/auth/profile preserves omitted intake fields.
const patientIntakePatchSchema = z.object({
  nickname: z.string().max(80).optional(),
  sex: z.enum(['', 'Male', 'Female', 'Other']).optional(),
  religion: z.string().max(80).optional(),
  nationality: z.string().max(80).optional(),
  occupation: z.string().max(120).optional(),
  homePhone: z.string().max(40).optional(),
  officeAddress: z.string().max(250).optional(),
  officePhone: z.string().max(40).optional(),
  spouseName: z.string().max(150).optional(),
  spouseOccupation: z.string().max(120).optional(),
  emergencyContactName: z.string().max(150).optional(),
  emergencyContactPhone: z.string().max(40).optional(),
  guardianName: z.string().max(150).optional(),
  guardianOccupation: z.string().max(120).optional(),
  referredBy: z.string().max(150).optional(),
  medicalHistory: medicalHistorySchema.optional(),
})

const profileUpdateSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().regex(/^(09|\+63)\d{9}$/, 'Enter a valid PH mobile number (e.g. 09171234567 or +639171234567)'),
  email: z.string().trim().email('Invalid email address'),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  address: z.string().optional().default(''),
  allergies: z.string().max(100, 'Allergies must be under 100 characters').optional().default(''),
  specialCondition: z.string().max(100, 'Special condition must be under 100 characters').optional().default(''),
}).merge(patientIntakePatchSchema)

const patientAppointmentUpdateSchema = z.object({
  date: z.string().min(1).optional(),
  time: z.string().min(1).optional().refine(
    (t) => !t || isValidClinicTime(t),
    'Appointments must be scheduled between 09:00 and 16:59'
  ),
  type: z.string().min(1).optional(),
  notes: z.string().max(1000, 'Notes must be under 1000 characters').optional(),
  status: z.literal('cancelled').optional(),
})

function handleValidationError(res, error) {
  return res.status(400).json({
    error: 'Validation failed',
    details: error.issues.map((issue) => ({
      field: issue.path.join('.') || '_',
      message: issue.message,
    })),
  })
}

const validators = {
  googleCredentialSchema,
  patientFormSchema,
  patientNotesSchema,
  patientVitalsSchema,
  patientIntakeDetailsSchema,
  patientIntakePatchSchema,
  intraoralExamSchema,
  medicalHistorySchema,
  informedConsentSchema,
  paperConsentSchema,
  profileUpdateSchema,
  appointmentFormSchema,
  appointmentUpdateSchema,
  paymentFormSchema,
  toothUpdateSchema,
  toothBulkUpdateSchema,
  patientXraySchema,
  patientImageSchema,
  treatmentFormSchema,
  treatmentUpdateSchema,
  patientAppointmentUpdateSchema,
  handleValidationError,
}

validators.default = validators
module.exports = validators
