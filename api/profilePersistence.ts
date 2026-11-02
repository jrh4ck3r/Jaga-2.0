/** Validate the complete request before the single transactional database call. */
export function validateProfileSave(body: any, profileId: string): { profile: Record<string, unknown>; contacts: Record<string, unknown>[] } | null {
  const profile = body?.profile;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile) || !Array.isArray(body.contacts) || body.contacts.length > 10) return null;
  const patch: Record<string, unknown> = {};
  if (profile.blood_type !== undefined && !['A+','A-','B+','B-','AB+','AB-','O+','O-','Unknown'].includes(profile.blood_type)) return null;
  const textFields = ['blood_type','allergies','conditions','medications','doctor_contact','profile_label',
    'medical_insurance_provider','medical_insurance_policy_number','medical_insurance_hotline',
    'vehicle_insurance_provider','vehicle_insurance_policy_number','vehicle_insurance_hotline'];
  for (const key of textFields) if (profile[key] !== undefined) {
    if (profile[key] !== null && (typeof profile[key] !== 'string' || profile[key].length > 10000)) return null;
    patch[key] = profile[key];
  }
  for (const key of ['is_active','is_hidden','organ_donor']) if (profile[key] !== undefined) {
    if (typeof profile[key] !== 'boolean') return null;
    patch[key] = profile[key];
  }
  if (profile.language_preference !== undefined) {
    if (!['en','bm'].includes(profile.language_preference)) return null;
    patch.language_preference = profile.language_preference;
  }
  if (profile.visible_fields !== undefined) {
    const fields = profile.visible_fields;
    const keys = ['blood_type','allergies','conditions','medications','organ_donor','contacts','medical_insurance','vehicle_insurance'];
    if (!fields || typeof fields !== 'object' || Array.isArray(fields) || Object.entries(fields).some(([k,v])=>!keys.includes(k)||typeof v !== 'boolean')) return null;
    patch.visible_fields = fields;
  }
  const contacts: Record<string, unknown>[] = [];
  for (const contact of body.contacts) {
    if (!contact || typeof contact !== 'object' || (contact.profile_id !== undefined && contact.profile_id !== profileId)) return null;
    if (typeof contact.name !== 'string' || !contact.name.trim() || contact.name.length > 200 ||
        typeof contact.phone !== 'string' || !contact.phone.trim() || contact.phone.length > 64 ||
        (contact.relationship !== undefined && (typeof contact.relationship !== 'string' || contact.relationship.length > 100))) return null;
    // IDs/ownership come from the transaction, never from client-supplied contact IDs.
    contacts.push({name:contact.name.trim(),phone:contact.phone.trim(),relationship:contact.relationship || 'Contact',priority_order:contacts.length+1});
  }
  return {profile:patch,contacts};
}
