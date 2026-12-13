import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

// Stores the uploaded ID documents and marks the account pending admin review.
// No automatic reading of documents: an admin approves or rejects manually.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type",
};

export const Route = createFileRoute("/api/verify-id")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        try {
          const auth = request.headers.get("authorization") ?? "";
          const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
          if (!token) return new Response("Unauthorized", { status: 401, headers: CORS });

          const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data: claims, error: cErr } = await supabase.auth.getClaims(token);
          if (cErr || !claims?.claims?.sub) return new Response("Invalid token", { status: 401, headers: CORS });
          const userId = claims.claims.sub as string;

          const body = (await request.json()) as { role?: string; id_front_url?: string; id_back_url?: string };
          const isUrl = (v: unknown) => typeof v === "string" && /^https:\/\//.test(v) && v.length < 2000;
          if ((body.role !== "landlord" && body.role !== "student") || !isUrl(body.id_front_url) ||
              (body.id_back_url != null && !isUrl(body.id_back_url))) {
            return Response.json({ error: "Missing required fields" }, { status: 400, headers: CORS });
          }

          const { data: profile, error: pErr } = await supabase
            .from("profiles").select("verification_status").eq("id", userId).single();
          if (pErr) throw pErr;
          if (profile?.verification_status === "approved") {
            return Response.json({ status: "approved" }, { headers: CORS });
          }

          const patch: Record<string, unknown> = {
            verification_status: "pending",
            nid_front_url: body.id_front_url,
            nid_back_url: body.id_back_url ?? null,
          };
          if (body.role === "student") patch.student_id_url = body.id_front_url;
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error: uErr } = await supabaseAdmin.from("profiles").update(patch as never).eq("id", userId);
          if (uErr) throw uErr;

          return Response.json({ status: "pending" }, { headers: CORS });
        } catch (e) {
          console.error("submit-id error", e);
          return Response.json({ error: "Could not save your documents. Please try again." }, { status: 500, headers: CORS });
        }
      },
    },
  },
});
