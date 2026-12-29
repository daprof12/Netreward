-- Migration: Add service_type column and store-specific fields to services table
-- Also add store_service_id to campaigns table

-- 1. Add service_type to services table
ALTER TABLE services 
  ADD COLUMN IF NOT EXISTS service_type TEXT NOT NULL DEFAULT 'sp' CHECK (service_type IN ('sp', 'store'));

-- 2. Add store-specific columns  
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES store_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS business_address TEXT,
  ADD COLUMN IF NOT EXISTS business_reg_number TEXT,
  ADD COLUMN IF NOT EXISTS linux_url TEXT;

-- 3. Add serviceId (store service) linkage to campaigns
ALTER TABLE campaigns
  ADD COLUMN IF NOT EXISTS store_service_id UUID REFERENCES services(id) ON DELETE SET NULL;

-- 4. Index for filtering by service_type
CREATE INDEX IF NOT EXISTS idx_services_service_type ON services(service_type);
CREATE INDEX IF NOT EXISTS idx_services_store_id ON services(store_id);

-- 5. When admin sets a store service to active, generate the sdk_key if not already present
-- (This is handled in the app layer via AdminServices.tsx + supabase RPC or direct insert)
