export type PageOrientation = "portrait" | "landscape";

export interface PageSetupInput {
  paperSize?: string | null;
  orientation?: string | null;
  marginMm?: number | null;
}

export interface PrintPageSetup {
  css: string | null;
  zoom: number;
  /** The sheet orientation actually used (the operator's choice is honored as-is). */
  orientation: PageOrientation | null;
  paperSize: string | null;
}

const PAPER_SIZES_MM: Record<string, { widthMm: number; heightMm: number }> = {
  A3: { widthMm: 297, heightMm: 420 },
  A4: { widthMm: 210, heightMm: 297 },
  A5: { widthMm: 148, heightMm: 210 },
  A6: { widthMm: 105, heightMm: 148 }
};

const CONTAINER_WIDTH_PATTERN = /\.receipt-container\s*\{[^}]*?width\s*:\s*([\d.]+)\s*mm/i;
const CONTAINER_HEIGHT_PATTERN = /\.receipt-container\s*\{[^}]*?height\s*:\s*([\d.]+)\s*mm/i;

export function normalizePageOrientation(value?: string | null): PageOrientation {
  return (value ?? "").trim().toUpperCase() === "LANDSCAPE" ? "landscape" : "portrait";
}

export function resolvePaperSize(paperSize?: string | null): string | null {
  const paper = (paperSize ?? "").trim().toUpperCase();
  return PAPER_SIZES_MM[paper] ? paper : null;
}

function paperAreaMm2(paper: string): number {
  const dimensions = PAPER_SIZES_MM[paper];
  return dimensions ? dimensions.widthMm * dimensions.heightMm : 0;
}

/**
 * The sheet the job is sent as. When the printer is configured with a larger paper
 * than the ticket (A4 for an A5 receipt), the job keeps the printer's paper and the
 * receipt is drawn on it at its real size, so half sheets can be fed without
 * changing the printer settings.
 */
export function resolvePrintSheet(requested?: string | null, physical?: string | null): string | null {
  const requestedPaper = resolvePaperSize(requested);
  if (!requestedPaper) {
    return null;
  }
  const physicalPaper = resolvePaperSize(physical);
  if (!physicalPaper || physicalPaper === requestedPaper) {
    return requestedPaper;
  }
  return paperAreaMm2(physicalPaper) > paperAreaMm2(requestedPaper) ? physicalPaper : requestedPaper;
}

function parseContainerMm(html: string, pattern: RegExp): number | null {
  const match = pattern.exec(html);
  if (!match?.[1]) {
    return null;
  }
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Reads the authored receipt width (the landscape A5 design is 210mm) from the template CSS. */
export function resolveDesignWidthMm(html: string): number | null {
  return parseContainerMm(html, CONTAINER_WIDTH_PATTERN);
}

/** Reads the authored receipt height (the landscape A5 design is 148mm) from the template CSS. */
export function resolveDesignHeightMm(html: string): number | null {
  return parseContainerMm(html, CONTAINER_HEIGHT_PATTERN);
}

interface ResolvedPage {
  paper: string;
  orientation: PageOrientation;
  marginMm: number;
  pageWidthMm: number;
  pageHeightMm: number;
  contentWidthMm: number;
  contentHeightMm: number;
  designWidthMm: number | null;
  designHeightMm: number | null;
  /** True when the receipt has to be turned 90° because the sheet is too narrow. */
  rotate: boolean;
  zoom: number;
  /** Rotated on the sheet, measured in mm, after zoom. */
  layoutWidthMm: number;
  layoutHeightMm: number;
  offsetXMm: number;
  offsetYMm: number;
}

/**
 * The receipt keeps its authored real size: it is never enlarged beyond it and
 * never turned when it already fits the chosen sheet. It sits at the page
 * start (top-left), so folding or cutting the sheet at the receipt edge leaves
 * a clean A5 receipt. The 90° turn is reserved for sheets narrower than the
 * receipt (A5 portrait), where upright printing would otherwise shrink it.
 */
function resolvePage(
  input: PageSetupInput,
  designWidthMm?: number | null,
  designHeightMm?: number | null
): ResolvedPage | null {
  const paper = resolvePaperSize(input.paperSize);
  const dimensions = paper ? PAPER_SIZES_MM[paper] : undefined;
  if (!paper || !dimensions) {
    return null;
  }

  const designWidth = designWidthMm && designWidthMm > 0 ? designWidthMm : null;
  const designHeight = designHeightMm && designHeightMm > 0 ? designHeightMm : null;

  const orientation = normalizePageOrientation(input.orientation);
  const marginMm = Math.max(0, input.marginMm ?? 10);
  const pageWidthMm = orientation === "landscape" ? dimensions.heightMm : dimensions.widthMm;
  const pageHeightMm = orientation === "landscape" ? dimensions.widthMm : dimensions.heightMm;
  const contentWidthMm = Math.max(1, pageWidthMm - marginMm * 2);
  const contentHeightMm = Math.max(1, pageHeightMm - marginMm * 2);

  let rotate = false;
  let zoom = 1;
  if (designWidth && designHeight) {
    const uprightFit = Math.min(contentWidthMm / designWidth, contentHeightMm / designHeight);
    const turnedFit = Math.min(contentWidthMm / designHeight, contentHeightMm / designWidth);
    rotate = uprightFit < 1 && turnedFit > uprightFit;
    zoom = roundZoom(Math.min(1, rotate ? turnedFit : uprightFit));
  } else if (designWidth) {
    zoom = roundZoom(Math.min(1, contentWidthMm / designWidth));
  } else if (designHeight) {
    zoom = roundZoom(Math.min(1, contentHeightMm / designHeight));
  }

  const designW = designWidth ?? contentWidthMm;
  const designH = designHeight ?? contentHeightMm;
  const layoutWidthMm = (rotate ? designH : designW) * zoom;
  const layoutHeightMm = (rotate ? designW : designH) * zoom;

  return {
    paper,
    orientation,
    marginMm,
    pageWidthMm,
    pageHeightMm,
    contentWidthMm,
    contentHeightMm,
    designWidthMm: designWidth,
    designHeightMm: designHeight,
    rotate,
    zoom,
    layoutWidthMm,
    layoutHeightMm,
    offsetXMm: (contentWidthMm - layoutWidthMm) / 2,
    offsetYMm: (contentHeightMm - layoutHeightMm) / 2
  };
}

function roundZoom(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function mm(value: number): string {
  return String(Math.round(value * 10000) / 10000);
}

function pageRule(page: ResolvedPage): string {
  return `@page { size: ${page.paper} ${page.orientation}; margin: ${page.marginMm}mm; }`;
}

/**
 * Places the container back at the page top-left and turns it 90° clockwise so
 * the turned layout starts at the page edge, then `translate` centres it.
 */
function rotatedContainer(page: ResolvedPage, topMm: number, leftMm: number): string {
  const translateXMm = page.offsetXMm + page.layoutWidthMm;
  return `position: absolute;
    top: ${mm(topMm)}mm;
    left: ${mm(leftMm)}mm;
    margin: 0 !important;
    transform-origin: top left;
    transform: translate(${mm(translateXMm)}mm, ${mm(page.offsetYMm)}mm) rotate(90deg) scale(${page.zoom});`;
}

/**
 * An upright receipt printed on a larger portrait sheet goes onto half sheets fed
 * across the tray (A4 cut in two): the paper in the printer is wider than it is
 * long, so the receipt is turned a quarter anticlockwise into the top of the page.
 * Its head ends up on the left edge, which is the top once the half sheet is held upright.
 */
function isHalfSheetFeed(page: ResolvedPage): boolean {
  const { designWidthMm: width, designHeightMm: height } = page;
  return Boolean(
    page.orientation === "portrait" && width && height && height > width &&
    page.contentWidthMm > width && page.contentWidthMm >= height
  );
}

/**
 * Builds the CSS that overrides any hard-coded `@page` rule in the stored
 * template. The sheet follows the requested orientation; the receipt is drawn
 * at its authored size, upright and anchored at the page start.
 */
export function buildPrintPageSetup(
  input: PageSetupInput,
  designWidthMm?: number | null,
  designHeightMm?: number | null
): PrintPageSetup {
  const page = resolvePage(input, designWidthMm, designHeightMm);
  if (!page) {
    return { css: null, zoom: 1, orientation: null, paperSize: null };
  }

  if (page.rotate) {
    return {
      css: `${pageRule(page)}
@media print {
  /* The unrotated box can be taller than the sheet; without this it adds a second page. */
  html, body {
    height: ${mm(page.contentHeightMm)}mm;
    overflow: hidden;
  }
  /* Makes body the containing block, so that it clips the turned receipt. */
  body {
    position: relative;
  }
  .receipt-container {
    ${rotatedContainer(page, 0, 0)}
  }
}`,
      zoom: page.zoom,
      orientation: page.orientation,
      paperSize: page.paper
    };
  }

  if (isHalfSheetFeed(page)) {
    const width = page.designWidthMm!;
    const height = page.designHeightMm!;
    return {
      css: `${pageRule(page)}
@media print {
  .receipt-container {
    position: absolute;
    top: 0;
    left: 0;
    margin: 0 !important;
    transform-origin: top left;
    transform: translate(${mm((page.contentWidthMm - height) / 2)}mm, ${mm(width)}mm) rotate(-90deg);
  }
}`,
      zoom: 1,
      orientation: page.orientation,
      paperSize: page.paper
    };
  }

  if (page.zoom !== 1) {
    return {
      css: `${pageRule(page)}
@media print {
  .receipt-container {
    zoom: ${page.zoom};
    margin: 0 !important;
  }
}`,
      zoom: page.zoom,
      orientation: page.orientation,
      paperSize: page.paper
    };
  }

  if (page.designWidthMm === null && page.designHeightMm === null) {
    return {
      css: `${pageRule(page)}
@media print {
  .receipt-container {
    width: ${page.contentWidthMm}mm !important;
    height: ${page.contentHeightMm}mm !important;
    margin: 0 auto !important;
  }
  .paper, .report-container, .document-shell {
    width: 100% !important;
    margin: 0 auto !important;
  }
}`,
      zoom: 1,
      orientation: page.orientation,
      paperSize: page.paper
    };
  }

  return {
    css: `${pageRule(page)}
@media print {
  .receipt-container {
    margin: 0 !important;
  }
}`,
    zoom: 1,
    orientation: page.orientation,
    paperSize: page.paper
  };
}

export function buildPreviewPageCss(
  input: PageSetupInput,
  designWidthMm?: number | null,
  designHeightMm?: number | null
): string | null {
  const page = resolvePage(input, designWidthMm, designHeightMm);
  if (!page) {
    return null;
  }

  if (page.designWidthMm === null || page.designHeightMm === null) {
    return `@media screen {
  body { padding: ${page.marginMm}mm; }
  .receipt-container {
    width: ${page.contentWidthMm}mm !important;
    height: ${page.contentHeightMm}mm !important;
    margin: 0 auto !important;
  }
}`;
  }

  if (page.rotate) {
    return `@media screen {
  body {
    position: relative;
    margin: 0 auto;
    width: ${page.pageWidthMm}mm;
    height: ${page.pageHeightMm}mm;
    overflow: hidden;
  }
  .receipt-container {
    ${rotatedContainer(page, page.marginMm, page.marginMm)}
  }
}`;
  }

  return `@media screen {
  body {
    position: relative;
    margin: 0 auto;
    width: ${page.pageWidthMm}mm;
    min-height: ${page.pageHeightMm}mm;
    overflow: hidden;
  }
  .receipt-container {
    zoom: ${page.zoom};
    margin: ${page.marginMm}mm 0 0 ${page.marginMm}mm !important;
  }
}`;
}

export function injectPageSetup(html: string, css: string | null): string {
  if (!css) {
    return html;
  }
  const style = `<style data-page-setup>${css}</style>`;
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${style}</head>`);
  }
  return style + html;
}

export function applyPageSetup(html: string, input: PageSetupInput, target: "print" | "screen"): string {
  const designWidth = resolveDesignWidthMm(html);
  const designHeight = resolveDesignHeightMm(html);
  const css =
    target === "print"
      ? buildPrintPageSetup(input, designWidth, designHeight).css
      : buildPreviewPageCss(input, designWidth, designHeight);
  return injectPageSetup(html, css);
}
