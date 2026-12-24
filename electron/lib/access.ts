export type Staff = {
  id: string;
  username: string;
  display_name: string;
  role: 'teacher' | 'admin';
};
export type Setup = {
  teacherPassword: string;
  adminPassword: string;
  previous?: string;
};
const hex = (b: Uint8Array) =>
  Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export async function digest(
  password: string,
  salt = hex(crypto.getRandomValues(new Uint8Array(16))),
) {
  if (typeof password !== 'string' || password.length > 1024)
    throw Error('Invalid password');
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bytes = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: encoder.encode(salt),
      iterations: 600000,
    },
    key,
    256,
  );
  return 'pbkdf2-v1$' + salt + '$' + hex(new Uint8Array(bytes));
}
export async function matches(password: string, stored: string) {
  if (!/^pbkdf2-v1\$[0-9a-f]{32}\$[0-9a-f]{64}$/.test(stored)) return false;
  const actual = await digest(password, stored.split('$')[1]);
  let diff = 0;
  for (let i = 0; i < stored.length; i++)
    diff |= actual.charCodeAt(i) ^ stored.charCodeAt(i);
  return diff === 0;
}
const adminOnly = new Set(
  'ensureResearchId listConsentRecords saveConsentRecord hasResearchConsent getVisionObservation listVisionObservations deleteVisionObservation getRetentionPolicy setRetentionPolicy applyRetentionPolicy deleteStudentAdaptiveData exportResearchJson exportResearchCsv listAudioProfiles saveAudioProfiles clearAudioProfiles deleteClipEvents getSchemaSummary'.split(
    ' ',
  ),
);
export function guard(staff: Staff | null, channel: string) {
  if (
    [
      'auth:login',
      'auth:logout',
      'auth:state',
      'auth:setup',
      'auth:session',
      'settings:get',
    ].includes(channel)
  )
    return;
  if (!staff) throw Error('Sign in required');
  if (staff.role === 'admin') return;
  const [group, action] = channel.split(':');
  if (
    ['admin', 'backup'].includes(group) ||
    (group === 'adaptive' && adminOnly.has(action))
  )
    throw Error('Administrator access required');
}
