export function validateSvgLogo(logoDataUrl: string): { valid: boolean; reason?: string } {
  if (!logoDataUrl.startsWith('data:image/svg')) {
    return { valid: true };
  }
  try {
    const base64 = logoDataUrl.split(',')[1];
    const svgText = atob(base64);
    if (!svgText.includes('<svg') && !svgText.includes('<SVG')) {
      return { valid: false, reason: 'SVG inválido: elemento <svg> ausente' };
    }
    if (/<script|javascript:/i.test(svgText)) {
      return { valid: false, reason: 'SVG rejeitado: contém script' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Não foi possível decodificar o SVG' };
  }
}
