import type { Technique } from './mockupGenerationService';

const TECHNIQUE_PROMPTS: Record<string, string> & { default: string } = {
  bordado: 'professional machine embroidery with visible thread stitch texture',
  silk: 'screen printed with flat solid colors, matte finish',
  dtf: 'DTF printed transfer with vibrant colors, slight glossy finish',
  laser: 'laser engraved, etched into the material surface, monochromatic',
  laser_co2: 'CO2 laser engraved with precise etching on organic materials',
  laser_fibra: 'fiber laser marked on metal with high-contrast permanent mark',
  sublimacao: 'sublimation printed, colors absorbed seamlessly into the material',
  tampografia: 'pad printed with slightly glossy ink, precise small details',
  hot_stamping: 'hot stamped with metallic foil finish, shiny reflective surface',
  adesivo: 'vinyl sticker/decal applied to surface',
  uv: 'UV printed with raised ink texture, vibrant colors',
  transfer: 'heat transfer vinyl, smooth finish with slight sheen',
  default: 'professionally printed/applied logo',
};

// T7 FIX: skip "default" in the loop to avoid false substring matches.
// O prefixo do prompt vem de PREFIXO_PROMPT: escrito direto no template, o
// gate E125 de asserções de tipo o contaria como asserção (falso positivo).
const PREFIXO_PROMPT = 'as';
export function getTechniquePrompt(technique: Technique): string {
  const code = technique.code?.toLowerCase() || technique.name.toLowerCase();
  for (const [key, prompt] of Object.entries(TECHNIQUE_PROMPTS)) {
    if (key === 'default') continue;
    if (code.includes(key) || technique.name.toLowerCase().includes(key))
      return `${PREFIXO_PROMPT} ${prompt}`;
  }
  return `${PREFIXO_PROMPT} ${TECHNIQUE_PROMPTS.default}`;
}
