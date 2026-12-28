import { getCorsHeaders } from "../_shared/cors.ts";
import { authenticateRequest, authErrorResponse } from "../_shared/auth.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { parseBodyWithSchema, z } from "../_shared/zod-validate.ts";
import { type FieldIssue, zodErrorToFieldIssues } from "../_shared/contracts/errors.ts";
import { assertSwitchEnabled } from "../_shared/kill_switch.ts";
import {
  allowedFetchHosts, fetchBytes as guardedFetchBytes, ImageFetchError, isAllowedFetchHost, MAX_IMAGE_BYTES,
} from "./fetch-guard.ts";
import { checkProductDimensions, logoSizePx, MISSING_DIMENSIONS_ERROR_CODE } from "./geometry.ts";
// Tetos de ENTRADA (corpo e lote) em módulo testável — ver limits.ts. O teto de
// TAMANHO DE IMAGEM não vem de lá: já é o MAX_IMAGE_BYTES do fetch-guard acima.
import {
  MAX_BATCH_AREAS, MAX_BODY_BYTES, PayloadTooLargeError, batchExceedsLimit, readBodyTextCapped,
} from "./limits.ts";

// ─ Types ─────────────────────────────────────────────────────────────────

interface GenerateMockupBody {
  productImageUrl?: string;
  logoBase64?: string;
  logoUrl?: string;
  // techniqueName/techniquePrompt are echoed back as metadata only — this function
  // is a deterministic canvas compositor (the AI/"nano-banana" route was removed),
  // so the prompt has NO visual effect. Kept for response provenance/back-compat.
  techniqueName?: string;
  techniquePrompt?: string;
  // areaName is sent by the client for multi-area batch tracking; the edge function
  // does not use it internally (single-area compositor) but declaring it prevents
  // implicit `any` in the parsed body and documents the full client contract.
  areaName?: string;
  // Lote declarado: o cliente dispara uma invocação por área
  // (mockupGenerationService) em paralelo, então um chamador que declare o lote
  // inteiro manda a lista aqui. Acima de MAX_BATCH_AREAS a requisição é recusada
  // ANTES de qualquer fetch/composição (ver handler).
  areas?: unknown;
  positionX?: number;
  positionY?: number;
  logoWidthCm?: number;
  logoHeightCm?: number;
  logoRotation?: number;
  logoScale?: number;
  productName?: string;
  // AUDIT 2026-06-17 / 2026-11-15 — WYSIWYG: a edge usa a MESMA geometria do editor
  // (src/lib/mockup-geometry.ts, replicada em ./geometry.ts). productWidthCm/HeightCm
  // são as dimensões REAIS do produto (cm) e são OBRIGATÓRIAS: com uma só, a outra é
  // inferida como no editor; sem nenhuma, o handler recusa (422 missing_dimensions) em
  // vez de supor um produto de 8×20 cm — o cliente aplica o mesmo portão antes de
  // invocar. productFractionX/Y é a fração da imagem ocupada pelo produto (0..1);
  // ausente ⇒ default do cliente (0.85, ver DEFAULT_PRODUCT_FRACTION em ./geometry.ts).
  productWidthCm?: number;
  productHeightCm?: number;
  productFractionX?: number;
  productFractionY?: number;
}

// Tipos do body — coerce nos numéricos porque clientes antigos enviam
// strings; o que nem assim couber é recusado com 422 dizendo o campo.
const mockupBodySchema = z.object({
  productImageUrl: z.string().max(4096).optional(),
  // Mesmo teto do base64ToBytes (MAX_IMAGE_BYTES=15MiB decodificados):
  // 15*1024*1024 * 4/3 ≈ 20.971.520 chars + margem p/ prefixo data URL.
  logoBase64: z.string().max(21_000_000).optional(),
  logoUrl: z.string().max(4096).optional(),
  techniqueName: z.string().max(200).optional(),
  techniquePrompt: z.string().max(8000).optional(),
  areaName: z.string().max(200).optional(),
  // `z.unknown()` de propósito: um `areas` malformado (objeto, string) não pode
  // derrubar o safeParse inteiro — `batchExceedsLimit` já só conta array.
  areas: z.unknown().optional(),
  positionX: z.coerce.number().finite().optional(),
  positionY: z.coerce.number().finite().optional(),
  logoWidthCm: z.coerce.number().finite().optional(),
  logoHeightCm: z.coerce.number().finite().optional(),
  logoRotation: z.coerce.number().finite().optional(),
  logoScale: z.coerce.number().finite().optional(),
  productName: z.string().max(500).optional(),
  productWidthCm: z.coerce.number().finite().optional(),
  productHeightCm: z.coerce.number().finite().optional(),
  productFractionX: z.coerce.number().finite().optional(),
  productFractionY: z.coerce.number().finite().optional(),
}).passthrough();

// ─ Validation ──────────────────────────────────────────────────────────────

/** Campo do corpo a que cada recusa se refere, para `fields[]`. */
const FIELD_BY_ERROR_CODE: Record<string, string> = {
  BATCH_TOO_LARGE: "areas",
  PRODUCT_URL_UNFETCHABLE: "productImageUrl",
  [MISSING_DIMENSIONS_ERROR_CODE]: "productWidthCm",
  LOGO_REQUIRED: "logoBase64",
  SVG_NOT_SUPPORTED: "logoBase64",
  LOGO_TOO_LARGE: "logoBase64",
};

function validationError(
  message: string,
  corsHeaders: Record<string, string>,
  errorCode?: string,
  /** 400 por padrão; o portão de medidas usa 422 (mesmo status do cliente). */
  status = 400,
): Response {
  const fields: FieldIssue[] = [{
    path: FIELD_BY_ERROR_CODE[errorCode ?? ""] ?? "$",
    message,
    code: errorCode ?? "custom",
  }];
  return new Response(
    JSON.stringify({ error: "validation_failed", errorCode, message, code: "validation_failed", fields }),
    { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

// C-4: corpo acima de MAX_BODY_BYTES é recusado ANTES de parsear/processar, com
// status próprio (413) e corpo estruturado — nunca 200 com erro dentro.
function bodyTooLargeResponse(
  corsHeaders: Record<string, string>,
  limitBytes: number,
): Response {
  return new Response(
    JSON.stringify({
      error: "payload_too_large",
      errorCode: "BODY_TOO_LARGE",
      message: `Corpo da requisição acima do limite de ${limitBytes} bytes.`,
      limit_bytes: limitBytes,
    }),
    { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

// ─ SSRF hardening ────────────────────────────────────────────────────────────
// AUDIT 2026-06-17: this function fetches arbitrary productImageUrl / logoUrl
// values supplied by the caller. Without egress controls that is a Server-Side
// Request Forgery vector — a caller could aim the URL at cloud metadata
// (169.254.169.254), loopback, or RFC1918 hosts and read internal responses.
// We now reject private/reserved/internal targets UNCONDITIONALLY (independent of
// the allowlist), covering IPv4, IPv6, IPv4-mapped IPv6, and decimal/hex IP
// obfuscation. The MOCKUP_FETCH_ALLOWED_HOSTS allowlist (mandatory; default = the
// project's Supabase host, see fetch-guard.ts) narrows egress to known hosts.
// NOTE: this blocks IP *literals* and obvious internal hostnames; it does not on
// its own stop DNS-rebinding (a public name that resolves to a private IP).
// Setting MOCKUP_FETCH_ALLOWED_HOSTS to the real product/logo CDNs closes that gap.
function isBlockedV4(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return true;
  const [a, b, c] = p;
  if (a === 0 || a === 10 || a === 127) return true;        // this-host / RFC1918-10 / loopback
  if (a === 100 && b >= 64 && b <= 127) return true;        // CGNAT 100.64/10
  if (a === 169 && b === 254) return true;                  // link-local + cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;         // RFC1918 172.16/12
  if (a === 192 && b === 168) return true;                  // RFC1918 192.168/16
  if (a === 192 && b === 0 && c === 0) return true;         // 192.0.0.0/24
  if (a === 198 && (b === 18 || b === 19)) return true;     // benchmarking 198.18/15
  if (a >= 224) return true;                                // multicast / reserved
  return false;
}
// Reduce an IPv4-mapped IPv6 address to its dotted IPv4, handling BOTH the decimal
// form (::ffff:127.0.0.1) and the hex form the URL parser normalises to (::ffff:7f00:1).
function v4FromMapped(ip: string): string | null {
  let m = ip.match(/:ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) return `${+m[1]}.${+m[2]}.${+m[3]}.${+m[4]}`;
  m = ip.match(/:ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (m) {
    const hi = parseInt(m[1], 16), lo = parseInt(m[2], 16);
    return `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
  }
  return null;
}
function isBlockedHost(hostname: string): boolean {
  const h = (hostname || "").toLowerCase().trim().replace(/\.$/, "");
  if (h === "") return true;
  if (h === "localhost" || h.endsWith(".localhost") || h === "localhost.localdomain") return true;
  if (h === "metadata" || h === "metadata.google.internal" || h.endsWith(".internal")) return true;
  if (h.includes(":")) { // IPv6 literal
    const ip = h.replace(/^\[/, "").replace(/\]$/, "");
    if (ip === "::1" || ip === "::") return true;
    if (ip.startsWith("fe80")) return true;                 // link-local
    if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // ULA fc00::/7
    const mapped = v4FromMapped(ip);
    if (mapped) return isBlockedV4(mapped);
    return false;                                            // global-unicast v6 allowed
  }
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) return isBlockedV4(h);
  if (/^(0x[0-9a-f]+|\d+)$/i.test(h)) return true;           // decimal/hex IP obfuscation
  return false;                                              // DNS hostname — allowlist handles the rest
}

// Single egress gate: valid http(s) scheme + not an internal/blocked target +
// (optionally) within the MOCKUP_FETCH_ALLOWED_HOSTS allowlist. Replaces the old
// isValidHttpUrl + hostAllowed pair (which allowed ALL hosts when the env was unset).
function isFetchableUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  let u: URL;
  try { u = new URL(value); } catch { return false; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (isBlockedHost(u.hostname)) {
    console.warn(`[generate-mockup] blocked SSRF-unsafe host: ${u.hostname}`);
    return false;
  }
  // Allowlist obrigatória: env ausente = default restrito (host Supabase do projeto), nunca tudo.
  if (!isAllowedFetchHost(u.hostname, allowedFetchHosts())) {
    console.warn(`[generate-mockup] host not in MOCKUP_FETCH_ALLOWED_HOSTS: ${u.hostname}`);
    return false;
  }
  return true;
}

// SVG cannot be rasterised by createImageBitmap in the Deno edge runtime, so it must
// be rejected up-front with an actionable, machine-readable error code.
function looksLikeSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, 512))
    .toLowerCase();
  return head.includes("<svg") || (head.includes("<?xml") && head.includes("svg"));
}

function svgError(corsHeaders: Record<string, string>): Response {
  return validationError(
    "Logos SVG não são suportados. Use PNG ou JPG.",
    corsHeaders,
    "SVG_NOT_SUPPORTED",
  );
}

// ─ Image helpers ────────────────────────────────────────────────────────────

// MAX_IMAGE_BYTES (cap de memória) e o download vivem em ./fetch-guard.ts: redirect
// manual, com CADA hop revalidado pelo gate completo (SSRF + allowlist) acima.
function fetchBytes(url: string, ms = 14_000): Promise<Uint8Array> {
  return guardedFetchBytes(url, ms, isFetchableUrl);
}

function base64ToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

// ─ Canvas composition ───────────────────────────────────────────────────────

const CANVAS_PX = 1024;
// O tamanho da logo vem de ./geometry.ts (`cmParaPx`/`logoSizePx`) — a MESMA
// fórmula do editor, inclusive o mínimo de 40 px, a inferência de uma dimensão
// a partir da outra e a estimativa 8×20 cm quando não há nenhuma (fallback). Não
// existe mais aqui o produto-referência de 20 cm (que enchia o canvas) nem o
// mínimo de 8 px. A sanitização de cm ≤ 0 e o teto proporcional de absurdo
// (MAX_LOGO_PX) seguem em ./geometry.ts.

// BUG-A13 FIX (26/05/2026): OffscreenCanvas pode não estar disponível em todos
// os runtimes Deno Edge. Adicionado try/catch específico com mensagem clara.
// BUG-A15 FIX (26/05/2026): Substituídas declarações `var` por `const`/`let`
// dentro de compositeImages() (era código de era antes do ES6).
async function compositeImages(
  productBytes: Uint8Array,
  logoBytes: Uint8Array,
  posXPct: number,
  posYPct: number,
  logoWidthCm: number,
  logoHeightCm: number,
  rotDeg: number,
  scalePct: number,
  productWidthCm?: number,
  productHeightCm?: number,
  fractionX?: number,
  fractionY?: number,
): Promise<Blob> {
  // BUG-A13 FIX: Guard explícito para OffscreenCanvas indisponível
  if (typeof OffscreenCanvas === "undefined") {
    throw new Error(
      "OffscreenCanvas não está disponível neste runtime. " +
      "A função generate-mockup requer Deno com suporte a Canvas. " +
      "Verifique se a edge function está com a flag --unstable-canvas ativada."
    );
  }

  const canvas = new OffscreenCanvas(CANVAS_PX, CANVAS_PX);
  // deno-lint-ignore no-explicit-any
  const ctx = canvas.getContext("2d") as any;
  if (!ctx) throw new Error("OffscreenCanvas 2d context unavailable");

  const [prodBmp, logoBmp] = await Promise.all([
    // deno-lint-ignore no-explicit-any
    createImageBitmap(new Blob([productBytes as unknown as any])),
    // deno-lint-ignore no-explicit-any
    createImageBitmap(new Blob([logoBytes as unknown as any])),
  ]);

  // Decompression-bomb guard: a small file can decode to an enormous pixel buffer.
  // Reject anything beyond ~40 MP before it is rasterised onto the canvas.
  const MAX_BITMAP_PIXELS = 40_000_000;
  if (
    prodBmp.width * prodBmp.height > MAX_BITMAP_PIXELS ||
    logoBmp.width * logoBmp.height > MAX_BITMAP_PIXELS
  ) {
    prodBmp.close?.();
    logoBmp.close?.();
    throw new Error("Image dimensions exceed the maximum allowed (decompression-bomb guard).");
  }

  // BUG-A15 FIX: const/let em vez de var
  // AUDIT 2026-06-17 — WYSIWYG parity: the on-screen preview (LogoPreviewCanvas)
  // renders the product with `object-contain` on a neutral background and positions
  // the logo as a percentage of that full square frame. The previous cover-fill crop
  // here zoomed/cropped the product, so the generated mockup did NOT match the
  // preview and the logo's %-position drifted (worst on non-square products: mugs,
  // pens, bottles). Switch to contain + white letterbox so the output mirrors the
  // preview frame and nothing on the product gets cropped.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CANVAS_PX, CANVAS_PX);
  const pa = prodBmp.width / prodBmp.height;
  let dw = CANVAS_PX, dh = CANVAS_PX, dx = 0, dy = 0;
  if (pa > 1) { dh = CANVAS_PX / pa; dy = (CANVAS_PX - dh) / 2; }
  else        { dw = CANVAS_PX * pa; dx = (CANVAS_PX - dw) / 2; }
  ctx.drawImage(prodBmp, 0, 0, prodBmp.width, prodBmp.height, dx, dy, dw, dh);

  // Logo -- positioned, rotated, scaled.
  // O tamanho vem de logoSizePx (./geometry.ts): a MESMA fórmula do editor, sobre
  // o MESMO contain rect (dw×dh) do produto calculado acima — é isso que faz a logo
  // renderizada bater com a que o vendedor posicionou na tela. Sem dimensões reais,
  // geometry.ts usa a estimativa 8×20 cm do editor (mesmo fallback da tela).
  const cx = (posXPct / 100) * CANVAS_PX;
  const cy = (posYPct / 100) * CANVAS_PX;
  const { lw, lh } = logoSizePx({
    renderedImgW: dw,
    renderedImgH: dh,
    logoWidthCm,
    logoHeightCm,
    productWidthCm,
    productHeightCm,
    fractionX,
    fractionY,
    scalePct,
  });
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotDeg * Math.PI) / 180);
  ctx.drawImage(logoBmp, -lw / 2, -lh / 2, lw, lh);
  ctx.restore();

  return await canvas.convertToBlob({ type: "image/png" });
}

// ─ Handler ─────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const killResponse = await assertSwitchEnabled("edge_generate_mockup", req, corsHeaders);
  if (killResponse) return killResponse;

  let auth: Awaited<ReturnType<typeof authenticateRequest>>;
  try { auth = await authenticateRequest(req); }
  catch (e) { return authErrorResponse(e, corsHeaders); }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  let body: GenerateMockupBody;
  try {
    // C-4: corpo lido com TETO e contagem de bytes (MAX_BODY_BYTES) — recusa 413
    // antes de parsear/processar, em vez de bufferizar um JSON de tamanho livre.
    // Sem stream (corpo ausente) a leitura padrão devolve "" e mantém o 400 de JSON
    // inválido — e é ela que mantém a edge classificada como body-accepting pelas
    // heurísticas do portão (req.json/req.text), que audita a dívida de validação.
    const raw = req.body ? await readBodyTextCapped(req, MAX_BODY_BYTES) : await req.text();
    const parsed = await parseBodyWithSchema(req, mockupBodySchema, corsHeaders, {
      prereadBody: raw,
      legacy: {
        json: { error: "validation_failed", message: "Request body must be valid JSON" },
        // `message` vai para a tela do vendedor: precisa dizer qual campo errou.
        validation: (err) => {
          const [first] = zodErrorToFieldIssues(err);
          return {
            error: "validation_failed",
            errorCode: "INVALID_FIELD",
            message: `${first.path}: ${first.message}`,
          };
        },
      },
    });
    if ("error" in parsed) return parsed.error;
    body = parsed.data as GenerateMockupBody;
  } catch (e) {
    if (e instanceof PayloadTooLargeError) return bodyTooLargeResponse(corsHeaders, e.limitBytes);
    return validationError("Request body must be valid JSON", corsHeaders);
  }

  // C-4: lote declarado acima do teto é recusado antes de qualquer fetch/composição,
  // para um chamador não multiplicar memória e CPU por N áreas em paralelo.
  if (batchExceedsLimit(body.areas))
    return validationError(
      `No máximo ${MAX_BATCH_AREAS} áreas por lote.`,
      corsHeaders,
      "BATCH_TOO_LARGE",
    );

  // isFetchableUrl unifies scheme validation + SSRF blocking + mandatory allowlist.
  if (!isFetchableUrl(body.productImageUrl))
    return validationError(
      "productImageUrl é obrigatória, deve ser http(s) e não pode apontar para um host interno/bloqueado.",
      corsHeaders,
      "PRODUCT_URL_UNFETCHABLE",
    );

  // Sem dimensões REAIS do produto o servidor recusa: o editor estima 8×20 cm só
  // para desenhar na tela, mas o mockup entregue ao cliente não pode sair com medida
  // inventada. 422 antes de qualquer fetch/download — mesmo código/status que o
  // cliente já usa para recusar na UI (MISSING_DIMENSIONS_REFUSAL em
  // src/hooks/mockup/mockupGeneratorModel.ts).
  const dimensionsGate = checkProductDimensions(body.productWidthCm, body.productHeightCm);
  if (!dimensionsGate.ok)
    return validationError(
      dimensionsGate.message,
      corsHeaders,
      dimensionsGate.errorCode,
      dimensionsGate.status,
    );

  // A logo arrives either as inline base64 OR as a fetchable URL (same egress gate).
  const hasLogo = !!body.logoBase64 || isFetchableUrl(body.logoUrl);
  if (!hasLogo)
    return validationError(
      "Forneça logoBase64 ou um logoUrl http(s) válido e acessível (não interno/bloqueado).",
      corsHeaders,
      "LOGO_REQUIRED",
    );

  // G1: reject SVG data URLs before any fetch/decode work.
  if (body.logoBase64 && /^data:image\/svg/i.test(body.logoBase64.trim()))
    return svgError(corsHeaders);

  // Bound the inline logo BEFORE decoding it (base64 inflates ~4/3 vs. the raw bytes),
  // so an oversized data: URL can't exhaust memory in base64ToBytes/createImageBitmap.
  // Invariante: MAX_BODY_BYTES é DERIVADO de MAX_IMAGE_BYTES (ver limits.ts), então o
  // teto do corpo nunca recusa com 413 um logo inline que este teto aqui aceita.
  if (body.logoBase64 && body.logoBase64.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 64)
    return validationError(
      "Logo é muito grande. Envie uma imagem menor.",
      corsHeaders,
      "LOGO_TOO_LARGE",
    );

  const posX    = Math.max(0, Math.min(100, body.positionX ?? 50));
  const posY    = Math.max(0, Math.min(100, body.positionY ?? 50));
  // Logo size is no longer pre-reduced to a /20 ratio here. We forward the raw cm
  // (with defaults) and let logoSizePx() inside compositeImages convert cm→px
  // using the product's contain rect, so the result matches the preview (WYSIWYG).
  const logoWidthCm  = body.logoWidthCm  ?? 5;
  const logoHeightCm = body.logoHeightCm ?? 3;
  // Sanitize rotation like the other geometry fields: a NaN/Infinity/non-number from a
  // malformed or older payload would put ctx.rotate() into an invalid state and corrupt
  // the canvas while still returning 200. Clamp to a finite [-360, 360] range.
  const rotationRaw = Number(body.logoRotation ?? 0);
  const rotation = Number.isFinite(rotationRaw) ? Math.max(-360, Math.min(360, rotationRaw)) : 0;
  const scale    = Math.max(10, Math.min(300, body.logoScale ?? 100));

  const t0 = Date.now();

  try {
    // G10: fetch product image and logo in parallel (was a sequential waterfall up to ~24s).
    const [prodSettled, logoSettled] = await Promise.allSettled([
      fetchBytes(body.productImageUrl!, 12_000),
      (async () =>
        body.logoBase64 ? base64ToBytes(body.logoBase64) : await fetchBytes(body.logoUrl!, 12_000))(),
    ]);

    // Motivo técnico (host/status/hop) SÓ no log do servidor; o cliente recebe texto genérico.
    const why = (r: unknown) => (r instanceof ImageFetchError ? r.detail : String(r));
    if (prodSettled.status === "rejected") {
      console.error("[generate-mockup] product image unavailable:", why(prodSettled.reason));
      return new Response(
        JSON.stringify({
          error: "product_image_unavailable",
          message: "Não foi possível baixar a imagem do produto.",
        }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (logoSettled.status === "rejected") {
      console.error("[generate-mockup] logo unavailable:", why(logoSettled.reason));
      return new Response(
        JSON.stringify({
          error: "logo_unavailable",
          message: "Não foi possível processar o logo.",
        }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const productBytes = prodSettled.value;
    const logoBytes = logoSettled.value;

    // G1: reject SVG content that slipped in via a URL fetch.
    if (looksLikeSvg(productBytes) || looksLikeSvg(logoBytes)) return svgError(corsHeaders);

    // G4: this is canvas composition (no AI). The name reflects the total time budget.
    if (Date.now() - t0 > 20_000) {
      return new Response(
        JSON.stringify({ error: "composition_timeout", message: "Tempo limite excedido" }),
        { status: 504, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    let compositeBlob: Blob;
    try {
      compositeBlob = await compositeImages(
        productBytes, logoBytes, posX, posY, logoWidthCm, logoHeightCm, rotation, scale,
        body.productWidthCm, body.productHeightCm, body.productFractionX, body.productFractionY,
      );
    } catch (e) {
      console.error("[generate-mockup] canvas error:", e);
      // BUG-A13 FIX: distingue erro de canvas indisponível de erro de composição
      const msg = (e as Error).message;
      const isRuntimeError = msg.includes("OffscreenCanvas não está disponível");
      return new Response(
        JSON.stringify({
          error: isRuntimeError ? "canvas_runtime_unavailable" : "composition_failed",
          message: msg,
        }),
        { status: isRuntimeError ? 501 : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Idempotency-Key (cliente, safeInvokeCall) → caminho determinístico:
    // um retry da mesma operação regrava o MESMO arquivo em vez de criar
    // um segundo objeto órfão no storage. Sem a key, comportamento antigo.
    // O caminho usa digest da key crua — sanitizar/truncar colapsaria
    // keys distintas ("a.b" e "ab") no mesmo objeto e o upsert
    // sobrescreveria a imagem de outra geração.
    const rawIdemKey = req.headers.get("idempotency-key") ?? "";
    let filePath: string;
    if (rawIdemKey) {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(rawIdemKey),
      );
      const hex = Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      filePath = `${auth.userId}/mockups/idem-${hex.slice(0, 32)}.png`;
    } else {
      filePath = `${auth.userId}/mockups/${Date.now()}-${crypto.randomUUID()}.png`;
    }
    const { error: upErr } = await supabase.storage
      .from("mockup-assets")
      .upload(filePath, await compositeBlob.arrayBuffer(), {
        contentType: "image/png",
        upsert: rawIdemKey.length > 0,
      });

    if (upErr) {
      console.error("[generate-mockup] storage upload error:", upErr);
      return new Response(
        JSON.stringify({ error: "storage_upload_failed", message: upErr.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // P0 #5: bucket mockup-assets é privado — getPublicUrl() devolveria uma URL
    // que o navegador nunca consegue buscar. A URL assinada (7 dias, mesmo prazo
    // documentado em docs/PLANO_MOCKUP_50_ETAPAS_2026-10-08.md etapa 34 para
    // "compartilhar") cobre a prévia imediata no app; a exibição posterior no
    // histórico sempre re-assina a partir do caminho (ver extractMockupStoragePath).
    const { data: urlData, error: signErr } = await supabase.storage
      .from("mockup-assets")
      .createSignedUrl(filePath, 7 * 24 * 60 * 60);
    const mockupUrl = urlData?.signedUrl;
    if (signErr || !mockupUrl) {
      console.error("[generate-mockup] sign url error:", signErr);
      return new Response(
        JSON.stringify({ error: "url_resolution_failed" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const ms = Date.now() - t0;
    console.log(`[generate-mockup] ok user=${auth.userId} ms=${ms}`);

    return new Response(
      JSON.stringify({
        ok: true,
        mockupUrl,
        mockup_url: mockupUrl,
        mockup_id: filePath.split("/").pop()?.replace(".png", "") ?? null,
        generated_at: new Date().toISOString(),
        generation_ms: ms,
        technique: body.techniqueName ?? "custom",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );

  } catch (err: unknown) {
    console.error("[generate-mockup] unhandled error:", err);
    return new Response(
      JSON.stringify({ error: "internal_error", message: err instanceof Error ? err.message : "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
