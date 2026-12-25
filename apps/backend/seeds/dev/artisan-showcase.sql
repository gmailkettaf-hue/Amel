-- Development-only seed: one internal showcase artisan using the production artisan schema.
-- Apply only to a disposable/local development D1 after migrations 0001-0031.
-- No OAuth identity is created. is_available stays 0 and is_showcase prevents marketplace actions.
PRAGMA foreign_keys = ON;
BEGIN TRANSACTION;

INSERT OR IGNORE INTO users (id, phone, display_name, status, created_at, updated_at)
VALUES ('01JGF7K8M4N2Q6R9T3V5W7X1Y2', NULL, 'كهربائي منازل', 'active', 1766620800000, 1766620800000);

INSERT OR IGNORE INTO user_roles (user_id, role, assigned_at)
VALUES ('01JGF7K8M4N2Q6R9T3V5W7X1Y2', 'artisan', 1766620800000);

UPDATE artisan_profiles
SET display_name = 'كهربائي منازل',
    bio = 'خدمات الكهرباء المنزلية وصيانة الأعطال وتركيب الإنارة.',
    commune = 'العلمة',
    years_experience = 8,
    is_available = 0,
    is_showcase = 1,
    approval_status = 'approved',
    approval_reason = NULL,
    reviewed_at = NULL,
    reviewed_by = NULL,
    updated_at = 1766620800000
WHERE user_id = '01JGF7K8M4N2Q6R9T3V5W7X1Y2';

INSERT OR IGNORE INTO artisan_service_offerings
(id, artisan_id, category_id, item_id, title, description, price_min, price_max, price_type, is_active, created_at, updated_at)
VALUES
('01JGF7M1A2B3C4D5E6F7G8H9J0', '01JGF7K8M4N2Q6R9T3V5W7X1Y2',
 '01ARZ3NDEKTSV4RRFFQ69G5F02', '01ARZ3NDEKTSV4RRFFQ69G5G03',
 'إصلاح الأعطال الكهربائية', 'تشخيص وإصلاح الأعطال الكهربائية المنزلية.', 2000, 6000, 'starting_at', 1, 1766620800000, 1766620800000);

COMMIT;
