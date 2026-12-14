CREATE TABLE public.property_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  room_name text NOT NULL CHECK (length(trim(room_name)) BETWEEN 1 AND 80),
  room_type text NOT NULL DEFAULT 'single' CHECK (room_type IN ('single','double','master_ensuite','studio','shared_2','shared_4')),
  price numeric NOT NULL CHECK (price >= 0),
  deposit_months integer CHECK (deposit_months IS NULL OR deposit_months BETWEEN 0 AND 24),
  occupancy text NOT NULL DEFAULT 'vacant' CHECK (occupancy IN ('vacant','reserved','occupied')),
  gender_preference text NOT NULL DEFAULT 'any' CHECK (gender_preference IN ('any','male_only','female_only')),
  amenities text[] NOT NULL DEFAULT '{}',
  image_urls text[] NOT NULL DEFAULT '{}',
  available_from date,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX property_rooms_property_idx ON public.property_rooms (property_id, sort_order);
ALTER TABLE public.property_rooms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public views rooms of approved listings" ON public.property_rooms FOR SELECT TO anon
  USING (property_id IN (SELECT id FROM public.properties WHERE status = 'approved'));
CREATE POLICY "Signed-in view rooms" ON public.property_rooms FOR SELECT TO authenticated
  USING (property_id IN (SELECT id FROM public.properties WHERE status = 'approved' OR landlord_id = (select auth.uid())) OR (select public.is_admin((select auth.uid()))));
CREATE POLICY "Owners add rooms" ON public.property_rooms FOR INSERT TO authenticated
  WITH CHECK (property_id IN (SELECT id FROM public.properties WHERE landlord_id = (select auth.uid())) OR (select public.is_admin((select auth.uid()))));
CREATE POLICY "Owners update rooms" ON public.property_rooms FOR UPDATE TO authenticated
  USING (property_id IN (SELECT id FROM public.properties WHERE landlord_id = (select auth.uid())) OR (select public.is_admin((select auth.uid()))))
  WITH CHECK (property_id IN (SELECT id FROM public.properties WHERE landlord_id = (select auth.uid())) OR (select public.is_admin((select auth.uid()))));
CREATE POLICY "Owners delete rooms" ON public.property_rooms FOR DELETE TO authenticated
  USING (property_id IN (SELECT id FROM public.properties WHERE landlord_id = (select auth.uid())) OR (select public.is_admin((select auth.uid()))));

CREATE TRIGGER update_property_rooms_updated_at BEFORE UPDATE ON public.property_rooms
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

GRANT SELECT ON public.property_rooms TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_rooms TO authenticated;

ALTER TABLE public.viewing_requests ADD COLUMN room_id uuid REFERENCES public.property_rooms(id) ON DELETE SET NULL;
CREATE INDEX viewing_requests_room_idx ON public.viewing_requests (room_id);