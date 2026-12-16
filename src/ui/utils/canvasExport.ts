import { toPng, toSvg } from 'html-to-image';

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadBinaryFile(filename: string, bytes: Uint8Array, mime = 'application/octet-stream') {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const EXCLUDED_EXPORT_SELECTOR =
  '.react-flow__controls, .react-flow__minimap, .react-flow__panel, .react-flow__attribution, .pointer-events-none.z-40';

function shouldIncludeExportNode(node: Node): boolean {
  if (node instanceof Element && node.matches(EXCLUDED_EXPORT_SELECTOR)) {
    return false;
  }
  return true;
}

export async function exportCanvasElement(
  element: HTMLElement | null,
  format: 'png' | 'svg',
  filename: string,
  backgroundColor: string
): Promise<boolean> {
  if (!element) return false;
  const options =
    format === 'png'
      ? { backgroundColor, pixelRatio: 2, filter: shouldIncludeExportNode }
      : { backgroundColor, filter: shouldIncludeExportNode };

  const render = (opts: typeof options & { skipFonts?: boolean }) =>
    format === 'png' ? toPng(element, opts) : toSvg(element, opts);

  let dataUrl: string;
  try {
    dataUrl = await render(options);
  } catch {
    try {
      dataUrl = await render({ ...options, skipFonts: true });
    } catch {
      return false;
    }
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${filename}.${format}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}
