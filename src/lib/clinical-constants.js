// Shared clinical reference data digitized from Sonido Dental Clinic's Dental Record (dent chart.pdf)

export const TOOTH_SURFACES = [
  { code: "M", label: "Mesial" },
  { code: "D", label: "Distal" },
  { code: "B", label: "Buccal / Labial" },
  { code: "L", label: "Lingual / Palatal" },
  { code: "O", label: "Occlusal / Incisal" },
];

export const PDA_LEGEND_CODES = [
  // Condition
  { code: "D", label: "Decayed (Caries indicated for filling)", category: "Condition", suggestedStatus: "needs-attention" },
  { code: "M", label: "Missing due to caries", category: "Condition", suggestedStatus: "missing" },
  { code: "F", label: "Filled", category: "Condition", suggestedStatus: "treated" },
  { code: "I", label: "Caries indicated for extraction", category: "Condition", suggestedStatus: "needs-attention" },
  { code: "RF", label: "Root fragment", category: "Condition", suggestedStatus: "needs-attention" },
  { code: "MO", label: "Missing due to other cause", category: "Condition", suggestedStatus: "missing" },
  { code: "IM", label: "Impacted tooth", category: "Condition", suggestedStatus: "needs-attention" },
  // Restoration & Prosthetics
  { code: "J", label: "Jacket crown", category: "Restoration & Prosthetics", suggestedStatus: "treated" },
  { code: "A", label: "Amalgam filling", category: "Restoration & Prosthetics", suggestedStatus: "treated" },
  { code: "A-B", label: "Abutment", category: "Restoration & Prosthetics", suggestedStatus: "treated" },
  { code: "P", label: "Pontic", category: "Restoration & Prosthetics", suggestedStatus: "treated" },
  { code: "IN", label: "Inlay", category: "Restoration & Prosthetics", suggestedStatus: "treated" },
  { code: "FX", label: "Fixed cure composite", category: "Restoration & Prosthetics", suggestedStatus: "treated" },
  { code: "RM", label: "Removable denture", category: "Restoration & Prosthetics", suggestedStatus: "treated" },
  // Surgery / Status
  { code: "X", label: "Extraction due to caries", category: "Surgery & Status", suggestedStatus: "extracted" },
  { code: "XO", label: "Extraction due to other causes", category: "Surgery & Status", suggestedStatus: "extracted" },
  { code: "/", label: "Present tooth", category: "Surgery & Status", suggestedStatus: "healthy" },
  { code: "CM", label: "Congenitally missing", category: "Surgery & Status", suggestedStatus: "missing" },
  { code: "SP", label: "Supernumerary", category: "Surgery & Status", suggestedStatus: "needs-attention" },
];

export const PDA_LEGEND_MAP = Object.fromEntries(PDA_LEGEND_CODES.map((c) => [c.code, c]));

export const DEFAULT_PDA_CODE_BY_STATUS = {
  healthy: "/",
  treated: "F",
  "needs-attention": "D",
  missing: "M",
  extracted: "X",
};

/** Resolve the PDA code for a tooth: explicit `conditionCode` or status default. */
export function resolveToothPdaCode(toothRecord) {
  if (toothRecord?.conditionCode) return toothRecord.conditionCode;
  const status = toothRecord?.status ?? "healthy";
  return DEFAULT_PDA_CODE_BY_STATUS[status] ?? "/";
}

export const PERIODONTAL_OPTIONS = [
  "Gingivitis",
  "Early Periodontitis",
  "Moderate Periodontitis",
  "Advanced Periodontitis",
];

export const OCCLUSION_OPTIONS = [
  "Overjet",
  "Overbite",
  "Midline Deviation",
  "Cross Bite",
];

export const MOLAR_CLASS_OPTIONS = ["Class I", "Class II", "Class III"];

export const APPLIANCE_OPTIONS = ["Orthodontic", "Stayplate", "Others"];

export const TMD_OPTIONS = ["Clenching", "Clicking", "Trismus", "Muscle Spasm"];

export const MEDICAL_CONDITIONS = [
  "High Blood Pressure",
  "Low Blood Pressure",
  "Epilepsy / Convulsions",
  "AIDS / HIV Infection",
  "Sexually Transmitted Disease",
  "Stomach Trouble / Ulcers",
  "Fainting / Seizure",
  "Rapid Weight Loss",
  "Radiation Therapy",
  "Joint Replacement Implant",
  "Heart Surgery",
  "Heart Attack",
  "Thyroid Problem",
  "Heart Disease",
  "Heart Murmur",
  "Hepatitis / Jaundice",
  "Rheumatic Fever",
  "High Fever / Allergies",
  "Respiratory Problems",
  "Tuberculosis",
  "Swollen Ankles",
  "Kidney Disease",
  "Diabetes",
  "Chest Pain",
  "Stroke",
  "Cancer / Tumors",
  "Anemia",
  "Angina Pectoris",
  "Asthma",
  "Emphysema",
  "Bleeding Problems",
  "Head Injuries",
  "Arthritis / Rheumatism",
];

export const HIGH_RISK_MEDICAL_CONDITIONS = new Set([
  "High Blood Pressure",
  "Bleeding Problems",
  "Heart Disease",
  "Heart Surgery",
  "Heart Attack",
  "Heart Murmur",
  "Angina Pectoris",
  "Stroke",
  "Diabetes",
  "Asthma",
  "Epilepsy / Convulsions",
  "Fainting / Seizure",
  "Radiation Therapy",
  "Joint Replacement Implant",
  "Hepatitis / Jaundice",
  "AIDS / HIV Infection",
  "Tuberculosis",
]);

export const INFORMED_CONSENT_CLAUSES = [
  {
    id: "treatment",
    title: "Treatment to be Done",
    body: "I understand and consent to any dental treatment performed by the dentist after the procedure, risks, benefits, and costs have been fully explained. These treatments include, but are not limited to, X-rays, cleaning, periodontal treatments, fillings, crowns, bridges, all types of extractions, root canals, dentures, local anesthetics, and surgical cases.",
  },
  {
    id: "drugs",
    title: "Drugs and Medication",
    body: "I understand that antibiotics, analgesics, and other medications can cause allergic reactions such as redness and swelling of tissues, pain, itching, vomiting, or anaphylactic shock.",
  },
  {
    id: "changes",
    title: "Changes in Treatment Plan",
    body: "I understand that during treatment it may be necessary to change or add procedures because of conditions discovered while working on the teeth that were not evident during examination (for example, root canal therapy following restorative work). I authorize the dentist to make necessary changes or additions and accept responsibility for the agreed costs.",
  },
  {
    id: "radiograph",
    title: "Radiograph (X-Ray)",
    body: "I understand that X-rays/radiographs may be necessary for diagnosis and treatment planning, but do not provide 100% assurance of outcomes since dental treatments can involve unpredictable complications requiring changes or additions.",
  },
  {
    id: "removal",
    title: "Removal of Teeth",
    body: "I understand alternatives to tooth removal (root canal therapy, crown, periodontal surgery, etc.) and their risks and benefits. Removing teeth does not always eliminate all infection, and risks include pain, swelling, spread of infection, dry socket, jaw fracture, or temporary/indefinite loss of feeling in teeth, lips, tongue, and surrounding tissues. Specialist referral may be needed if complications arise.",
  },
  {
    id: "crowns",
    title: "Crowns (Caps) & Bridges",
    body: "Preparing a tooth may irritate the nerve tissue, causing sensitivity to heat, cold, or pressure. Natural tooth shade cannot always be matched exactly. I must care for temporary crowns and return for permanent cementation within 20 days of tooth preparation, as delays may allow tooth movement requiring remakes at additional charge. Final changes to shape, fit, size, or color must be requested before permanent cementation.",
  },
  {
    id: "endodontics",
    title: "Endodontics (Root Canal)",
    body: "There is no guarantee that root canal treatment will save a tooth. Complications may occur, filling material may extend beyond the root, fine endodontic instruments can break in calcified canals, specialist referral may be required at additional cost, and a tooth may still require extraction despite all efforts.",
  },
  {
    id: "periodontal",
    title: "Periodontal Disease",
    body: "I understand that periodontal disease is a serious condition causing gum and bone inflammation or loss that can lead to tooth loss. I understand alternative treatment plans including gum surgery or extractions with or without replacement, and that dental procedures may affect existing periodontal conditions.",
  },
  {
    id: "fillings",
    title: "Fillings",
    body: "Care must be exercised when chewing on a new filling, especially during the first 24 hours. A more extensive filling or crown may be required if additional decay or fracture is found after excavation. Post-filling sensitivity is common and usually temporary, though nerve irritation could require root canal therapy or extraction.",
  },
  {
    id: "dentures",
    title: "Dentures",
    body: "Wearing dentures can involve sore spots, altered speech, and difficulty eating. Immediate dentures may be painful and require multiple adjustments and relines. I must keep my delivery appointment; delays of more than 30 days requiring remakes, permanent relines, or post-initial adjustments carry additional charges.",
  },
];

export const REQUIRED_MEDICAL_HISTORY_KEYS = [
  "goodHealth",
  "underTreatment",
  "seriousIllness",
  "hospitalized",
  "takingMedication",
  "hasAllergies",
  "consumesAlcohol",
  "smokes",
  "difficultExtraction",
];

/**
 * Returns the list of required profile/intake items a patient must complete
 * before booking an appointment. Each entry includes the `my-profile` tab key.
 */
export function getMissingProfileRequirements(patient) {
  if (!patient) return [];
  const missing = [];
  if (!String(patient.name || "").trim()) {
    missing.push({ key: "name", tab: "basic", label: "Full name" });
  }
  if (!String(patient.phone || "").trim()) {
    missing.push({ key: "phone", tab: "basic", label: "Mobile phone number" });
  }
  if (!String(patient.dateOfBirth || "").trim()) {
    missing.push({ key: "dateOfBirth", tab: "basic", label: "Date of birth" });
  }
  if (!String(patient.address || "").trim()) {
    missing.push({ key: "address", tab: "basic", label: "Home address" });
  }
  if (!String(patient.sex || "").trim()) {
    missing.push({ key: "sex", tab: "history", label: "Sex" });
  }
  if (
    !String(patient.emergencyContactName || "").trim() ||
    !String(patient.emergencyContactPhone || "").trim()
  ) {
    missing.push({
      key: "emergencyContact",
      tab: "history",
      label: "Emergency contact name and mobile number",
    });
  }
  const mh = patient.medicalHistory ?? {};
  const unansweredScreening = REQUIRED_MEDICAL_HISTORY_KEYS.filter(
    (k) => typeof mh[k] !== "boolean"
  );
  if (unansweredScreening.length > 0) {
    missing.push({
      key: "medicalHistory",
      tab: "history",
      label: `Medical history screening (${unansweredScreening.length} of ${REQUIRED_MEDICAL_HISTORY_KEYS.length} Yes/No questions remaining)`,
    });
  }
  const consent = patient.informedConsent;
  const ack = Array.isArray(consent?.acknowledgedClauses)
    ? consent.acknowledgedClauses
    : consent?.acknowledgedClauses && typeof consent.acknowledgedClauses === "object"
      ? Object.values(consent.acknowledgedClauses)
      : [];
  if (!consent?.signedAt || !consent?.signedBy || ack.length < INFORMED_CONSENT_CLAUSES.length) {
    missing.push({
      key: "informedConsent",
      tab: "consent",
      label: "Signed Informed Consent (all 10 clauses)",
    });
  }
  return missing;
}
