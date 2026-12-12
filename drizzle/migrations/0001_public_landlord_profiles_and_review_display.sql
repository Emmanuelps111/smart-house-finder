CREATE FUNCTION public.get_listing_landlord_public(_landlord_id uuid)
RETURNS TABLE(id uuid, full_name text, selfie_url text, phone text, property_count bigint, account_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
SELECT p.id, p.full_name, p.selfie_url,
 CASE WHEN auth.uid() IS NOT NULL THEN p.phone ELSE NULL END,
 (SELECT count(*) FROM public.properties pr WHERE pr.landlord_id=p.id AND pr.status='approved'),
 CASE WHEN p.role='agency' AND p.agency_status='approved' THEN 'agency' ELSE 'landlord' END
FROM public.profiles p WHERE p.id=_landlord_id
AND EXISTS (SELECT 1 FROM public.properties pr WHERE pr.landlord_id=p.id AND pr.status='approved');
$$;
REVOKE ALL ON FUNCTION public.get_listing_landlord_public(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_listing_landlord_public(uuid) TO anon, authenticated, service_role;
CREATE FUNCTION public.list_property_reviews_public(_property_ids uuid[])
RETURNS TABLE(id uuid, reviewer_id uuid, property_id uuid, rating smallint, comment text, created_at timestamptz, updated_at timestamptz, reviewer_name text, reviewer_avatar text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
SELECT r.id, CASE WHEN r.reviewer_id=auth.uid() THEN r.reviewer_id ELSE NULL END, r.property_id, r.rating, r.comment, r.created_at, r.updated_at, p.full_name, p.selfie_url
FROM public.property_reviews r JOIN public.properties pr ON pr.id=r.property_id LEFT JOIN public.profiles p ON p.id=r.reviewer_id
WHERE r.property_id=ANY(_property_ids) AND (pr.status='approved' OR (auth.uid() IS NOT NULL AND (r.reviewer_id=auth.uid() OR pr.landlord_id=auth.uid() OR public.is_admin(auth.uid()))))
ORDER BY r.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.list_property_reviews_public(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_property_reviews_public(uuid[]) TO anon, authenticated, service_role;