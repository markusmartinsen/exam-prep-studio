import JSZip from "jszip";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

// Splits plain text or Markdown into structured { heading, content } sections
export function parseRawText(rawText, fallbackTitle = "General Notes") {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const sections = [];
  let currentHeading = fallbackTitle;
  let buffer = [];

  const flush = () => {
    const content = buffer.join("\n").trim();
    if (content.length > 15) {
      sections.push({ heading: currentHeading, content });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const mdHeading = trimmed.match(/^#{1,4}\s+(.+)/);
    const shortHeader =
      trimmed.length > 3 &&
      trimmed.length < 70 &&
      trimmed.endsWith(":") &&
      !trimmed.startsWith("-");

    if (mdHeading) {
      flush();
      currentHeading = mdHeading[1].trim();
    } else if (shortHeader) {
      flush();
      currentHeading = trimmed.slice(0, -1).trim();
    } else {
      buffer.push(line);
    }
  }
  flush();

  if (sections.length === 0) {
    return normalized
      .split(/\n\s*\n/)
      .filter((chunk) => chunk.trim().length > 15)
      .map((chunk, i) => ({
        heading: `${fallbackTitle} (Part ${i + 1})`,
        content: chunk.trim(),
      }));
  }

  return sections;
}

// Extracts text per slide from a PowerPoint (.pptx) archive
async function parsePptx(file) {
  const zip = await JSZip.loadAsync(file);
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/)[1], 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/)[1], 10);
      return numA - numB;
    });

  const parser = new DOMParser();
  const sections = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const xmlStr = await zip.files[slidePaths[i]].async("string");
    const xmlDoc = parser.parseFromString(xmlStr, "application/xml");
    const textNodes = Array.from(xmlDoc.getElementsByTagNameNS("*", "t"))
      .map((node) => node.textContent.trim())
      .filter(Boolean);

    if (textNodes.length === 0) continue;

    const heading = textNodes[0].length <= 85 ? textNodes[0] : `Slide ${i + 1}`;
    const body =
      textNodes.length > 1 ? textNodes.slice(1).join(" ") : textNodes[0];

    sections.push({
      heading: `Slide ${i + 1}: ${heading}`,
      content: body,
    });
  }

  return sections;
}

// Extracts text per page from a PDF file
async function parsePdf(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const sections = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const text = textContent.items
      .map((item) => item.str)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    if (text.length > 20) {
      sections.push({
        heading: `Page ${pageNum}`,
        content: text,
      });
    }
  }

  return sections;
}

export async function parseFile(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  const baseName = file.name.replace(/\.[^/.]+$/, "");

  if (ext === "txt" || ext === "md") {
    const text = await file.text();
    return { sourceType: ext, sections: parseRawText(text, baseName) };
  }

  if (ext === "pptx") {
    const sections = await parsePptx(file);
    return { sourceType: "pptx", sections };
  }

  if (ext === "pdf") {
    const sections = await parsePdf(file);
    return { sourceType: "pdf", sections };
  }

  throw new Error(
    `Unsupported file type ".${ext}". Use .txt, .md, .pdf, or .pptx.`
  );
}