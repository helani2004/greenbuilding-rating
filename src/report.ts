import {PDFDocument, rgb, degrees} from 'pdf-lib';
import type {PDFPage, PDFFont} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

type D = any;

const W = 612;
const H = 792;
const M = 72;
const CW = W - 2 * M;

const black = rgb(0, 0, 0);
const green = rgb(.44, .65, .26);
const pale = rgb(.886, .937, .851);
const white = rgb(1, 1, 1);
const border = rgb(.66, .82, .56);
const asset = '/report-assets/';

export function ratingFor(total: number) {
  if (!Number.isFinite(total) || total < 0 || total > 100) {
    throw Error('The report total must be between 0 and 100.');
  }

  return total >= 70 ? 'Platinum'
    : total >= 60 ? 'Gold'
    : total >= 50 ? 'Silver'
    : total >= 40 ? 'Certified'
    : null;
}

export const reportFields = {
  companyName: 'Company name',
  preparedBy: 'Prepared by',
  reportYear: 'Report year',
  introduction: 'Introduction',
  client: 'Client',
  projectManager: 'Project manager',
  architect: 'Architect',
  structuralEngineer: 'Civil / structural consultant',
  mepEngineer: 'MEP consultant',
  quantitySurveyor: 'Quantity surveyor',
  greenConsultants:
    'Green consultation team (one person per line: Name | Designation)',
  teamLeader: 'Team leader',
  developmentType: 'Type of development',
  siteArea: 'Site area (m²)',
  footprint: 'Building footprint (m²)',
  developedArea: 'Total developed area (m²)',
  budget: 'Project value (LKR million)',
  reportDate: 'Report date',
};
export function readReportTeam(
  value: unknown
): {name: string; designation: string}[] {
  const raw = String(value || '').trim();

  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return parsed
        .filter(person =>
          person &&
          typeof person.name === 'string' &&
          typeof person.designation === 'string'
        )
        .map(person => ({
          name: person.name,
          designation: person.designation,
        }));
    }
  } catch {
    // Support previously saved team entries.
  }

  return raw
    .split('\n')
    .filter(line => line.trim())
    .map(line => {
      const [name, ...role] = line.split('|');

      return {
        name: name.trim(),
        designation: role.join('|').trim(),
      };
    });
}
export async function makeReport(
  project: D,
  progress: (message: string) => void
) {
  if (!project.result.finalReportAvailable) {
    throw Error(
      'Save at least one assessment response before downloading.'
    );
  }

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);

  async function bytes(name: string) {
    const response = await fetch(asset + name);

    if (!response.ok) {
      throw Error('Missing report asset: ' + name);
    }

    return new Uint8Array(await response.arrayBuffer());
  }

  let regular: PDFFont;
  let bold: PDFFont;

  try {
    [regular, bold] = await Promise.all([
      bytes('times.ttf').then(b =>
        pdf.embedFont(b, {subset: true})
      ),
      bytes('timesbd.ttf').then(b =>
        pdf.embedFont(b, {subset: true})
      ),
    ]);
  } catch {
    throw Error(
      'Add valid Times New Roman times.ttf and timesbd.ttf files in public/report-assets.'
    );
  }

  const logo = await pdf.embedJpg(
    await bytes('bsat-logo.jpg')
  );

  const details = project.reportDetails || {};
  const total = Number(project.result.total);
  const rating = ratingFor(total);
  const categories = project.result.categories;
  const generated: PDFPage[] = [];

  let page: PDFPage;
  let y = 0;
  let context = '';
  let annexurePages = false;

  const supported = new Set(regular.getCharacterSet());

  const clean = (v: unknown) =>
    Array.from(String(v ?? '').normalize('NFC'))
      .map(c =>
        c === '\n' || supported.has(c.codePointAt(0)!)
          ? c
          : '?'
      )
      .join('');

  const value = (key: string) =>
    details[key]?.trim() || 'Not provided';

  function wrap(
    value: unknown,
    width: number,
    size = 12,
    font = regular
  ) {
    const result: string[] = [];

    for (const paragraph of clean(value).split('\n')) {
      let line = '';

      for (
        const word of paragraph.split(/\s+/).filter(Boolean)
      ) {
        const next = line ? line + ' ' + word : word;

        if (font.widthOfTextAtSize(next, size) <= width) {
          line = next;
          continue;
        }

        if (line) result.push(line);
        line = '';

        for (const c of word) {
          if (
            font.widthOfTextAtSize(line + c, size) > width &&
            line
          ) {
            result.push(line);
            line = '';
          }

          line += c;
        }
      }

      result.push(line);
    }

    return result;
  }

  function newPage(label = context) {
    context = label;
    page = pdf.addPage([W, H]);
    generated.push(page);
    y = H - M;

    if (annexurePages) return;

    page.drawText('B-SAT GREEN RATING REPORT', {
      x: 24,
      y: H - 34,
      size: 11,
      font: regular,
    });

    page.drawImage(logo, {
      x: W - 87,
      y: H - 49,
      width: 60,
      height: 37,
    });
  }

  function ensure(height: number) {
    if (y - height < M) {
      newPage();

      if (context) {
        text(context + ' (continued)', 11, true);
      }
    }
  }

  function text(
    v: unknown,
    size = 12,
    strong = false,
    centre = false
  ) {
    const font = strong ? bold : regular;

    for (const line of wrap(v, CW, size, font)) {
      ensure(size + 5);

      page.drawText(line, {
        x: centre
          ? (W - font.widthOfTextAtSize(line, size)) / 2
          : M,
        y: y - size,
        size,
        font,
        color: black,
      });

      y -= size + 5;
    }

    y -= 7;
  }

  function heading(v: string, centre = false) {
    ensure(58);
    text(v, 12, true, centre);
  }

  function table(
    headers: string[],
    rows: unknown[][],
    widths: number[],
    colourHeader = false
  ) {
    const size = 11;
    const leading = 14;

    const cells = (values: unknown[], strong: boolean) =>
      values.map((v, i) =>
        wrap(
          v,
          widths[i] - 12,
          size,
          strong ? bold : regular
        )
      );

    const height = (lines: string[][]) =>
      Math.max(
        25,
        ...lines.map(l => l.length * leading + 10)
      );

    function paint(
      values: unknown[],
      fill: ReturnType<typeof rgb>,
      strong = false
    ) {
      const lines = cells(values, strong);
      const h = height(lines);
      let x = M;

      for (let i = 0; i < widths.length; i++) {
        page.drawRectangle({
          x,
          y: y - h,
          width: widths[i],
          height: h,
          color: fill,
          borderColor: border,
          borderWidth: .5,
        });

        lines[i].forEach((line, j) => {
          page.drawText(line, {
            x: x + 6,
            y: y - 8 - size - j * leading,
            size,
            font: strong ? bold : regular,
            color:
              strong && colourHeader ? white : black,
          });
        });

        x += widths[i];
      }

      y -= h;
    }

    const headerHeight = height(cells(headers, true));

    ensure(
      headerHeight +
      (rows.length ? height(cells(rows[0], false)) : 0)
    );

    paint(headers, colourHeader ? green : white, true);

    rows.forEach((row, i) => {
      const h = height(cells(row, false));

      if (h > H - 2 * M - headerHeight - 40) {
        throw Error(
          'A report table row is too long. Shorten its text and retry.'
        );
      }

      if (y - h < M) {
        newPage();

        if (context) {
          text(context + ' (continued)', 11, true);
        }

        paint(
          headers,
          colourHeader ? green : white,
          true
        );
      }

      paint(row, i % 2 === 0 ? pale : white);
    });

    y -= 16;
  }

  const titleFor = (item: D) =>
    String(item.title).replace(
      /^\d+(?:\.\d+)+\s+/,
      ''
    );

  const creditId = (item: D) =>
    String(item.title).match(/^\d+(?:\.\d+)+/)?.[0] ||
    item.id;

  const statusFor = (item: D) =>
    item.achieved
      ? 'Achieved'
      : project.answers?.[item.id]
        ? 'Not achieved'
        : 'Not completed';

  // Cover.
  page = pdf.addPage([W, H]);
  generated.push(page);

  page.drawRectangle({
    x: W - 125,
    y: H - 110,
    width: 60,
    height: 90,
    color: green,
  });

  page.drawText(
    clean(details.reportYear || new Date().getFullYear()),
    {
      x: W - 117,
      y: H - 95,
      size: 12,
      font: regular,
      color: white,
    }
  );

  page.drawImage(logo, {
    x: M,
    y: 360,
    width: 85,
    height: 52,
  });

  page.drawText('B-SAT GREEN RATING REPORT', {
    x: 170,
    y: 385,
    size: 12,
    font: regular,
  });

  y = 340;
  text(project.name, 26, true);
  text(value('companyName'), 14);
  text('Prepared by: ' + value('preparedBy'));

  text(
    'Report date: ' +
    (
      details.reportDate ||
      new Date().toLocaleDateString('en-GB', {
        timeZone: 'Asia/Colombo',
      })
    )
  );

  text(project.standard.label, 11);

  // Introduction.
  newPage('Introduction');
  heading('INTRODUCTION', true);

  text(
    details.introduction ||
    'This report records the project assessment, points contested and supporting evidence submitted.'
  );

  // Project details.
  newPage('Project details');
  heading('PROJECT DETAILS', true);
  heading('DESIGN AND CONSTRUCTION TEAM');

  const team = [
    'client',
    'projectManager',
    'architect',
    'structuralEngineer',
    'mepEngineer',
    'quantitySurveyor',
    'teamLeader',
  ] as const;

  table(
    ['Role', 'Name / organisation'],
    team.map(k => [reportFields[k], value(k)]),
    [190, 278]
  );

  heading('GREEN CONSULTATION TEAM');

  const people = readReportTeam(details.greenConsultants)
    .map(person => [
      person.name,
      person.designation || 'Not provided',
    ]);

      return [
        name.trim(),
        role.join('|').trim() || 'Not provided',
      ];
    });

  table(
    ['Name', 'Designation'],
    people.length
      ? people
      : [['Not provided', 'Not provided']],
    [234, 234]
  );

  heading('KEY FIGURES OF THE PROJECT');

  const figures = [
    'developmentType',
    'siteArea',
    'footprint',
    'developedArea',
    'budget',
  ] as const;

  table(
    ['Project figure', 'Value'],
    figures.map(k => [reportFields[k], value(k)]),
    [234, 234]
  );

  // Grand summary and automatic badge.
  newPage('Grand summary');
  heading('GRAND SUMMARY', true);

  table(
    ['Criterion', 'Total points', 'Points contested'],
    [
      ...categories.map((c: D) => [
        `${c.title} (${c.id})`,
        c.maxPoints,
        c.points,
      ]),
      ['Total', project.result.maxPoints, total],
      [
        'Green Rating Claimed',
        '',
        rating || 'Below rating threshold',
      ],
    ],
    [270, 90, 108],
    true
  );

  heading(
    'RATING CLAIMED: ' +
    (rating || 'Below rating threshold'),
    true
  );

  if (rating) {
    const badge = await pdf.embedJpg(
      await bytes(
        'badge-' + rating.toLowerCase() + '.jpg'
      )
    );

    ensure(155);

    page.drawImage(badge, {
      x: (W - 140) / 2,
      y: y - 140,
      width: 140,
      height: 140,
    });

    y -= 155;
  }

  text(
    'Based on points contested. Subject to assessment and verification.',
    10,
    false,
    true
  );

  // Category summaries.
  const parentTitles: Record<string, string> = {
    '1.3': 'Responsible Construction Management',
    '2.1': 'Site Selection',
    '2.3':
      'Development Density and Community Connectivity',
    '2.4': 'Sustainable Mobility',
    '2.5': 'Reduced Site Disturbance',
    '2.6': 'Biodiversity & Ecological Enhancement',
    '2.7': 'Water-Sensitive Site Design',
    '3.2': 'Enhanced Water Efficiency',
    '5.1': 'Materials and Resources',
    '5.2': 'Waste Management',
    '6.6': 'Lighting & Comfort Controls',
    '6.8': 'Daylight & Quality Views',
  };

  for (const c of categories) {
    newPage(c.title);
    heading('SUMMARY OF THE MARKS', true);
    heading(c.title.toUpperCase());
    text('Total Points: ' + c.maxPoints);

    const rows: unknown[][] = c.prerequisites.map(
      (item: D, i: number) => [
        'Prerequisite ' + (i + 1),
        item.title,
        'Required',
        statusFor(item),
      ]
    );

    const seen = new Set<string>();

    for (const item of c.credits) {
      const id = creditId(item);
      const parts = id.split('.');

      if (parts.length > 2) {
        const parent = parts.slice(0, -1).join('.');

        if (!seen.has(parent)) {
          seen.add(parent);

          rows.push([
            'Credit ' + parent,
            parentTitles[parent] || 'Related subcredits',
            '-',
            '-',
          ]);
        }
      }

      rows.push([
        'Credit ' + id,
        titleFor(item),
        item.maxPoints,
        item.points,
      ]);
    }

    table(
      [
        'Criterion',
        'Description',
        'Total points',
        'Points contested',
      ],
      rows,
      [76, 252, 65, 75]
    );
  }

  // Detailed evidence tables.
  const annex: D[] = [];

  for (const c of categories) {
    newPage(c.title);

    heading(
      'CATEGORY SUMMARY: ' + c.title.toUpperCase()
    );

    for (const group of ['prerequisites', 'credits']) {
      for (const [i, item] of c[group].entries()) {
        const answer =
          project.answers?.[item.id] || {};
        const saved = answer.documents || {};
        const options = item.documentOptions || [];

        const entries: D[] = options.map((o: D) => ({
          ...saved[o.id],
          label:
            o.label +
            (o.required === false ? ' (optional)' : '') +
            (
              o.pathway
                ? ' [Pathway: ' + o.pathway + ']'
                : ''
            ),
          documentId: o.id,
        }));

        for (
          const [id, entry] of Object.entries(saved)
        ) {
          if (!options.some((o: D) => o.id === id)) {
            entries.push({
              ...entry as D,
              documentId: id,
            });
          }
        }

        if (answer.evidenceId) {
          entries.unshift({
            label: 'Previously saved supporting document',
            availability:
              answer.values?.answer || answer.answer,
            evidenceId: answer.evidenceId,
          });
        }

        const label =
          group === 'prerequisites'
            ? 'PREREQUISITE ' + (i + 1)
            : 'CREDIT ' + creditId(item);

        ensure(
          100 + Math.min(entries.length, 3) * 30
        );

        heading(
          label + ' - ' + titleFor(item).toUpperCase()
        );

        text(
          group === 'prerequisites'
            ? 'Status: ' + statusFor(item)
            : `Points contested: ${item.points} / ${item.maxPoints}`
        );

        const rows: unknown[][] = [];

        for (const entry of entries) {
          const file = entry.evidenceId
            ? project.files?.[entry.evidenceId]
            : null;

          if (
            entry.evidenceId &&
            (!file || file.detached || file.pending)
          ) {
            throw Error(
              'Evidence changed or is incomplete. Refresh the project and retry.'
            );
          }

          const ref = file
            ? 'A' + (annex.length + 1)
            : '';

          if (file) {
            annex.push({
              ref,
              category: c,
              item,
              label,
              entry,
              file,
            });
          }

          rows.push([
            entry.label + (ref ? ' [' + ref + ']' : ''),
            entry.availability === 'yes'
              ? 'Yes'
              : entry.availability === 'no'
                ? 'No'
                : 'Not answered',
          ]);
        }

        for (const field of item.fields || []) {
          if (
            !['answer', 'claimedPoints'].includes(field.id) &&
            answer.values?.[field.id] != null
          ) {
            text(
              field.label + ': ' +
              answer.values[field.id],
              11
            );
          }
        }

        if (rows.length) {
          table(
            ['Document', 'Submitted'],
            rows,
            [350, 118]
          );
        } else {
          text('No document entries saved.', 11);
        }
      }
    }
  }

  // Actual uploaded annexures.
  // Actual uploaded annexures: header and evidence share each page.
  for (const c of categories) {
    const parts = annex.filter(p => p.category.id === c.id);
    if (!parts.length) continue;

    // Retain the existing category index.
    newPage('Annexure ' + c.title);
    heading('ANNEXURE ' + c.title.toUpperCase(), true);

    table(
      ['Reference', 'Supporting document'],
      parts.map(p => [
        p.ref,
        p.label + '\n' + p.entry.label,
      ]),
      [75, 393]
    );

    annexurePages = true;

    for (const part of parts) {
      progress('Adding annexure ' + part.ref + '…');

      const response = await fetch(
        `/api/projects/${project.id}/evidence/${part.entry.evidenceId}`
      );

      if (!response.ok) {
        throw Error(
          'Could not download ' +
          part.file.name +
          '. Retry the report.'
        );
      }

      let evidencePdf;

      try {
        evidencePdf = await PDFDocument.load(
          await response.arrayBuffer()
        );
      } catch {
        throw Error(
          'Cannot read annexure ' +
          part.ref +
          ': ' +
          part.file.name +
          '. Upload an unlocked, readable PDF and retry.'
        );
      }

      if (!evidencePdf.getPageCount()) {
        throw Error(
          'Annexure ' + part.ref + ' contains no pages.'
        );
      }

      const header =
        part.label +
        ' - ' +
        titleFor(part.item) +
        ' ANNEXURE ' +
        part.ref +
        ' ' +
        part.entry.label;

      const headerSize = 11;
      const headerLeading = 14;
      const side = 32;
      const bottom = 54;

      const headerLines = wrap(
        header,
        W - side * 2,
        headerSize,
        bold
      );

      const contentTop =
        H -
        28 -
        headerLines.length * headerLeading -
        16;

      const availableHeight = contentTop - bottom;

      for (const source of evidencePdf.getPages()) {
        const box = source.getCropBox();

        const rotation =
          ((source.getRotation().angle % 360) + 360) % 360;

        const sideways =
          rotation === 90 || rotation === 270;

        const viewWidth =
          sideways ? box.height : box.width;

        const viewHeight =
          sideways ? box.width : box.height;

        const scale = Math.min(
          (W - side * 2) / viewWidth,
          availableHeight / viewHeight
        );

        const embedded = await pdf.embedPage(source, {
          left: box.x,
          bottom: box.y,
          right: box.x + box.width,
          top: box.y + box.height,
        });

        const annexPage = pdf.addPage([W, H]);
        generated.push(annexPage);

        // Write the annexure information in the header.
        headerLines.forEach((line, index) => {
          annexPage.drawText(line, {
            x: side,
            y:
              H -
              28 -
              headerSize -
              index * headerLeading,
            size: headerSize,
            font: bold,
            color: black,
          });
        });

        const displayWidth = viewWidth * scale;
        const displayHeight = viewHeight * scale;

        let x = (W - displayWidth) / 2;

        let y =
          bottom +
          (availableHeight - displayHeight) / 2;

        // Preserve the original document's rotation.
        if (rotation === 90) {
          y += displayHeight;
        }

        if (rotation === 180) {
          x += displayWidth;
          y += displayHeight;
        }

        if (rotation === 270) {
          x += displayWidth;
        }

        // Place the actual document below its header.
        annexPage.drawPage(embedded, {
          x,
          y,
          width: box.width * scale,
          height: box.height * scale,
          rotate: degrees(-rotation),
        });
      }
    }
  }

  // Number generated pages; leave original evidence untouched.
  const allPages = pdf.getPages();

  for (const p of generated) {
    if (p === allPages[0]) continue;

    const label =
      `${allPages.indexOf(p) + 1} / ${allPages.length}`;

    p.drawText(label, {
      x: (
        W - regular.widthOfTextAtSize(label, 10)
      ) / 2,
      y: 32,
      size: 10,
      font: regular,
    });
  }

  pdf.setTitle(
    'B-SAT Green Rating Report - ' + project.name
  );

  progress('Preparing the PDF download…');

  return new Blob(
    [new Uint8Array(await pdf.save())],
    {type: 'application/pdf'}
  );
}
