import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableHeader, TableBody, TableHead, TableRow, TableCell,
} from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { House, UserRound, Phone, BrushCleaning, Moon, Sun, Trash2, ArrowLeft, ExternalLink, ShieldCheck, LayoutDashboard, ShieldAlert, Building2, UserCheck, Users, Mail, BedDouble, Briefcase, MessageSquareQuote, Megaphone, Clock3, CheckCircle2, XCircle, CalendarCheck, GraduationCap, Search, Eye, Check, X, Send } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { deleteUserAccount } from "@/lib/admin-user.functions";
import { listUserEmails } from "@/lib/admin-emails.functions";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Administration · MakaziLink" },
      { name: "description", content: "Manage MakaziLink properties, users and roommate requests." },
      { property: "og:title", content: "Administration · MakaziLink" },
      { property: "og:description", content: "Manage MakaziLink properties, users and roommate requests." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
    scripts: [
      {
        async: true,
        src: "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3661788889705570",
        crossOrigin: "anonymous",
      },
    ],
  }),
  component: AdminPage,
});

type Property = {
  id: string;
  title: string;
  description: string | null;
  address: string;
  price: number;
  status: "pending" | "approved" | "rejected";
  occupancy: "vacant" | "occupied";
  landlord_id: string;
  city: string | null;
  neighbourhood: string | null;
  furnishing: string | null;
  beds: number | null;
  baths: number | null;
  size_sqm: number | null;
  deposit_months: number | null;
  available_from: string | null;
  contact_phone: string | null;
  lat: number | null;
  lng: number | null;
  amenities: string[] | null;
  image_urls: string[] | null;
  video_url: string | null;
  property_type: string | null;
  created_at: string;
};

type Profile = {
  id: string;
  full_name: string | null;
  phone: string | null;
  national_id: string | null;
  selfie_url: string | null;
  bio: string | null;
  role: "renter" | "landlord" | "admin";
  cleanliness_preference: string | null;
  sleep_schedule: string | null;
  created_at: string;
  updated_at: string;
  verification_status?: "pending" | "approved" | "rejected" | null;
  ocr_attempts?: number | null;
  ocr_data?: Record<string, unknown> | null;
  nid_front_url?: string | null;
  nid_back_url?: string | null;
  university?: string | null;
  student_reg_no?: string | null;
  student_id_url?: string | null;
  rejection_reason?: string | null;
  verified_at?: string | null;
};

type AppRole = "student" | "landlord" | "admin";
type RolesByUser = Record<string, AppRole[]>;
type ContactMessage = {
  id: string;
  name: string;
  email: string;
  callback_email: string;
  message: string;
  status: string;
  created_at: string;
};

type RoommateDetails = { name?: string; phone?: string; cleanliness?: string; sleep?: string; bio?: string; notes?: string; property_title?: string };
type RoommateRequest = {
  id: string;
  student_id: string;
  property_id: string | null;
  property_key: string | null;
  status: "searching" | "matched";
  match_partner_id: string | null;
  details: RoommateDetails | null;
  created_at: string;
};


type PendingAgency = { id: string; full_name: string | null; phone: string | null; email: string | null; created_at: string };
type Testimonial = { id: string; user_name: string; user_location: string; quote: string; is_approved: boolean; created_at: string };

type AuthState = "loading" | "unauthenticated" | "forbidden" | "ok";

function displayRoles(roles: AppRole[] | undefined, fallback: string): string {
  if (!roles || roles.length === 0) return fallback;
  if (roles.includes("admin")) return "admin";
  const hasStudent = roles.includes("student");
  const hasLandlord = roles.includes("landlord");
  if (hasStudent && hasLandlord) return "renter / landlord";
  if (hasLandlord) return "landlord";
  if (hasStudent) return "renter";
  return fallback;
}

function AdminPage() {
  const [authState, setAuthState] = useState<AuthState>("loading");
  const [allProperties, setAllProperties] = useState<Property[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [rolesByUser, setRolesByUser] = useState<RolesByUser>({});
  const [bookingsCount, setBookingsCount] = useState(0);
  const [selected, setSelected] = useState<Property | null>(null);
  const [selectedLandlord, setSelectedLandlord] = useState<Profile | null>(null);
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [userToDelete, setUserToDelete] = useState<Profile | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const deleteUserFn = useServerFn(deleteUserAccount);
  const listEmailsFn = useServerFn(listUserEmails);
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [propSearch, setPropSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const isDark = localStorage.getItem("shf-theme") === "dark";
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem("shf-theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
  };
  const confirmDeleteUser = async () => {
    if (!userToDelete) return;
    setDeletingUser(true);
    try {
      await deleteUserFn({ data: { userId: userToDelete.id } });
      setProfiles((arr) => arr.filter((p) => p.id !== userToDelete.id));
      toast.success(`${userToDelete.full_name ?? "User"} was deleted`);
      if (selectedUser?.id === userToDelete.id) setSelectedUser(null);
      setUserToDelete(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeletingUser(false);
    }
  };
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [roommates, setRoommates] = useState<RoommateRequest[]>([]);
  const [roommateToDelete, setRoommateToDelete] = useState<RoommateRequest | null>(null);
  const [deletingRoommateId, setDeletingRoommateId] = useState<string | null>(null);

  const [announceTitle, setAnnounceTitle] = useState("");
  const [announceBody, setAnnounceBody] = useState("");
  const [announceLink, setAnnounceLink] = useState("");
  const [sendingAnnounce, setSendingAnnounce] = useState(false);
  const [pendingAgencies, setPendingAgencies] = useState<PendingAgency[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);



  const loadData = useCallback(async () => {
    const [allProps, profs, bookings, roles, msgs, rooms] = await Promise.all([
      supabase.from("properties").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("bookings").select("id", { count: "exact", head: true }),
      supabase.from("user_roles").select("user_id, role"),
      supabase.from("contact_messages").select("*").order("created_at", { ascending: false }),
      supabase.from("roommate_requests").select("*").order("created_at", { ascending: false }),
    ]);
    if (allProps.data) setAllProperties(allProps.data as unknown as Property[]);
    if (profs.data) setProfiles(profs.data as unknown as Profile[]);
    if (typeof bookings.count === "number") setBookingsCount(bookings.count);
    if (roles.data) {
      const map: RolesByUser = {};
      for (const r of roles.data as { user_id: string; role: AppRole }[]) {
        (map[r.user_id] ||= []).push(r.role);
      }
      setRolesByUser(map);
    }
    if (msgs.data) setMessages(msgs.data as unknown as ContactMessage[]);
    if (rooms.data) setRoommates(rooms.data as unknown as RoommateRequest[]);
    const { data: agencies } = await (supabase as unknown as { rpc: (n: string) => Promise<{ data: PendingAgency[] | null }> }).rpc("list_pending_agencies");
    if (agencies) setPendingAgencies(agencies);
    const { data: tData } = await (supabase as unknown as { from: (t: string) => { select: (c: string) => { order: (col: string, o: { ascending: boolean }) => Promise<{ data: Testimonial[] | null }> } } }).from("testimonials").select("*").order("created_at", { ascending: false });
    if (tData) setTestimonials(tData);
    try { setEmails(await listEmailsFn()); } catch (e) { console.error("emails", e); }
  }, [listEmailsFn]);


  const checkAccess = useCallback(async (isActive: () => boolean = () => true) => {
    let { data: userData } = await supabase.auth.getUser();
    // Fallback: session written by the static login page directly to localStorage
    if (!userData.user && typeof window !== "undefined") {
      try {
        const key = Object.keys(window.localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
        const raw = key ? window.localStorage.getItem(key) : null;
        const parsed = raw ? JSON.parse(raw) : null;
        const s = parsed?.currentSession || parsed;
        if (s?.access_token && s?.refresh_token) {
          await supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
          ({ data: userData } = await supabase.auth.getUser());
        }
      } catch { /* ignore */ }
    }
    if (!isActive()) return;
    if (!userData.user) { setAuthState("unauthenticated"); return; }
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userData.user.id, _role: "admin" });
    if (!isActive()) return;
    if (!isAdmin) { setAuthState("forbidden"); return; }
    setAuthState("ok");
    await loadData();
  }, [loadData]);

  useEffect(() => {
    let active = true;
    void checkAccess(() => active);
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") void checkAccess(() => active);
      if (event === "SIGNED_OUT") setAuthState("unauthenticated");
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [checkAccess]);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPass });
    setLoggingIn(false);
    if (error) { toast.error(error.message); return; }
    setLoginPass("");
    await checkAccess();
  };

  const [selectedVideoUrl, setSelectedVideoUrl] = useState<string | null>(null);
  const openProperty = async (p: Property) => {
    setSelected(p);
    setSelectedVideoUrl(null);
    const { data } = await supabase.from("profiles").select("*").eq("id", p.landlord_id).maybeSingle();
    setSelectedLandlord((data as unknown as Profile) || null);
    if (p.video_url) {
      const videoUrl = /^https?:\/\//.test(p.video_url)
        ? p.video_url
        : supabase.storage.from("property-videos").getPublicUrl(p.video_url).data.publicUrl;
      setSelectedVideoUrl(videoUrl);
    }
  };

  const moderate = async (id: string, status: "approved" | "rejected") => {
    const { error } = await supabase.from("properties").update({ status }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Property ${status}`);
    setAllProperties((p) => p.map((x) => (x.id === id ? { ...x, status } : x)));
    setSelected((s) => (s && s.id === id ? { ...s, status } : s));
  };

  const setVerification = async (userId: string, decision: "approved" | "rejected", reason?: string) => {
    const patch: Record<string, unknown> = {
      verification_status: decision,
      rejection_reason: decision === "rejected" ? reason ?? null : null,
    };
    if (decision === "approved") patch.verified_at = new Date().toISOString();
    const { error } = await supabase.from("profiles").update(patch as never).eq("id", userId);
    if (error) { toast.error(error.message); return; }
    toast.success(`User ${decision}`);
    setProfiles((arr) => arr.map((u) => (u.id === userId ? { ...u, ...patch } as Profile : u)));
    setSelectedUser((u) => (u && u.id === userId ? { ...u, ...patch } as Profile : u));
  };

  const confirmDeleteRoommate = async () => {
    const r = roommateToDelete;
    if (!r) return;
    const { error } = await supabase.from("roommate_requests").delete().eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    setRoommateToDelete(null);
    setDeletingRoommateId(r.id);
    toast.success("Roommate request deleted");
    setTimeout(() => {
      setRoommates((arr) => arr.filter((x) => x.id !== r.id));
      setDeletingRoommateId(null);
    }, 300);
  };


  const sendAnnouncement = async () => {
    if (!announceTitle.trim() || !announceBody.trim()) { toast.error("Title and message are required."); return; }
    setSendingAnnounce(true);
    const { data, error } = await supabase.rpc("send_announcement", {
      _title: announceTitle.trim(), _body: announceBody.trim(),
      _link: announceLink.trim() || undefined,
    });
    setSendingAnnounce(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Announcement sent to ${data ?? 0} users.`);
    setAnnounceTitle(""); setAnnounceBody(""); setAnnounceLink("");
  };

  const approveAgency = async (userId: string) => {
    const { error } = await (supabase as unknown as { rpc: (n: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }> }).rpc("approve_agency", { _user_id: userId });
    if (error) { toast.error(error.message); return; }
    toast.success("Agency approved");
    setPendingAgencies((arr) => arr.filter((a) => a.id !== userId));
  };
  const declineAgency = async (userId: string) => {
    const { error } = await (supabase as unknown as { rpc: (n: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }> }).rpc("decline_agency", { _user_id: userId });
    if (error) { toast.error(error.message); return; }
    toast.success("Agency request declined");
    setPendingAgencies((arr) => arr.filter((a) => a.id !== userId));
  };

  const tClient = () => (supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (c: string, v: string) => Promise<{ error: { message: string } | null }> };
      delete: () => { eq: (c: string, v: string) => Promise<{ error: { message: string } | null }> };
    };
  }).from("testimonials");

  const approveTestimonial = async (id: string) => {
    const { error } = await tClient().update({ is_approved: true }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Testimonial approved");
    setTestimonials((arr) => arr.map(t => t.id === id ? { ...t, is_approved: true } : t));
  };
  const deleteTestimonial = async (id: string) => {
    if (!window.confirm("Delete this testimonial permanently?")) return;
    const { error } = await tClient().delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Testimonial deleted");
    setTestimonials((arr) => arr.filter(t => t.id !== id));
  };





  if (authState === "loading") return <div className="flex min-h-screen items-center justify-center bg-background"><p className="text-muted-foreground">Loading…</p></div>;
  if (authState === "unauthenticated") return (
    <div className="flex min-h-screen items-center justify-center px-4 bg-background">
      <Card className="max-w-md rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)]"><CardHeader><CardTitle>Sign in required</CardTitle></CardHeader>
        <CardContent><p className="text-sm text-muted-foreground mb-4">Sign in with your admin account to continue.</p>
          <form onSubmit={handleAdminLogin} className="space-y-3">
            <input type="email" required autoComplete="email" placeholder="Email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} className="w-full rounded-full border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
            <input type="password" required autoComplete="current-password" placeholder="Password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} className="w-full rounded-full border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
            <Button type="submit" disabled={loggingIn} className="w-full rounded-full bg-brand text-white hover:bg-brand/90 active:scale-95">{loggingIn ? "Signing in…" : "Sign in"}</Button>
          </form>
          <p className="mt-4 text-center text-xs text-muted-foreground">Or use the <a href="/login.html" className="underline">main login page</a></p>
        </CardContent>
      </Card>
    </div>
  );
  if (authState === "forbidden") return (
    <div className="flex min-h-screen items-center justify-center px-4 bg-background">
      <Card className="max-w-md rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)]"><CardHeader><CardTitle>Access denied</CardTitle></CardHeader>
        <CardContent><p className="text-sm text-muted-foreground">Your account does not have admin privileges.</p></CardContent>
      </Card>
    </div>
  );

  const approvedCount = allProperties.filter((p) => p.status === "approved").length;
  const pendingCount = allProperties.filter((p) => p.status === "pending").length;
  const rejectedCount = allProperties.filter((p) => p.status === "rejected").length;
  const pending = allProperties.filter((p) => p.status === "pending");
  const pendingVerifications = profiles.filter(
    (u) => u.verification_status === "pending" &&
      (u.nid_front_url || u.student_id_url || u.ocr_data || u.university)
  );

  return (
    <div className="min-h-screen bg-background text-foreground" style={{ backgroundImage: "var(--admin-glow)", backgroundRepeat: "no-repeat" }}>
      <header className="sticky top-0 z-40 border-b border-border bg-background/75 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto max-w-6xl px-6 h-14 flex items-center justify-between gap-3">
          <a href="/home.html" className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition active:scale-95">
            <ArrowLeft className="size-4" aria-hidden="true" /> Home
          </a>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-brand/20 bg-brand/10 px-3 py-1 text-xs font-semibold text-brand"><ShieldCheck className="size-3.5" aria-hidden="true" /> MakaziLink Staff</span>
            <button type="button" onClick={toggleTheme} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} className="grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-foreground shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:scale-95">
              {dark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
            </button>
            <a href="/listings.html" className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium shadow-sm hover:-translate-y-0.5 hover:shadow-md transition active:scale-95">
              View Listings <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-6 pt-10 pb-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand/10 px-3 py-1 text-xs font-semibold text-brand">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" /> Admin Console
        </span>
        <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight">Admin Dashboard</h1>
        <p className="mt-1.5 text-muted-foreground">Moderate listings, verify users and keep MakaziLink running smoothly.</p>
      </section>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <Tabs defaultValue="overview">
          <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-full border border-border bg-muted/60 p-1 backdrop-blur [scrollbar-width:none]">
            <TabsTrigger value="overview" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><LayoutDashboard className="size-4" aria-hidden="true" />Overview</TabsTrigger>
            <TabsTrigger value="moderation" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><ShieldAlert className="size-4" aria-hidden="true" />Moderation{pendingCount > 0 && <Badge variant="secondary" className="ml-2 h-5 min-w-5 justify-center rounded-full bg-amber-500/15 px-1.5 text-[11px] text-amber-700 dark:text-amber-300">{pendingCount}</Badge>}</TabsTrigger>
            <TabsTrigger value="all" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><Building2 className="size-4" aria-hidden="true" />All properties</TabsTrigger>
            <TabsTrigger value="verifications" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><UserCheck className="size-4" aria-hidden="true" />
              Verifications{pendingVerifications.length > 0 && <Badge variant="secondary" className="ml-2 h-5 min-w-5 justify-center rounded-full bg-amber-500/15 px-1.5 text-[11px] text-amber-700 dark:text-amber-300">{pendingVerifications.length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="users" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><Users className="size-4" aria-hidden="true" />Users</TabsTrigger>
            <TabsTrigger value="messages" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><Mail className="size-4" aria-hidden="true" />
              Messages{messages.filter(m => m.status === 'new').length > 0 && <Badge variant="secondary" className="ml-2 h-5 min-w-5 justify-center rounded-full bg-amber-500/15 px-1.5 text-[11px] text-amber-700 dark:text-amber-300">{messages.filter(m => m.status === 'new').length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="roommates" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><BedDouble className="size-4" aria-hidden="true" />
              Roommates{roommates.filter(r => r.status === 'searching').length > 0 && <Badge variant="secondary" className="ml-2 h-5 min-w-5 justify-center rounded-full bg-amber-500/15 px-1.5 text-[11px] text-amber-700 dark:text-amber-300">{roommates.filter(r => r.status === 'searching').length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="agencies" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><Briefcase className="size-4" aria-hidden="true" />
              Agencies{pendingAgencies.length > 0 && <Badge variant="secondary" className="ml-2 h-5 min-w-5 justify-center rounded-full bg-amber-500/15 px-1.5 text-[11px] text-amber-700 dark:text-amber-300">{pendingAgencies.length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="testimonials" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><MessageSquareQuote className="size-4" aria-hidden="true" />
              Testimonials{testimonials.filter(t => !t.is_approved).length > 0 && <Badge variant="secondary" className="ml-2 h-5 min-w-5 justify-center rounded-full bg-amber-500/15 px-1.5 text-[11px] text-amber-700 dark:text-amber-300">{testimonials.filter(t => !t.is_approved).length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="announce" className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition active:scale-95 hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"><Megaphone className="size-4" aria-hidden="true" />Announce</TabsTrigger>
          </TabsList>




          <TabsContent value="overview" className="mt-6">

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total properties" value={allProperties.length} icon={<Building2 className="size-4" aria-hidden="true" />} />
              <StatCard label="Pending" value={pendingCount} icon={<Clock3 className="size-4" aria-hidden="true" />} tone="amber" />
              <StatCard label="Approved" value={approvedCount} icon={<CheckCircle2 className="size-4" aria-hidden="true" />} tone="emerald" />
              <StatCard label="Rejected" value={rejectedCount} icon={<XCircle className="size-4" aria-hidden="true" />} tone="red" />
              <StatCard label="Users" value={profiles.length} icon={<Users className="size-4" aria-hidden="true" />} />
              <StatCard label="Bookings" value={bookingsCount} icon={<CalendarCheck className="size-4" aria-hidden="true" />} />
            </div>
          </TabsContent>

          <TabsContent value="moderation" className="mt-6">
            <PropertyTable items={pending} onOpen={openProperty} showActions onModerate={moderate} />
          </TabsContent>

          <TabsContent value="all" className="mt-6">
            <SearchBar value={propSearch} onChange={setPropSearch} placeholder="Search by title, city or address…" />
            <PropertyTable items={allProperties.filter((p) => { const q = propSearch.trim().toLowerCase(); return !q || [p.title, p.city, p.address].some((v) => (v ?? "").toLowerCase().includes(q)); })} onOpen={openProperty} />
          </TabsContent>

          <TabsContent value="verifications" className="mt-6">
            <Card className="rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)] overflow-hidden">
              <CardHeader><CardTitle className="text-foreground">Pending identity verifications</CardTitle></CardHeader>
              <CardContent>
                {pendingVerifications.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No pending verifications.</p>
                ) : (
                  <div className="space-y-3">
                    {pendingVerifications.map((u) => {
                      const roles = displayRoles(rolesByUser[u.id], u.role);
                      const ocr = u.ocr_data as { confidence?: number; detected_name?: string; detected_nid?: string; reasoning?: string } | null;
                      return (
                        <div key={u.id} className="flex items-start gap-4 p-3 border border-border rounded-2xl bg-muted/30">
                          {u.selfie_url ? <img src={u.selfie_url} alt="" className="w-16 h-16 rounded-full object-cover ring-2 ring-border" /> : <div className="w-16 h-16 rounded-full bg-muted" />}
                          <div className="flex-1 text-sm">
                            <div className="font-semibold text-foreground">{u.full_name ?? "—"} <Badge className="ml-2 bg-amber-500 hover:bg-amber-600">{roles}</Badge></div>
                            <div className="text-xs text-muted-foreground mt-1">
                              {u.phone && <span className="inline-flex items-center gap-1"><Phone className="size-3" aria-hidden="true" />{u.phone} · </span>}{u.national_id && <>NID: <span className="font-mono">{u.national_id}</span></>}
                            </div>
                            {u.university && <div className="text-xs mt-1 flex items-center gap-1"><GraduationCap className="size-3.5 text-brand" aria-hidden="true" />{u.university} · Reg #: {u.student_reg_no}</div>}
                            {ocr && (
                              <div className="text-xs mt-1 text-muted-foreground">
                                OCR ({u.ocr_attempts ?? 0} attempts) confidence: <strong>{ocr.confidence ?? "?"}%</strong>. Detected: {ocr.detected_name ?? "?"} / {ocr.detected_nid ?? "?"}
                              </div>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" className="rounded-full active:scale-95" onClick={() => setSelectedUser(u)}>Review</Button>
                            <Button size="sm" className="rounded-full bg-brand text-white hover:bg-brand/90 active:scale-95" onClick={() => setVerification(u.id, "approved")}>Approve</Button>
                            <Button size="sm" variant="destructive" className="rounded-full active:scale-95" onClick={() => {
                              setRejectReason(""); setRejectTarget({ id: u.id, name: u.full_name ?? "this user" });
                            }}>Reject</Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>


          <TabsContent value="users" className="mt-6">
            <Card className="rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)] overflow-hidden"><CardHeader><CardTitle className="text-foreground">All users</CardTitle></CardHeader>
              <CardContent>
                <SearchBar value={userSearch} onChange={setUserSearch} placeholder="Search by name, email, phone or ID…" />
                {profiles.length === 0 ? <p className="text-sm text-muted-foreground">No users yet.</p> : (
                  <Table>
                    <TableHeader><TableRow className="bg-muted/50 hover:bg-muted/50"><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Phone</TableHead><TableHead>National ID</TableHead><TableHead>Role</TableHead><TableHead>Joined</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {profiles.filter((u) => { const q = userSearch.trim().toLowerCase(); return !q || [u.full_name, u.phone, emails[u.id], u.national_id].some((v) => (v ?? "").toLowerCase().includes(q)); }).map((u) => {
                        const roles = rolesByUser[u.id];
                        const roleLabel = displayRoles(roles, u.role);
                        const isCombo = roleLabel.includes("/");
                        return (
                          <TableRow key={u.id} className="hover:bg-muted/40 transition-colors">
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                {u.selfie_url ? <img src={u.selfie_url} alt="" className="w-8 h-8 rounded-full object-cover ring-2 ring-border" /> : <div className="w-8 h-8 rounded-full bg-muted" />}
                                {u.full_name ?? "—"}
                              </div>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-xs break-all">{emails[u.id] ?? "—"}</TableCell>
                            <TableCell className="text-muted-foreground">{u.phone ?? "—"}</TableCell>
                            <TableCell className="text-muted-foreground font-mono text-xs">{u.national_id ?? "—"}</TableCell>
                            <TableCell>
                              <Badge className={
                                roleLabel === "admin" ? "bg-purple-600 hover:bg-purple-700" :
                                isCombo ? "rounded-full bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15" :
                                roleLabel === "landlord" ? "bg-emerald-600 hover:bg-emerald-700" :
                                "rounded-full bg-brand/10 text-brand hover:bg-brand/10"
                              }>{roleLabel}</Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">{new Date(u.created_at).toLocaleDateString()}</TableCell>
                            <TableCell className="text-right">
                              <Button size="sm" variant="outline" className="rounded-full active:scale-95" onClick={() => setSelectedUser(u)}>
                                View more
                              </Button>
                              <Button size="sm" variant="outline" className="ml-2 rounded-full border-destructive/40 text-destructive hover:bg-destructive/10 active:scale-95" onClick={() => setUserToDelete(u)}>
                                Delete
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="messages" className="mt-6">
            <Card className="rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)] overflow-hidden">
              <CardHeader><CardTitle className="text-foreground">Contact form messages</CardTitle></CardHeader>
              <CardContent>
                {messages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No messages yet.</p>
                ) : (
                  <div className="space-y-3">
                    {messages.map((m) => (
                      <div key={m.id} className={`p-4 border rounded-2xl transition ${m.status === 'new' ? 'border-brand/30 border-l-4 border-l-brand bg-brand/5' : 'border-border bg-card'}`}>
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="text-sm">
                            <div className="font-semibold text-foreground">{m.name} {m.status === 'new' && <Badge className="ml-2 bg-amber-500">new</Badge>}</div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              From: <a href={`mailto:${m.email}`} className="text-brand underline">{m.email}</a>
                              {' · '}Reply to: <a href={`mailto:${m.callback_email}`} className="text-brand underline font-medium">{m.callback_email}</a>
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5">{new Date(m.created_at).toLocaleString()}</div>
                          </div>
                          <div className="flex gap-2">
                            {m.status === 'new' && (
                              <Button size="sm" variant="outline" className="rounded-full active:scale-95" onClick={async () => {
                                const { error } = await supabase.from('contact_messages').update({ status: 'read' }).eq('id', m.id);
                                if (error) { toast.error(error.message); return; }
                                setMessages((arr) => arr.map((x) => x.id === m.id ? { ...x, status: 'read' } : x));
                              }}>Mark read</Button>
                            )}
                            <Button size="sm" variant="destructive" className="rounded-full active:scale-95" onClick={async () => {
                              if (!window.confirm('Delete this message?')) return;
                              const { error } = await supabase.from('contact_messages').delete().eq('id', m.id);
                              if (error) { toast.error(error.message); return; }
                              setMessages((arr) => arr.filter((x) => x.id !== m.id));
                            }}>Delete</Button>
                          </div>
                        </div>
                        <p className="text-sm mt-3 whitespace-pre-wrap text-foreground">{m.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="roommates" className="mt-6">
            <Card className="rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)] overflow-hidden">
              <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <CardTitle className="text-foreground">Roommate requests</CardTitle>
                </div>
              </CardHeader>

              <CardContent>
                {roommates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No roommate requests yet.</p>
                ) : (
                  <div className="space-y-3">
                    {(() => {
                      // group by property
                      const groups: Record<string, RoommateRequest[]> = {};
                      for (const r of roommates) {
                        const key = (r.property_id || r.property_key || 'unknown') as string;
                        (groups[key] ||= []).push(r);
                      }
                      return Object.entries(groups).map(([key, items]) => {
                        const title = items[0]?.details?.property_title
                          || allProperties.find(p => p.id === items[0].property_id)?.title
                          || `Property ${key.slice(0,8)}`;
                        const searching = items.filter(i => i.status === 'searching');
                        const matched = items.filter(i => i.status === 'matched');
                        return (
                          <div key={key} className="border border-border rounded-2xl overflow-hidden bg-card">
                            <div className="bg-muted/50 border-b border-border px-4 py-2.5 flex items-center justify-between flex-wrap gap-2">
                              <div className="font-semibold flex items-center gap-2"><House className="size-4 shrink-0" aria-hidden="true" />{title}</div>
                              <div className="text-xs rounded-full bg-card border border-border px-2.5 py-0.5 text-muted-foreground">{searching.length} searching · {matched.length} matched</div>
                            </div>
                            <div className="divide-y divide-border">
                              {items.map(r => {
                                const prof = profiles.find(p => p.id === r.student_id);
                                const d = r.details || {};
                                const removing = deletingRoommateId === r.id;
                                return (
                                  <div key={r.id} className={`p-3 flex items-start gap-3 transition-all duration-300 ${removing ? 'opacity-0 translate-x-8' : 'opacity-100'}`}>
                                    {prof?.selfie_url
                                      ? <img src={prof.selfie_url} alt="" className="w-12 h-12 rounded-full object-cover ring-2 ring-border" />
                                      : <div className="w-12 h-12 rounded-full bg-muted grid place-items-center text-muted-foreground shrink-0"><UserRound className="size-5" aria-hidden="true" /></div>}
                                    <div className="flex-1 text-sm min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <strong className="text-foreground">{d.name || prof?.full_name || '—'}</strong>
                                        <Badge className={r.status === 'matched'
                                          ? 'rounded-full bg-brand text-white hover:bg-brand font-medium tracking-tight'
                                          : 'rounded-full bg-muted text-foreground hover:bg-muted font-medium tracking-tight'}>{r.status}</Badge>
                                        {d.cleanliness && <Badge variant="outline" className="text-xs gap-1"><BrushCleaning className="size-3" aria-hidden="true" />{d.cleanliness}</Badge>}
                                        {d.sleep && <Badge variant="outline" className="text-xs gap-1"><Moon className="size-3" aria-hidden="true" />{d.sleep}</Badge>}
                                      </div>
                                      <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1 flex-wrap"><Phone className="size-3" aria-hidden="true" />{d.phone || prof?.phone || '—'} · {new Date(r.created_at).toLocaleString()}</div>
                                      {d.bio && <div className="text-xs mt-1 italic text-muted-foreground">"{d.bio}"</div>}
                                      {d.notes && <div className="text-xs mt-1 text-foreground"><strong>Notes:</strong> {d.notes}</div>}
                                    </div>
                                    <Button size="sm" variant="outline" className="border-red-300 text-red-600 hover:bg-red-50 rounded-full"
                                      onClick={() => setRoommateToDelete(r)}>Delete</Button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </CardContent>
            </Card>

            <Dialog open={!!roommateToDelete} onOpenChange={(o) => { if (!o) setRoommateToDelete(null); }}>
              <DialogContent className="sm:max-w-md bg-card/90 backdrop-blur-xl border border-border rounded-3xl">
                <DialogHeader>
                  <DialogTitle className="text-foreground flex items-center gap-2"><Trash2 className="size-5 text-destructive" aria-hidden="true" />Delete roommate request?</DialogTitle>
                </DialogHeader>
                <p className="text-sm text-muted-foreground">
                  This permanently removes <strong>{roommateToDelete?.details?.name || "this student"}</strong>&apos;s roommate
                  request from the moderation queue and the public marketplace. This cannot be undone.
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" className="rounded-full" onClick={() => setRoommateToDelete(null)}>Cancel</Button>
                  <Button className="rounded-full bg-red-600 hover:bg-red-700 text-white" onClick={confirmDeleteRoommate}>Delete request</Button>
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>


          <TabsContent value="announce" className="mt-6">
            <Card className="max-w-2xl rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)]">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2"><Megaphone className="size-5 text-brand" aria-hidden="true" />Send an announcement to all users</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <label className="text-xs font-semibold uppercase text-muted-foreground">Title</label>
                  <input value={announceTitle} onChange={e => setAnnounceTitle(e.target.value)} maxLength={120}
                    className="w-full mt-1 px-3 py-2 border border-border bg-background rounded-xl transition focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
                    placeholder="e.g. New listings added this week" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-muted-foreground">Message</label>
                  <textarea value={announceBody} onChange={e => setAnnounceBody(e.target.value)} rows={4} maxLength={600}
                    className="w-full mt-1 px-3 py-2 border border-border bg-background rounded-xl transition focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/15 font-sans"
                    placeholder="Share important updates, maintenance windows, new features…" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-muted-foreground">Link (optional)</label>
                  <input value={announceLink} onChange={e => setAnnounceLink(e.target.value)} maxLength={200}
                    className="w-full mt-1 px-3 py-2 border border-border bg-background rounded-xl transition focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
                    placeholder="/listings.html or /home.html#features" />
                </div>
                <Button onClick={sendAnnouncement} disabled={sendingAnnounce} className="rounded-full bg-brand text-white hover:bg-brand/90 active:scale-95">
                  {sendingAnnounce ? "Sending…" : <><Send className="size-4" aria-hidden="true" />Send to {profiles.length} users</>}
                </Button>
                <p className="text-xs text-muted-foreground">Each user will get a notification in their bell + notifications page.</p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="agencies" className="mt-6">
            <Card className="rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)] overflow-hidden">
              <CardHeader><CardTitle className="text-foreground">Agency Verification Requests</CardTitle></CardHeader>
              <CardContent>
                {pendingAgencies.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No pending agency requests.</p>
                ) : (
                  <Table>
                    <TableHeader><TableRow className="bg-muted/50 hover:bg-muted/50">
                      <TableHead>Name</TableHead><TableHead>Phone</TableHead><TableHead>Email</TableHead><TableHead>Requested</TableHead><TableHead className="text-right">Actions</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {pendingAgencies.map((a) => (
                        <TableRow key={a.id} className="hover:bg-muted/40 transition-colors">
                          <TableCell className="font-medium">{a.full_name ?? "—"}</TableCell>
                          <TableCell className="text-muted-foreground">{a.phone ?? "—"}</TableCell>
                          <TableCell className="text-muted-foreground">{a.email ?? "—"}</TableCell>
                          <TableCell className="text-muted-foreground text-xs">{new Date(a.created_at).toLocaleDateString()}</TableCell>
                          <TableCell className="text-right space-x-2">
                            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => approveAgency(a.id)}>Approve Agency</Button>
                            <Button size="sm" variant="destructive" className="rounded-full active:scale-95" onClick={() => declineAgency(a.id)}>Decline</Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="testimonials" className="mt-6">
            <Card className="rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)] overflow-hidden">
              <CardHeader><CardTitle className="text-foreground">Pending Testimonials</CardTitle></CardHeader>
              <CardContent>
                {testimonials.filter(t => !t.is_approved).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No pending testimonials.</p>
                ) : (
                  <div className="space-y-3">
                    {testimonials.filter(t => !t.is_approved).map(t => (
                      <div key={t.id} className="p-4 border border-border rounded-2xl bg-muted/30">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="font-semibold text-foreground">{t.user_name} <span className="text-xs font-normal text-muted-foreground">— {t.user_location}</span></div>
                            <blockquote className="mt-2 text-sm italic text-muted-foreground">"{t.quote}"</blockquote>
                            <div className="text-xs text-muted-foreground mt-2">Submitted {new Date(t.created_at).toLocaleString()}</div>
                          </div>
                          <div className="flex flex-col gap-2 shrink-0">
                            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => approveTestimonial(t.id)}>Approve</Button>
                            <Button size="sm" variant="destructive" className="rounded-full active:scale-95" onClick={() => deleteTestimonial(t.id)}>Delete</Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {testimonials.filter(t => t.is_approved).length > 0 && (
                  <div className="mt-8">
                    <h4 className="font-semibold text-foreground mb-3">Approved ({testimonials.filter(t => t.is_approved).length})</h4>
                    <div className="space-y-2">
                      {testimonials.filter(t => t.is_approved).map(t => (
                        <div key={t.id} className="p-3 border border-border rounded-2xl bg-card flex items-start justify-between gap-3">
                          <div className="flex-1 text-sm">
                            <span className="font-medium">{t.user_name}</span> <span className="text-muted-foreground text-xs">— {t.user_location}</span>
                            <div className="text-muted-foreground italic mt-1">"{t.quote}"</div>
                          </div>
                          <Button size="sm" variant="destructive" className="rounded-full active:scale-95" onClick={() => deleteTestimonial(t.id)}>Delete</Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>


      </main>

      <Dialog open={!!selected} onOpenChange={(o) => { if (!o) { setSelected(null); setSelectedLandlord(null); setSelectedVideoUrl(null); } }}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto rounded-3xl bg-card/95 backdrop-blur-xl">
          <DialogHeader><DialogTitle>{selected?.title}</DialogTitle></DialogHeader>
          {selected && (
            <div className="space-y-4 text-sm">
              {selected.image_urls && selected.image_urls.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {selected.image_urls.map((u, i) => (
                    <a key={i} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="w-full aspect-square object-cover rounded-xl transition hover:opacity-90" /></a>
                  ))}
                </div>
              )}
              {selected.video_url && (
                <div>
                  <div className="text-xs font-semibold uppercase text-muted-foreground mb-1">Video tour</div>
                  {selectedVideoUrl ? (
                    <video src={selectedVideoUrl} controls preload="metadata" className="w-full max-h-[480px] rounded-2xl bg-black" />
                  ) : (
                    <div className="text-xs text-muted-foreground">Loading video…</div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Status">{selected.status}</Field>
                <Field label="Occupancy">{selected.occupancy}</Field>
                <Field label="Price">TSh {Number(selected.price).toLocaleString()}</Field>
                <Field label="Type">{selected.property_type ?? "—"}</Field>
                <Field label="Furnishing">{selected.furnishing ?? "—"}</Field>
                <Field label="Beds / Baths">{selected.beds ?? "—"} / {selected.baths ?? "—"}</Field>
                <Field label="Size (sqm)">{selected.size_sqm ?? "—"}</Field>
                <Field label="Deposit (months)">{selected.deposit_months ?? "—"}</Field>
                <Field label="Available from">{selected.available_from ?? "—"}</Field>
                <Field label="Contact phone">{selected.contact_phone ?? "—"}</Field>
                <Field label="City">{selected.city ?? "—"}</Field>
                <Field label="Neighbourhood">{selected.neighbourhood ?? "—"}</Field>
                <Field label="Latitude">{selected.lat ?? "—"}</Field>
                <Field label="Longitude">{selected.lng ?? "—"}</Field>
                <Field label="Address" wide>{selected.address}</Field>
                <Field label="Amenities" wide>{selected.amenities?.length ? selected.amenities.join(", ") : "—"}</Field>
                <Field label="Description" wide>{selected.description ?? "—"}</Field>
                <Field label="Created">{new Date(selected.created_at).toLocaleString()}</Field>
              </div>

              <div className="border-t pt-4">
                <h4 className="font-semibold mb-2">Landlord</h4>
                {selectedLandlord ? (
                  <div className="flex gap-4">
                    {selectedLandlord.selfie_url ? <img src={selectedLandlord.selfie_url} alt="" className="w-20 h-20 rounded-full object-cover" /> : <div className="w-20 h-20 rounded-full bg-muted" />}
                    <div className="grid grid-cols-2 gap-3 flex-1">
                      <Field label="Name">{selectedLandlord.full_name ?? "—"}</Field>
                      <Field label="Phone">{selectedLandlord.phone ?? "—"}</Field>
                      <Field label="National ID">{selectedLandlord.national_id ?? "—"}</Field>
                      <Field label="Bio" wide>{selectedLandlord.bio ?? "—"}</Field>
                      <Field label="Landlord ID" wide><span className="font-mono text-xs">{selectedLandlord.id}</span></Field>
                    </div>
                  </div>
                ) : <p className="text-muted-foreground">Loading landlord…</p>}
              </div>

              <div className="flex gap-2 pt-2">
                {selected.status === "pending" && <>
                  <Button onClick={() => moderate(selected.id, "approved")} className="rounded-full bg-brand text-white hover:bg-brand/90 active:scale-95">Approve</Button>
                  <Button variant="destructive" className="rounded-full" onClick={() => moderate(selected.id, "rejected")}>Reject</Button>
                </>}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedUser} onOpenChange={(o) => { if (!o) setSelectedUser(null); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl bg-card/95 backdrop-blur-xl">
          <DialogHeader><DialogTitle>User profile — {selectedUser?.full_name ?? "—"}</DialogTitle></DialogHeader>
          {selectedUser && (
            <div className="space-y-5 text-sm">
              <div className="flex items-start gap-4">
                {selectedUser.selfie_url ? (
                  <a href={selectedUser.selfie_url} target="_blank" rel="noreferrer">
                    <img src={selectedUser.selfie_url} alt="Profile selfie" className="w-32 h-32 rounded-xl object-cover ring-2 ring-border" />
                  </a>
                ) : (
                  <div className="w-32 h-32 rounded-xl bg-muted flex items-center justify-center text-muted-foreground text-xs">No selfie</div>
                )}
                <div className="flex-1 grid grid-cols-2 gap-3">
                  <Field label="Full name">{selectedUser.full_name ?? "—"}</Field>
                  <Field label="Role(s)">{displayRoles(rolesByUser[selectedUser.id], selectedUser.role)}</Field>
                  <Field label="Email">{emails[selectedUser.id] ?? "—"}</Field>
                  <Field label="Phone">{selectedUser.phone ?? "—"}</Field>
                  <Field label="National ID">{selectedUser.national_id ?? "—"}</Field>
                  <Field label="Cleanliness">{selectedUser.cleanliness_preference ?? "—"}</Field>
                  <Field label="Sleep schedule">{selectedUser.sleep_schedule ?? "—"}</Field>
                  <Field label="Joined">{new Date(selectedUser.created_at).toLocaleString()}</Field>
                  <Field label="Updated">{new Date(selectedUser.updated_at).toLocaleString()}</Field>
                </div>
              </div>
              <Field label="Bio" wide>{selectedUser.bio ?? "—"}</Field>
              <Field label="User ID" wide><span className="font-mono text-xs">{selectedUser.id}</span></Field>

              <div className="border-t pt-4 space-y-3">
                <h4 className="font-semibold text-foreground">Identity verification</h4>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Status">
                    <Badge className={
                      selectedUser.verification_status === "approved" ? "bg-emerald-600" :
                      selectedUser.verification_status === "rejected" ? "bg-red-600" :
                      "bg-amber-500"
                    }>{selectedUser.verification_status ?? "pending"}</Badge>
                  </Field>
                  <Field label="OCR attempts">{selectedUser.ocr_attempts ?? 0} / 3</Field>
                  {selectedUser.university && <Field label="University">{selectedUser.university}</Field>}
                  {selectedUser.student_reg_no && <Field label="Reg #">{selectedUser.student_reg_no}</Field>}
                </div>
                {selectedUser.ocr_data && (
                  <pre className="text-xs bg-muted/50 border border-border rounded-xl p-3 overflow-auto max-h-40">{JSON.stringify(selectedUser.ocr_data, null, 2)}</pre>
                )}
                <div className="grid grid-cols-3 gap-2">
                  {selectedUser.nid_front_url && <a href={selectedUser.nid_front_url} target="_blank" rel="noreferrer"><img src={selectedUser.nid_front_url} alt="NID front" className="w-full aspect-video object-cover rounded-xl border border-border" /><div className="text-xs text-center mt-1">NID front</div></a>}
                  {selectedUser.nid_back_url && <a href={selectedUser.nid_back_url} target="_blank" rel="noreferrer"><img src={selectedUser.nid_back_url} alt="NID back" className="w-full aspect-video object-cover rounded-xl border border-border" /><div className="text-xs text-center mt-1">NID back</div></a>}
                  {selectedUser.student_id_url && <a href={selectedUser.student_id_url} target="_blank" rel="noreferrer"><img src={selectedUser.student_id_url} alt="Student ID" className="w-full aspect-video object-cover rounded-xl border border-border" /><div className="text-xs text-center mt-1">Student ID</div></a>}
                </div>
                {selectedUser.verification_status !== "approved" && (
                  <div className="flex gap-2">
                    <Button size="sm" className="rounded-full bg-brand text-white hover:bg-brand/90 active:scale-95" onClick={() => setVerification(selectedUser.id, "approved")}>Approve</Button>
                    <Button size="sm" variant="destructive" className="rounded-full active:scale-95" onClick={() => {
                      setRejectReason(""); setRejectTarget({ id: selectedUser.id, name: selectedUser.full_name ?? "this user" });
                    }}>Reject</Button>
                  </div>
                )}
              </div>

              <div className="border-t pt-4 space-y-2">
                <h4 className="font-semibold text-destructive">Danger zone</h4>
                <p className="text-xs text-muted-foreground">Permanently remove this account and its login.</p>
                <Button size="sm" variant="destructive" className="rounded-full active:scale-95" onClick={() => setUserToDelete(selectedUser)}>Delete account</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejectTarget} onOpenChange={(o) => { if (!o) setRejectTarget(null); }}>
        <DialogContent className="sm:max-w-md bg-card/90 backdrop-blur-xl border border-border rounded-3xl">
          <DialogHeader><DialogTitle className="text-foreground flex items-center gap-2"><XCircle className="size-5 text-destructive" aria-hidden="true" />Reject verification</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Tell <strong className="text-foreground">{rejectTarget?.name}</strong> why their verification was declined (optional).</p>
          <div className="flex flex-wrap gap-2">
            {["Blurry ID photo", "Details don't match", "Incomplete documents", "Invalid student ID"].map((t) => (
              <button key={t} type="button" onClick={() => setRejectReason(t)} className={`rounded-full border px-3 py-1 text-xs font-medium transition active:scale-95 ${rejectReason === t ? "border-brand bg-brand/10 text-brand" : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"}`}>{t}</button>
            ))}
          </div>
          <textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} rows={3} maxLength={300} aria-label="Reason for rejection" placeholder="Write a reason…" className="w-full px-3 py-2 border border-border bg-background text-foreground rounded-xl transition focus:outline-hidden focus:border-brand focus:ring-4 focus:ring-brand/15" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button variant="destructive" className="rounded-full" onClick={() => { if (rejectTarget) setVerification(rejectTarget.id, "rejected", rejectReason.trim()); setRejectTarget(null); }}>Reject</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!userToDelete} onOpenChange={(o) => { if (!o && !deletingUser) setUserToDelete(null); }}>
        <DialogContent className="sm:max-w-md bg-card/90 backdrop-blur-xl border border-border rounded-3xl">
          <DialogHeader><DialogTitle className="text-foreground">Delete this account?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            This permanently deletes <strong className="text-foreground">{userToDelete?.full_name ?? "this user"}</strong>{userToDelete && emails[userToDelete.id] ? ` (${emails[userToDelete.id]})` : ""}&apos;s account, profile and login. This cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" className="rounded-full" disabled={deletingUser} onClick={() => setUserToDelete(null)}>Cancel</Button>
            <Button variant="destructive" className="rounded-full" disabled={deletingUser} onClick={confirmDeleteUser}>{deletingUser ? "Deleting…" : "Delete account"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <div className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">{label}</div>
      <div className="font-medium break-words text-foreground">{children}</div>
    </div>
  );
}

function PropertyTable({ items, onOpen, showActions, onModerate }: {
  items: Property[]; onOpen: (p: Property) => void;
  showActions?: boolean; onModerate?: (id: string, s: "approved" | "rejected") => void;
}) {
  if (!items.length) return <Card className="rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)] overflow-hidden"><CardContent className="py-8"><p className="text-sm text-muted-foreground text-center">No properties.</p></CardContent></Card>;
  return (
    <Card className="rounded-[20px] border-border shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)] overflow-hidden"><CardContent className="p-0">
      <Table>
        <TableHeader><TableRow className="bg-muted/50 hover:bg-muted/50"><TableHead>Title</TableHead><TableHead>City</TableHead><TableHead>Price</TableHead><TableHead>Status</TableHead><TableHead>Occupancy</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
        <TableBody>
          {items.map((p) => (
            <TableRow key={p.id} className="cursor-pointer hover:bg-muted/40 transition-colors" onClick={() => onOpen(p)}>
              <TableCell className="font-medium">{p.title}</TableCell>
              <TableCell className="text-muted-foreground">{p.city ?? p.address}</TableCell>
              <TableCell>TSh {Number(p.price).toLocaleString()}</TableCell>
              <TableCell><Badge variant={p.status === "approved" ? "default" : p.status === "rejected" ? "destructive" : "secondary"} className={p.status === "approved" ? "rounded-full bg-brand/10 text-brand hover:bg-brand/10" : ""}>{p.status}</Badge></TableCell>
              <TableCell><Badge variant={p.occupancy === "occupied" ? "destructive" : "secondary"}>{p.occupancy}</Badge></TableCell>
              <TableCell className="text-right space-x-2" onClick={(e) => e.stopPropagation()}>
                <Button size="sm" variant="outline" className="rounded-full active:scale-95" onClick={() => onOpen(p)}><Eye className="size-3.5" aria-hidden="true" />View</Button>
                {showActions && onModerate && p.status === "pending" && <>
                  <Button size="sm" className="rounded-full bg-brand text-white hover:bg-brand/90 active:scale-95" onClick={() => onModerate(p.id, "approved")}><Check className="size-3.5" aria-hidden="true" />Approve</Button>
                  <Button size="sm" variant="destructive" className="rounded-full active:scale-95" onClick={() => onModerate(p.id, "rejected")}><X className="size-3.5" aria-hidden="true" />Reject</Button>
                </>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </CardContent></Card>
  );
}

function StatCard({ label, value, icon, tone = "brand" }: { label: string; value: number; icon: React.ReactNode; tone?: "brand" | "amber" | "emerald" | "red" }) {
  const tones = { brand: "bg-brand/10 text-brand", amber: "bg-amber-500/15 text-amber-600 dark:text-amber-300", emerald: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300", red: "bg-red-500/15 text-red-600 dark:text-red-300" };
  return (
    <div className="group rounded-[20px] border border-border bg-card p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,.08)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_-8px_rgba(15,23,42,.15)]">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        <span className={`grid h-9 w-9 place-items-center rounded-full text-base ${tones[tone]}`}>{icon}</span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-foreground">{value.toLocaleString()}</p>
    </div>
  );
}

function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative mb-4 max-w-md">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="w-full rounded-full border border-border bg-card py-2 pl-10 pr-4 text-sm text-foreground shadow-sm transition focus:outline-hidden focus:border-brand focus:ring-4 focus:ring-brand/15" />
    </div>
  );
}
