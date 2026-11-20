import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { listUsers, setUserRole } from "@/lib/store.functions";
import { Button } from "@/components/ui/button";

const ROLE_LABELS: Record<string, string> = {
  platform_owner: "مالك المنصة",
  platform_admin: "مسؤول منصة تكسيب",
  store_owner: "صاحب المتجر",
  store_manager: "مدير تشغيلي",
  credit_customer: "عميل آجل",
  customer: "عميل",
};
const EDITABLE = ["platform_admin", "store_owner", "store_manager"] as const;

export const usersQuery = { queryKey: ["users-list"], queryFn: () => listUsers(), refetchInterval: 5000, refetchIntervalInBackground: true };

export function UsersPanel() {
  const { data = [], refetch, error } = useQuery(usersQuery);
  const [q, setQ] = useState("");
  const toggle = async (userId: string, role: (typeof EDITABLE)[number], enabled: boolean) => {
    try {
      await setUserRole({ data: { userId, role, enabled } });
      toast.success(enabled ? "تم منح الصلاحية" : "تم سحب الصلاحية");
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر التعديل");
    }
  };
  const list = data.filter((u) => `${u.email} ${u.name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="takseeb-theme space-y-3 text-sm" dir="rtl">
      <h2 className="font-bold">إدارة المستخدمين والصلاحيات ({data.length})</h2>
      {error && <p className="text-destructive">تعذر تحميل المستخدمين</p>}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو البريد" className="w-full border border-input bg-background p-2 rounded-md" />
      {list.map((u) => (
        <div key={u.id} className="border border-border rounded-lg p-3 space-y-2 bg-card">
          <div>
            <p className="font-bold">{u.name || "بدون اسم"}</p>
            <p className="text-xs text-muted-foreground">معرّف العميل: {u.customerNumber ?? '—'}</p>
            <p className="text-xs text-muted-foreground" dir="ltr">{u.email}</p>
            <p className="text-xs text-muted-foreground">سجّل في {new Date(u.createdAt).toLocaleDateString("ar-YE")}</p>
            <p className="text-xs mt-1">الأدوار: {u.roles.length ? u.roles.map((r) => ROLE_LABELS[r] ?? r).join("، ") : "عميل"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {EDITABLE.map((r) => {
              const has = u.roles.includes(r);
              return (
                <Button key={r} size="sm" variant={has ? "destructive" : "outline"} onClick={() => toggle(u.id, r, !has)}>
                  {has ? `سحب: ${ROLE_LABELS[r]}` : `منح: ${ROLE_LABELS[r]}`}
                </Button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
