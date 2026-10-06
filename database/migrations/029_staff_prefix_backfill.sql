SET NAMES utf8mb4;
SET time_zone = '+07:00';

UPDATE teachers t
INNER JOIN (
  SELECT name_th,MIN(id) prefix_id
  FROM ref_prefixes
  WHERE is_active=TRUE
    AND person_type IN ('staff','all')
  GROUP BY name_th
  HAVING COUNT(*)=1
) matched_prefix ON matched_prefix.name_th=TRIM(t.prefix)
SET t.prefix_id=matched_prefix.prefix_id
WHERE t.deleted_at IS NULL
  AND t.prefix_id IS NULL;
