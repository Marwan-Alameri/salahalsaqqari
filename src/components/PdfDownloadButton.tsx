import { useEffect, useState } from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { createReportPdf, deliverPdf, type PdfReport } from '@/lib/pdf-export';

export function PdfDownloadButton({ report, filename }: { report: PdfReport | undefined; filename: string }) {
  const [ready,setReady] = useState<{report:PdfReport;blob:Blob} | null>(null);
  const [failed,setFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  useEffect(()=>{
    let active=true; setFailed(false);
    if (report) createReportPdf(report).then(blob=>{if(active)setReady({report,blob});}).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[report,retry]);
  const blob = ready && ready.report === report ? ready.blob : undefined;
  return <Button variant="outline" disabled={!report || (!blob && !failed)} onClick={()=>{
    if(failed){setRetry(v=>v+1);return;}
    if(blob) void deliverPdf(blob,filename).catch(()=>toast.error('تعذر تنزيل الملف'));
  }}>{blob || failed ? <Download className="size-4"/> : <LoaderCircle className="size-4 animate-spin"/>}{failed?'إعادة تجهيز PDF':blob?'تنزيل PDF':'جارٍ تجهيز PDF…'}</Button>;
}