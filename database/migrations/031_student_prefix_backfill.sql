SET NAMES utf8mb4;
SET time_zone = '+07:00';

UPDATE students s
INNER JOIN (
  SELECT name_th,MIN(id) prefix_id
  FROM ref_prefixes
  WHERE is_active=TRUE
    AND person_type IN ('student','all')
  GROUP BY name_th
  HAVING COUNT(*)=1
) matched_prefix ON matched_prefix.name_th=TRIM(s.prefix)
SET s.prefix_id=matched_prefix.prefix_id
WHERE s.deleted_at IS NULL
  AND s.prefix_id IS NULL;
