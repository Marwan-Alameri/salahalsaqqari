import type { Content, ContentImage, TDocumentDefinitions } from 'pdfmake/interfaces';

export type PdfReport = { title: string; subtitle: string; summary: string[]; headers: string[]; rows: string[][] };
// Native browser shaping preserves mixed Arabic, numbers and Latin references.
let engine: Promise<typeof import('pdfmake/build/pdfmake')> | undefined;
async function pdfEngine() {
  engine ??= (async () => {
    const module = await import('pdfmake/build/pdfmake');
    const pdf = module.default ?? module;
    const response = await fetch('/fonts/Arabic-Regular.ttf');
    if (!response.ok) throw new Error('تعذر تحميل الخط العربي');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const face = new FontFace('ReportArabic', bytes.buffer);
    await face.load(); document.fonts.add(face);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    pdf.addVirtualFileSystem({ 'Arabic.ttf': btoa(binary) });
    pdf.addFonts({ Arabic: { normal: 'Arabic.ttf', bold: 'Arabic.ttf', italics: 'Arabic.ttf', bolditalics: 'Arabic.ttf' } });
    return pdf;
  })().catch(error => { engine = undefined; throw error; });
  return engine;
}
function pdfColor(token: string) {
  const root = document.querySelector('.takseeb-theme') ?? document.documentElement;
  const value = getComputedStyle(root).getPropertyValue(token).trim();
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذر تجهيز ألوان التقرير');
  ctx.fillStyle = value; ctx.fillRect(0,0,1,1);
  return '#' + Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('');
}
export async function createReportPdf(report: PdfReport): Promise<Blob> {
  const pdf = await pdfEngine();
  const pageWidth=report.headers.length>5?841.89:595.28;
  const available=pageWidth-60;
  const ink=pdfColor('--foreground'), primary=pdfColor('--primary'), paper=pdfColor('--primary-foreground');
  const rendered = (text:string,width:number,size=11,color=ink):ContentImage => {
    const canvas=document.createElement('canvas'); const scale=3;
    const ctx=canvas.getContext('2d'); if(!ctx)throw new Error('تعذر رسم النص العربي');
    ctx.font=`${size*scale}px ReportArabic`;
    const lines:string[]=[]; let line='';
    for(const word of text.split(/\s+/)){const next=line?`${line} ${word}`:word;if(ctx.measureText(next).width>width*scale && line){lines.push(line);line=word;}else line=next;}
    lines.push(line);
    const height=Math.max(1,lines.length)*size*1.8;
    canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
    ctx.font=`${size*scale}px ReportArabic`;ctx.fillStyle=color;ctx.direction=/[\u0600-\u06ff]/.test(text)?'rtl':'ltr';ctx.textAlign='right';ctx.textBaseline='middle';
    lines.forEach((value,i)=>ctx.fillText(value,canvas.width,(i+0.5)*size*1.8*scale,width*scale));
    return {image:canvas.toDataURL('image/png'),width,height,alignment:'right'};
  };
  const cell = (text:string,color=ink) => ({...rendered(text,available/report.headers.length-30,11,color),margin:[4,5,4,5] as [number,number,number,number]});
  const content: Content[] = [
    {...rendered(report.title,available,19,primary),margin:[0,0,0,8]},
    {...rendered(report.subtitle,available,10),margin:[0,0,0,12]},
    ...report.summary.map(text => ({...rendered(text,available),margin:[0,0,0,5] as [number,number,number,number]})),
    { text: ' ', margin: [0,0,0,5] },
    { table: { headerRows: 1, dontBreakRows: true, widths: report.headers.map(()=>(available-report.headers.length*24)/report.headers.length), body: [
      [...report.headers].reverse().map(text=>({...cell(text,paper),fillColor:primary})),
      ...(report.rows.length ? report.rows.map(row=>[...row].reverse().map(text=>cell(text))) : [[{...rendered('لا توجد حركات في هذه الفترة',available-18),colSpan:report.headers.length},...report.headers.slice(1).map(()=>({text:''}))]]),
    ] }, layout: 'lightHorizontalLines' },
  ];
  const definition: TDocumentDefinitions = {
    info: { title: report.title, author: 'منصة تكسيب' },
    pageSize: 'A4', pageOrientation: report.headers.length > 5 ? 'landscape' : 'portrait', pageMargins: [30,30,30,40],
    defaultStyle: { font:'Arabic', fontSize:11, alignment:'right', color:pdfColor('--foreground') }, content,
    footer: (page,pages) => ({ text: `${page} / ${pages}`, alignment:'center',fontSize:9,margin:[0,10,0,0] }),
  };
  return pdf.createPdf(definition).getBlob();
}
export async function deliverPdf(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type:'application/pdf' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files:[file] })) {
    try { await navigator.share({files:[file],title:filename}); return; }
    catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href=url; link.download=filename; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}