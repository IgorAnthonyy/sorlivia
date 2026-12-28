const SPECIALTY_STOPWORDS = new Set([
  'a',
  'as',
  'avaliacao',
  'clinica',
  'clinico',
  'com',
  'consulta',
  'da',
  'das',
  'de',
  'dental',
  'dentaria',
  'dentarias',
  'dentario',
  'dentarios',
  'do',
  'dos',
  'e',
  'em',
  'geral',
  'o',
  'odontologica',
  'odontologico',
  'os',
  'para',
  'por',
  'procedimento',
  'tratamento'
]);

function normalizeSpecialtyText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractSignificantTokens(normalized: string): string[] {
  if (!normalized) return [];
  return normalized
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !SPECIALTY_STOPWORDS.has(token));
}

function buildTokenForms(token: string): string[] {
  const forms = new Set<string>([token]);
  if (token.length >= 4 && token.endsWith('s')) {
    forms.add(token.slice(0, -1));
  }
  if (token.length >= 5 && token.endsWith('es')) {
    forms.add(token.slice(0, -2));
  }
  if (token.length >= 6 && token.endsWith('oes')) {
    forms.add(`${token.slice(0, -3)}ao`);
  }
  return Array.from(forms);
}

function tokensMatch(tokenA: string, tokenB: string): boolean {
  const formsA = buildTokenForms(tokenA);
  const formsB = buildTokenForms(tokenB);
  for (const a of formsA) {
    for (const b of formsB) {
      if (a === b) return true;
      if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) {
        return true;
      }
    }
  }
  return false;
}

export function matchesSpecialty(
  professionalSpecialty: string,
  requestedSpecialty: string
): boolean {
  const normProf = normalizeSpecialtyText(professionalSpecialty);
  const normReq = normalizeSpecialtyText(requestedSpecialty);
  if (!normProf || !normReq) return false;
  if (normProf === normReq) return true;

  const reqTokens = extractSignificantTokens(normReq);
  const profTokens = extractSignificantTokens(normProf);

  if (reqTokens.length > 0 && profTokens.length > 0) {
    return reqTokens.some((rt) => profTokens.some((pt) => tokensMatch(rt, pt)));
  }

  if (reqTokens.length === 0) {
    return normProf.includes(normReq) || normReq.includes(normProf);
  }

  return false;
}
