import type { CommunityMetrics } from './community-analytics';
import { people } from '@/data/people';
export interface ReportBrand { name: string; host: string; dateLabel: string; primary: string; accent: string; logo?: string; shareUrl?: string }

/** The public snapshot intentionally excludes names, quotes, profile texts and internal IDs. */
export function anonymousSnapshot(metrics: CommunityMetrics): CommunityMetrics {
  return {
    ...metrics,
    stages: metrics.stages.map((stage) => ({ ...stage, people: [] })),
    dreams: [], gives: [], attention: [], connectors: [], stories: [],
    dreamThemes: metrics.dreamThemes.map((theme) => ({ ...theme, examples: [] })),
    giveThemes: metrics.giveThemes.map((theme) => ({ ...theme, examples: [] })),
  };
}

/** Privacy-safe, vector-drawn two-page report; no message, profile, or raw dream texts. */
export async function createImpactReport(metrics: CommunityMetrics, brand: ReportBrand): Promise<import('jspdf').jsPDF> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const primary = /^#[0-9a-f]{6}$/i.test(brand.primary) ? brand.primary : '#1F6B66';
  const accent = /^#[0-9a-f]{6}$/i.test(brand.accent) ? brand.accent : primary;
  const safe = (text: string) => text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/[^\x20-\x7e\n]/g, '');
  let y = 22;
  const paragraph = (text: string, size = 10, maxWidth = 174) => {
    pdf.setFontSize(size); pdf.setTextColor('#343434');
    const lines = pdf.splitTextToSize(safe(text), maxWidth);
    pdf.text(lines, 18, y);
    y += lines.length * size * 0.43 + 4;
  };
  const heading = (text: string) => {
    pdf.setFont('helvetica', 'bold'); pdf.setTextColor(primary); pdf.setFontSize(13);
    pdf.text(safe(text), 18, y); y += 8; pdf.setFont('helvetica', 'normal');
  };
  const footer = (page: number) => {
    pdf.setDrawColor('#dddddd'); pdf.line(18, 279, 192, 279);
    pdf.setFontSize(8); pdf.setTextColor('#666666');
    pdf.text('Browser-local demo data. Self-reported progress, not verified outcomes.', 18, 285);
    pdf.text(`${page} / 2`, 192, 285, { align: 'right' });
  };
  if (brand.logo) {
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image(); element.onload = () => resolve(element); element.onerror = reject; element.src = brand.logo!;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 360; canvas.height = Math.max(1, Math.round(360 * image.naturalHeight / image.naturalWidth));
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      const h = Math.min(15, 35 * image.naturalHeight / image.naturalWidth);
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 18, 12, 35, h);
      y = 35;
    } catch { /* Missing optional logo does not prevent the report; identity stays in text. */ }
  }
  pdf.setFont('helvetica', 'bold');
  paragraph(`${brand.name} | Community impact`, 19);
  pdf.setFont('helvetica', 'normal');
  paragraph(`${brand.dateLabel} - ${metrics.rangeLabel} - Hosted by ${brand.host}`, 9);
  paragraph(metrics.summary, 9);
  const numbers = [['Joined', metrics.joined], ['Matched', metrics.matched], ['Talking', metrics.talking], ['Got help', metrics.gotHelp]] as const;
  numbers.forEach(([label, value], index) => {
    const x = 18 + index * 44;
    pdf.setTextColor(primary); pdf.setFontSize(24); pdf.text(String(value), x, y + 6);
    pdf.setTextColor('#555555'); pdf.setFontSize(9); pdf.text(label, x, y + 13);
  });
  y += 26;
  heading('Did people get what they came for?');
  paragraph(metrics.funnelTakeaway, 9);
  for (const [index, stage] of metrics.stages.entries()) {
    pdf.setFontSize(8); pdf.setTextColor('#333333');
    pdf.text(safe(stage.label), 18, y + 3);
    pdf.setFillColor(primary);
    const width = metrics.joined ? 72 * stage.count / metrics.joined : 0;
    if (width) pdf.roundedRect(84, y - 1, Math.min(72, width), 5, 1, 1, 'F');
    pdf.text(`${stage.count} people (${metrics.joined ? Math.round(stage.count / metrics.joined * 100) : 0}%)`, 164, y + 3);
    y += index === 4 ? 9 : 7;
  }
  y += 5; heading('What people want and can offer');
  paragraph(metrics.supplyTakeaway, 9);
  const max = Math.max(1, ...metrics.categories.flatMap((row) => [row.wanted, row.offered]));
  for (const category of metrics.categories) {
    pdf.setFontSize(8); pdf.setTextColor('#444444');
    pdf.text(safe(category.label), 18, y + 2);
    pdf.setFillColor(accent); if (category.wanted) pdf.rect(82, y - 2, category.wanted / max * 40, 3, 'F');
    pdf.setFillColor(primary); if (category.offered) pdf.rect(132, y - 2, category.offered / max * 40, 3, 'F');
    pdf.text(`${category.wanted} wanted`, 82, y + 4); pdf.text(`${category.offered} offered`, 132, y + 4);
    y += 8;
  }
  footer(1); pdf.addPage(); y = 22;
  heading('What people are working toward');
  paragraph(metrics.themeTakeaway, 10);
  for (const theme of metrics.dreamThemes.slice(0, 5)) paragraph(`${theme.label} - ${theme.count} dreams`, 11);
  y += 6; heading('Stories approved for this report');
  const approved = metrics.stories.filter((story) => story.approved).slice(0, 3);
  // Edited stories are free text and may contain names. Redact every known member name
  // and short-name variant; organizer still reviews the anonymized report.
  const names = [...new Set([...people.flatMap((person) => [person.name, ...person.name.split(' ')]), ...metrics.stages.flatMap((stage) => stage.people.map((person) => person.name)), ...metrics.connectors.map((person) => person.name)])].filter(Boolean);
  const redact = (text: string) => {
    let result = text;
    for (const name of names.sort((a, b) => b.length - a.length)) {
      const variants = [name, name.split(' ')[0]].filter((part) => part.length > 1);
      for (const value of variants) {
        const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        result = result.replace(new RegExp(`\\b${escaped}(?=\\W|$)`, 'gi'), 'a community member');
      }
    }
    return result;
  };
  if (!approved.length) paragraph('No stories have been approved for this report yet.', 10);
  for (const story of approved) {
    const text = redact(story.text).slice(0, 400);
    paragraph(text, 9);
    y += 4;
  }
  y += 5; heading('Are the connections continuing?'); paragraph(metrics.activityTakeaway);
  paragraph('Themes are grouped by local word patterns, not AI. Conversations count only after at least three messages from both people. Progress is self-reported. Sample event and membership dates may not align with historical event windows.', 9);
  paragraph('This report contains no member lists, profile details, resumes, LinkedIn text, or message content. Review edited stories before distributing.', 9);
  paragraph(brand.shareUrl ? `Local preview (same browser only): ${brand.shareUrl}` : 'Read-only sharing is a browser-local preview in this demo, not a public report link.', 8);
  footer(2);
  return pdf;
}

export async function exportImpactReport(metrics: CommunityMetrics, brand: ReportBrand): Promise<void> {
  const pdf = await createImpactReport(metrics, brand);
  pdf.save(`${brand.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-impact-report.pdf`);
}
