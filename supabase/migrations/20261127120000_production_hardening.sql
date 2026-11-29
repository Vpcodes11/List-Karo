-- ==============================================================================
-- Production hardening
-- ==============================================================================

-- 1. Users could update their own profile row, including `role`, and make themselves admin.
--    Only the name is user-editable now; roles are set by you in the SQL editor.
DROP POLICY IF EXISTS "Users can manage own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
REVOKE UPDATE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (full_name, updated_at) ON public.profiles TO authenticated;

ALTER FUNCTION public.is_admin() SET search_path = '';
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- 2. Profile + free plan for every new account.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email) VALUES (NEW.id, COALESCE(NEW.email, '')) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.subscriptions (user_id, plan, status, provider, product_limit, current_period_end)
    VALUES (NEW.id, 'free', 'active', 'dodo', 10, NOW() + INTERVAL '100 years');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Payments moved to Dodo Payments; one subscription row per user, kept in sync by the webhook.
ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_provider_check;
ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_provider_check CHECK (provider IN ('razorpay', 'stripe', 'dodo'));
ALTER TABLE public.subscriptions ALTER COLUMN provider SET DEFAULT 'dodo';
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS provider_customer_id TEXT;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS provider_status TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_user_unique ON public.subscriptions(user_id);

CREATE TABLE IF NOT EXISTS public.webhook_events (
    id TEXT PRIMARY KEY,
    type TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY; -- no policies: service role only

-- 4. Exports are rebuilt on download from the listings they contained (serverless has no memory).
ALTER TABLE public.exports ADD COLUMN IF NOT EXISTS listing_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 5. Seller details that marketplaces require on every listing (legal metrology), set once in Settings.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS seller_details JSONB NOT NULL DEFAULT '{}'::jsonb;
GRANT UPDATE (seller_details) ON public.profiles TO authenticated;

-- 6. One Shopify store belongs to one account at a time.
CREATE INDEX IF NOT EXISTS idx_stores_shop_domain ON public.stores(shop_domain);
