import { Button } from '@/components/ui/button';
import { useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

function GoogleLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

export function AuthModal({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error("تعذر الدخول بحساب Google");
      setBusy(false);
    }
    // عند التحويل للمزود لا نفعل شيئاً
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: fullName.trim() } },
        });
        if (error) throw error;
        if (!data.session) {
          toast.success("تم إنشاء الحساب! تحقق من بريدك الإلكتروني لتأكيد الحساب.");
          onClose();
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
      toast.success("تم تسجيل الدخول بنجاح");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ غير متوقع");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-brand-dark/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-card rounded-3xl max-w-xs w-full p-5 space-y-3 shadow-2xl text-xs relative" dir="rtl">
        <Button variant="unstyled" onClick={onClose} className="absolute top-3 left-3 text-muted-foreground" aria-label="إغلاق">
          <X className="w-4 h-4" />
        </Button>
        <h3 className="font-extrabold text-sm text-primary text-center">
          {mode === "signin" ? "تسجيل الدخول" : "إنشاء حساب جديد"}
        </h3>

        <Button variant="unstyled"
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="w-full py-2.5 bg-card border border-input rounded-xl font-medium text-foreground flex items-center justify-center gap-2.5 px-3 hover:bg-muted transition disabled:opacity-50"
        >
          <GoogleLogo />
          المتابعة بحساب Google
        </Button>

        <div className="flex items-center gap-2 text-muted-foreground">
          <div className="h-px bg-gray-200 flex-1" />
          <span>أو بالبريد الإلكتروني</span>
          <div className="h-px bg-gray-200 flex-1" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          {mode === "signup" && (
            <input
              type="text"
              required
              placeholder="الاسم الكامل"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full p-2.5 border rounded-xl"
            />
          )}
          <input
            type="email"
            required
            placeholder="البريد الإلكتروني"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full p-2.5 border rounded-xl"
            dir="ltr"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="كلمة المرور (6 أحرف فأكثر)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full p-2.5 border rounded-xl"
          />
          <Button variant="unstyled"
            type="submit"
            disabled={busy}
            className="w-full py-2.5 bg-primary text-primary-foreground font-bold rounded-xl disabled:opacity-50"
          >
            {mode === "signin" ? "دخول" : "إنشاء الحساب"}
          </Button>
        </form>

        <Button variant="unstyled"
          type="button"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          className="w-full text-center text-primary font-bold"
        >
          {mode === "signin" ? "ليس لديك حساب؟ سجّل الآن" : "لديك حساب؟ سجّل الدخول"}
        </Button>
      </div>
    </div>
  );
}
