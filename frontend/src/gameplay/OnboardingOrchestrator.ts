import * as commsModule from '../store/useCommsStore';
import { usePostalStore } from '../store/usePostalStore';

export interface CitizenOnboardingInput {
  maid: string;
  displayName: string;
  homeRealm: string;
  settlement?: string;
  speciesLabel?: string;
  residentialAddress?: string | null;
  preferredPhoneNumber?: string;
}

export interface GeneratedCitizenContacts {
  phoneNumber: string;
  personalEmail: string;
}

const REALM_AREA_CODES: Record<string, string> = {
  Orynvell: 'OR',
  Brisland: 'BR',
  Fross: 'FR',
  Kaji: 'KA',
  Lumia: 'LU',
  Marlowe: 'MA',
  Nephele: 'NE',
  "Ve'Raylia": 'VR',
  'Ve’Raylia': 'VR',
};

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateCitizenContacts(displayName: string, homeRealm: string, maid: string): GeneratedCitizenContacts {
  const code = REALM_AREA_CODES[homeRealm] || 'OR';
  const hash = deterministicHash(`${maid}:${displayName}`);
  const line = String(1000 + (hash % 9000));
  const exchange = String(200 + ((hash >> 8) % 700));
  const phoneNumber = `+1 (${code}) ${exchange}-${line}`;

  const slug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 28) || 'citizen';
  const suffix = String(hash % 100).padStart(2, '0');
  const personalEmail = `${slug}.${suffix}@auremail.aure`;

  return { phoneNumber, personalEmail };
}

export function generatePatientId(maid: string): string {
  const hash = deterministicHash(`faithmed:${maid}`);
  return `FM-PAT-${String(100000 + (hash % 900000))}`;
}

async function syncOnboardingToLivingWorld(eventKind: string, payload: Record<string, unknown>) {
  try {
    if (typeof fetch !== 'function') return;
    await fetch('/api/livingworld/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventKind, ...payload }),
    });
  } catch {
    // Non-fatal in offline/test environments
  }
}

function deliverEmailSafe(email: Parameters<ReturnType<typeof commsModule.useCommsStore.getState>['deliverInstitutionalEmail']>[0]) {
  try {
    const deliver = commsModule.useCommsStore.getState()?.deliverInstitutionalEmail;
    if (typeof deliver === 'function') deliver(email);
  } catch {
    // Non-browser test environments
  }
}

export function buildCitizenWelcomeManifest(homeRealm: string, settlement?: string): string[] {
  const place = settlement ? `${settlement}, ${homeRealm}` : homeRealm;
  return [
    'Civil Registry: Physical Silver Citizen Identification Card & Registration Certificate',
    'Meridion Government: Official Welcome Letter & Citizen Handbook',
    'Meridion Post: Residential Address Card & Postal Service Guide',
    `Cultural Institutions: Illustrated Atlas of ${place} & Commemorative Postcards`,
    `Transportation Services: ${place} Transit Map & Route Guide`,
    'Faith Medical Group: Civic Healthcare Services Booklet',
    `Community Organizations: ${place} Local Directory & Upcoming Events Calendar`,
    'Local Businesses: Introductory Vouchers, Café Samples & Merchant Offers',
    'Commercial Sponsors: Embossed Field Notebook, Silver Pen & Commemorative Pin',
    'Citizen Welcome Services: Reusable Document Portfolio & Emergency Contacts Card',
  ];
}

export const ORYN_FINANCIAL_WELCOME_MANIFEST: string[] = [
  'ORYN Bank: Personalized Welcome Letter',
  'ORYN Bank: Physical Debit Card (Requires Activation)',
  'ORYN Bank: Official Account Information Statement',
  'ORYN Bank: Personal Banking Agreement & Terms',
  'ORYN Bank: Financial Services Handbook',
  'ORYN Bank: Account & Card Security Guide',
  'ORYN Bank: Tamper-Evident Cardholder Security Envelope',
  'ORYN Bank: Budgeting & Financial Planning Booklet',
  'ORYN Bank: Member Rewards & Credits Guide',
  'ORYN Bank: Complimentary Branded Cardholder',
];

/**
 * Triggers the 7 persistent initial welcome emails and authorizes the Meridion Citizen Welcome Collection.
 * Idempotent per MAID so restarting MiraverseOSx never duplicates correspondence or packages.
 */
export function triggerCitizenOnboarding(input: CitizenOnboardingInput): GeneratedCitizenContacts {
  const generated = generateCitizenContacts(input.displayName, input.homeRealm, input.maid);
  const contacts: GeneratedCitizenContacts = {
    phoneNumber: input.preferredPhoneNumber?.trim() || generated.phoneNumber,
    personalEmail: generated.personalEmail,
  };
  const flagKey = `miraverse_onboarding_v2_${input.maid}`;
  const alreadyIssued = typeof localStorage !== 'undefined' && localStorage.getItem(flagKey) === '1';

  if (!alreadyIssued) {
    const place = input.settlement ? `${input.settlement}, ${input.homeRealm}` : input.homeRealm;
    const addressLine = input.residentialAddress
      ? `Verified Address: ${input.residentialAddress}`
      : 'Residential Address: Unassigned (your package will dispatch automatically once you acquire housing)';

    const welcomeEmails = [
      {
        id: `ONB-CIVIL-${input.maid}`,
        sender: 'AURA Civil Registry',
        senderAddress: 'registry@aura.meridion.gov',
        faction: 'Civil Registry',
        subject: 'Welcome to Meridion — Official Citizen Registration',
        seal: 'AURA-CIVIL-REGISTRY',
        linkedApp: 'passport',
        body: `Dear ${input.displayName},\n\nYour citizen identity is now permanently recorded in the AURA Civil Registry.\n\n• MAID: ${input.maid}\n• Home Realm: ${place}\n• Lineage / Species: ${input.speciesLabel || 'Recorded on Profile'}\n• ${addressLine}\n\nYour digital silver Citizen Identification Card is active immediately in your Passport / Citizen Hub. Your physical card will arrive in your Meridion Citizen Welcome Collection once your residential address is verified.\n\n— Office of the Civil Registry`,
      },
      {
        id: `ONB-COMMS-${input.maid}`,
        sender: 'Meridion Communications Services',
        senderAddress: 'activations@comms.meridion.aure',
        faction: 'Communications Services',
        subject: 'Your Communications Account Is Active',
        seal: 'MERIDION-COMMS-ACTIVE',
        linkedApp: 'comms',
        body: `Hello ${input.displayName},\n\nYour persistent communications identifiers have been provisioned and linked automatically across MiraverseOSx:\n\n• Personal Phone Number: ${contacts.phoneNumber}\n• Personal AureMail Address: ${contacts.personalEmail}\n• Linked MAID: ${input.maid}\n\nYou do not need to re-enter these credentials when applying for housing, banking, healthcare, or university admissions.`,
      },
      {
        id: `ONB-WELCOME-${input.maid}`,
        sender: 'Meridion Citizen Welcome Services',
        senderAddress: 'welcome@services.meridion.gov',
        faction: 'Citizen Welcome Services',
        subject: 'Your Meridion Citizen Welcome Collection',
        seal: 'CITIZEN-WELCOME-COLLECTION',
        linkedApp: 'post',
        body: `Welcome, ${input.displayName}!\n\nA complimentary Meridion Citizen Welcome Collection — coordinated by government offices, cultural institutions, transit services, Faith Medical, and local businesses in ${place} — has been authorized in your name.\n\n• Delivery Status: ${input.residentialAddress ? `Authorized for dispatch to ${input.residentialAddress}` : 'Pending Residential Address (held safely in Meridion Post until you acquire housing)'}\n\nPackage Manifest:\n${buildCitizenWelcomeManifest(input.homeRealm, input.settlement).map(i => `• ${i}`).join('\n')}\n\nTrack or open your delivery anytime in the Meridion Post app.`,
      },
      {
        id: `ONB-ORYN-${input.maid}`,
        sender: 'ORYN Personal Banking',
        senderAddress: 'onboarding@oryn.finance.aure',
        faction: 'ORYN Bank',
        subject: 'Establish Your Personal Banking Account',
        seal: 'ORYN-BANKING-GUIDE',
        linkedApp: 'finance',
        body: `Dear ${input.displayName},\n\nORYN Bank manages personal Credits (₡) and BITS accounts across Meridion. Your MAID (${input.maid}) and contact details will be automatically populated when you open your account.\n\n• Digital banking activates immediately upon approval.\n• Your physical debit card and ORYN Personal Banking Welcome Collection will ship via secure postal delivery once your residential address is verified.\n\nOpen the Finance / ORYN app whenever you are ready to apply.`,
      },
      {
        id: `ONB-FAITHMED-${input.maid}`,
        sender: 'Faith Medical Group',
        senderAddress: 'intake@faithmed.aure',
        faction: 'Faith Medical Group',
        subject: 'New Patient Registration & Initial Wellness Visit',
        seal: 'FAITH-MED-INTAKE',
        linkedApp: 'browser',
        body: `Welcome to Meridion, ${input.displayName}.\n\nAs a registered citizen (${input.maid}), you are eligible for civic healthcare through Faith Medical Group. Please complete your New Patient Registration and schedule your required initial baseline appointment.\n\nOur clinical intake accounts for your recorded species biology (${input.speciesLabel || 'Standard'}) and magical resonance profile — no diagnoses or visits are fabricated prior to your appointment.\n\nVisit https://faithmed.aure in VerseNet or open VITALS to register and book your first visit.`,
      },
      {
        id: `ONB-PUBLIC-${input.maid}`,
        sender: 'Public Information Services',
        senderAddress: 'directory@meridion.gov',
        faction: 'Public Information Services',
        subject: 'Discover Meridion — Civic Services & Community Directory',
        seal: 'MERIDION-PUBLIC-INFO',
        linkedApp: 'browser',
        body: `Explore an already living Meridion, ${input.displayName}:\n\n• VerseNet: Browse The Meridian newspaper, Social Register, Dawn University, Cyberium Academy, and Regent Hall University.\n• WORKNET: Inspect open institutional desks and career tracks.\n• Housing: Acquire a residence to establish your official mailing address.\n• Meridion Post: Track physical deliveries, welcome collections, and registered mail.`,
      },
      {
        id: `ONB-MAI-${input.maid}`,
        sender: 'MAI — Personal Intelligence',
        senderAddress: 'mai@miraverse.local',
        faction: 'MAI',
        subject: 'Welcome to MiraverseOSx — Your Personal Onboarding Checklist',
        seal: 'MAI-ASSISTANT',
        linkedApp: 'housing',
        body: `Hello ${input.displayName} — I'm MAI, your personal assistant in MiraverseOSx.\n\nThere is no rigid tutorial order here; explore Meridion at your own pace. Whenever you're ready, here are your key onboarding milestones:\n\n1. Acquire Housing — assigns your official residential address and dispatches your Citizen Welcome Collection.\n2. Open an ORYN Bank Account — unlocks digital banking and authorizes your physical debit card delivery.\n3. Register with Faith Medical — generates your persistent Patient ID and lets you book your initial baseline visit.\n\nI'll stay quietly available whenever you need guidance, document retrieval, or world briefings.`,
      },
    ];

    for (const mail of welcomeEmails) {
      deliverEmailSafe({
        ...mail,
        recipientAddress: contacts.personalEmail,
        time: 'Just now',
        read: false,
        folder: 'inbox',
        accountType: 'institutional',
        category: 'institution',
        verifiedSender: true,
        attachment: null,
      });
    }

    // Authorize the Meridion Citizen Welcome Collection in Meridion Post
    const postal = usePostalStore.getState();
    const pkgId = `PKG-CITIZEN-WELCOME-${input.maid}`;
    if (!postal.shipments.some(s => s.id === pkgId)) {
      postal.enqueueIncomingDelivery({
        id: pkgId,
        kind: 'parcel',
        carrier: 'Meridion Post',
        senderName: 'Meridion Citizen Welcome Services',
        senderAddress: '10 Civic Plaza, Aureline, Orynvell OR-1010, Meridion',
        recipientName: input.displayName,
        recipientAddress: input.residentialAddress || undefined,
        title: 'Meridion Citizen Welcome Collection',
        description: `Complimentary multi-institution welcome collection for ${place}, including your physical silver Citizen ID card, registration certificate, illustrated atlas, transit map, and local vouchers.`,
        sealLabel: 'CITIZEN-WELCOME-COLLECTION',
        collectionKind: 'citizen_welcome',
        manifest: buildCitizenWelcomeManifest(input.homeRealm, input.settlement),
        rewards: { credits: 50, xp: 30, itemName: 'Physical Silver Citizen ID & Welcome Portfolio' },
        status: input.residentialAddress ? 'label_created' : 'pending_address',
      });
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(flagKey, '1');
    }

    void syncOnboardingToLivingWorld('citizen_registered', {
      maid: input.maid,
      displayName: input.displayName,
      homeRealm: input.homeRealm,
      settlement: input.settlement || '',
      phoneNumber: contacts.phoneNumber,
      personalEmail: contacts.personalEmail,
      hasHousing: Boolean(input.residentialAddress),
    });
  }

  return contacts;
}

export function onHousingAddressAssigned(input: {
  maid: string;
  displayName: string;
  address: string;
  residenceName: string;
  personalEmail?: string;
}) {
  const released = usePostalStore.getState().assignResidentialAddress(input.address, input.displayName);

  deliverEmailSafe({
    id: `ONB-HOUSING-${input.maid}-${deterministicHash(input.address)}`,
    sender: 'Meridion Housing & Residency Registry',
    senderAddress: 'residency@housing.meridion.gov',
    recipientAddress: input.personalEmail || 'citizen@auremail.aure',
    faction: 'Housing Authority',
    subject: `Residential Address Assigned — ${input.residenceName}`,
    body: `Dear ${input.displayName},\n\nYour housing acquisition is confirmed and your official residential address has been updated on your AURA citizen record (your MAID, phone number, and personal email remain unchanged).\n\n• Residence: ${input.residenceName}\n• Official Mailing Address: ${input.address}\n• Pending Shipments Authorized: ${released} package(s) released for postal dispatch.\n\nOpen Meridion Post to track your incoming deliveries.`,
    time: 'Just now',
    read: false,
    folder: 'inbox',
    accountType: 'institutional',
    category: 'institution',
    linkedApp: 'post',
    verifiedSender: true,
    institutionalSeal: 'HOUSING-ADDRESS-VERIFIED',
    attachment: null,
  });

  void syncOnboardingToLivingWorld('housing_assigned', {
    maid: input.maid,
    residenceName: input.residenceName,
    address: input.address,
    releasedShipments: released,
  });
}

export function onOrynAccountOpened(input: {
  maid: string;
  displayName: string;
  accountNumber: string;
  residentialAddress?: string | null;
  personalEmail?: string;
}) {
  const postal = usePostalStore.getState();
  const pkgId = `PKG-ORYN-WELCOME-${input.maid}`;
  const hasAddress = Boolean(input.residentialAddress);

  if (!postal.shipments.some(s => s.id === pkgId)) {
    postal.enqueueIncomingDelivery({
      id: pkgId,
      kind: 'official_seal',
      carrier: 'Royal Courier',
      senderName: 'ORYN Personal Banking · Card Issuance',
      senderAddress: '1 Finance Terrace, Aureline, Orynvell OR-1005, Meridion',
      recipientName: input.displayName,
      recipientAddress: input.residentialAddress || undefined,
      title: 'ORYN Personal Banking Welcome Collection',
      description: 'Secure financial welcome package containing your physical ORYN debit card, account statement, banking agreement, security guide, and branded cardholder.',
      sealLabel: 'ORYN-SECURE-CARD-DELIVERY',
      collectionKind: 'oryn_financial',
      manifest: ORYN_FINANCIAL_WELCOME_MANIFEST,
      rewards: { xp: 25, itemName: 'ORYN Physical Debit Card & Welcome Portfolio' },
      status: hasAddress ? 'label_created' : 'pending_address',
    });
  }

  deliverEmailSafe({
    id: `ONB-ORYN-APPROVED-${input.maid}`,
    sender: 'ORYN Personal Banking',
    senderAddress: 'accounts@oryn.finance.aure',
    recipientAddress: input.personalEmail || 'citizen@auremail.aure',
    faction: 'ORYN Bank',
    subject: `ORYN Account Approved — ${input.accountNumber}`,
    body: `Congratulations, ${input.displayName}!\n\nYour ORYN Personal Banking account is now active for digital transactions.\n\n• Account Number: ${input.accountNumber}\n• Linked MAID: ${input.maid}\n• Physical Debit Card Package: ${hasAddress ? `Authorized for secure delivery to ${input.residentialAddress}` : 'Pending Residential Address — will dispatch automatically once you acquire housing'}\n\nOnce delivered, open your ORYN Welcome Collection in Meridion Post to activate your physical debit card.`,
    time: 'Just now',
    read: false,
    folder: 'inbox',
    accountType: 'institutional',
    category: 'institution',
    linkedApp: 'post',
    verifiedSender: true,
    institutionalSeal: 'ORYN-ACCOUNT-APPROVED',
    attachment: null,
  });

  void syncOnboardingToLivingWorld('bank_account_opened', {
    maid: input.maid,
    accountNumber: input.accountNumber,
    hasHousing: hasAddress,
  });
}

export function onFaithMedicalRegistered(input: {
  maid: string;
  patientId: string;
  displayName: string;
  speciesLabel?: string;
  personalEmail?: string;
}) {
  deliverEmailSafe({
    id: `ONB-FAITHMED-REG-${input.maid}`,
    sender: 'Faith Medical Patient Portal',
    senderAddress: 'intake@faithmed.aure',
    recipientAddress: input.personalEmail || 'citizen@auremail.aure',
    faction: 'Faith Medical Group',
    subject: `Patient Registration Complete — Patient ID ${input.patientId}`,
    body: `Dear ${input.displayName},\n\nYour Faith Medical Group patient chart is now active.\n\n• Persistent Patient ID: ${input.patientId}\n• Linked MAID: ${input.maid}\n• Recorded Biology / Lineage: ${input.speciesLabel || 'Standard'}\n\nNext step: Schedule your required initial baseline appointment in Faith Medical Patient Portal or VITALS. No diagnoses or visits are recorded until you attend your appointment.`,
    time: 'Just now',
    read: false,
    folder: 'inbox',
    accountType: 'institutional',
    category: 'institution',
    linkedApp: 'vitals',
    verifiedSender: true,
    institutionalSeal: 'FAITH-MED-PATIENT-ACTIVE',
    attachment: null,
  });

  void syncOnboardingToLivingWorld('medical_registered', {
    maid: input.maid,
    patientId: input.patientId,
    speciesLabel: input.speciesLabel || '',
  });
}
