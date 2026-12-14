-- Canonical shelf for the site: public/data/silicon_valley_latest.json
-- Schema version 1. Field names match src/types.ts and pipeline/generate_sample.py.
--
-- Usage, from the repository root, after pipeline/fetch_snapshots.py:
--   duckdb -c ".read pipeline/build_metrics.sql"
--
-- Reads data/snapshots/*.json (the last 14 days ending on the newest file),
-- normalizes a title across the eBook and the physical book (audiobooks are
-- dropped; hardcover and paperback collapse into one book), and writes waits as
--   Libby    weeks = (holds / copies) * 14 / 7
--   Physical weeks = (holds / copies) * 21 / 7
-- Plus a 14-day hold sparkline, the 7-day hold change, and the cross-city
-- wait gap for the same format. Lonely picks are titles whose every current
-- listing is exactly 1 copy and 1 hold.
--
-- This is a template query for the daily workflow. It does not embed tokens.

CREATE OR REPLACE TEMP TABLE snapshot_files AS
SELECT date, libraries
FROM read_json_auto('data/snapshots/*.json', union_by_name = true);

CREATE OR REPLACE TEMP TABLE bounds AS
SELECT max(date) AS max_d, max(date) - INTERVAL 13 DAY AS min_d
FROM snapshot_files;

CREATE OR REPLACE TEMP TABLE spine AS
SELECT (SELECT max_d FROM bounds) - i * INTERVAL 1 DAY AS d
FROM range(0, 14) t(i);

CREATE OR REPLACE TEMP TABLE observed AS
SELECT
    f.date,
    lib.library_id AS library_id,
    item.title AS title,
    item.author AS author,
    item.isbn AS isbn,
    item.format AS format,
    item.genre AS genre,
    item.mood AS mood,
    item.copies_owned AS copies_owned,
    item.active_holds AS active_holds
FROM snapshot_files f
CROSS JOIN bounds b,
UNNEST(f.libraries) AS u(lib),
UNNEST(lib.items) AS v(item)
WHERE f.date BETWEEN b.min_d AND b.max_d
  AND item.copies_owned > 0
  AND item.active_holds IS NOT NULL
  AND item.format IN (
      'libby_ebook',
      'ebook',
      'physical_book',
      'book',
      'physical_hardcover',
      'physical_paperback'
  );

CREATE OR REPLACE TEMP TABLE keyed AS
SELECT
    date,
    library_id,
    regexp_replace(
        lower(trim(split_part(split_part(title, ':', 1), '—', 1))),
        '[^a-z0-9]+',
        '',
        'g'
    ) || '|' || regexp_replace(lower(coalesce(author, '')), '[^a-z0-9]+', '', 'g') AS title_key,
    title,
    author,
    isbn,
    CASE
        WHEN format IN ('libby_ebook', 'ebook') THEN 'libby_ebook'
        ELSE 'physical_book'
    END AS format,
    CASE WHEN genre = 'Nonfiction' THEN 'Nonfiction' ELSE 'Fiction' END AS genre,
    coalesce(nullif(mood, ''), 'Literary') AS mood,
    copies_owned,
    active_holds
FROM observed
WHERE title IS NOT NULL AND title <> '';

-- One eBook and one book per title, library, and day.
-- Print editions are summed so a hardcover and a paperback are a single book.
CREATE OR REPLACE TEMP TABLE daily_raw AS
SELECT
    date,
    library_id,
    title_key,
    format,
    arg_max(title, active_holds) AS title,
    arg_max(author, active_holds) AS author,
    arg_max(isbn, active_holds) AS isbn,
    arg_max(genre, active_holds) AS genre,
    arg_max(mood, active_holds) AS mood,
    sum(copies_owned) AS copies_owned,
    sum(active_holds) AS active_holds
FROM keyed
GROUP BY date, library_id, title_key, format;

-- Only titles still on the shelf the newest day.
CREATE OR REPLACE TEMP TABLE current_keys AS
SELECT title_key, library_id, format
FROM daily_raw
WHERE date = (SELECT max_d FROM bounds);

CREATE OR REPLACE TEMP TABLE daily_filled AS
WITH grid AS (
    SELECT k.title_key, k.library_id, k.format, s.d
    FROM current_keys k
    CROSS JOIN spine s
),
joined AS (
    SELECT
        g.title_key,
        g.library_id,
        g.format,
        g.d,
        d.copies_owned,
        d.active_holds
    FROM grid g
    LEFT JOIN daily_raw d
        ON d.title_key = g.title_key
       AND d.library_id = g.library_id
       AND d.format = g.format
       AND d.date = g.d
),
carried AS (
    SELECT
        title_key,
        library_id,
        format,
        d,
        copies_owned,
        coalesce(
            active_holds,
            last_value(active_holds IGNORE NULLS) OVER (
                PARTITION BY title_key, library_id, format
                ORDER BY d
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
            ),
            first_value(active_holds IGNORE NULLS) OVER (
                PARTITION BY title_key, library_id, format
                ORDER BY d
                ROWS BETWEEN CURRENT ROW AND UNBOUNDED FOLLOWING
            ),
            0
        ) AS holds_filled
    FROM joined
)
SELECT * FROM carried;

CREATE OR REPLACE TEMP TABLE latest AS
SELECT
    d.title_key,
    d.library_id,
    d.format,
    r.title,
    r.author,
    r.isbn,
    r.genre,
    r.mood,
    r.copies_owned,
    r.active_holds,
    d.holds_filled AS holds_today
FROM daily_filled d
JOIN daily_raw r
  ON r.title_key = d.title_key
 AND r.library_id = d.library_id
 AND r.format = d.format
 AND r.date = d.d
WHERE d.d = (SELECT max_d FROM bounds);

CREATE OR REPLACE TEMP TABLE week_ago AS
SELECT title_key, library_id, format, holds_filled AS holds_7d_ago
FROM daily_filled
WHERE d = (SELECT max_d FROM bounds) - INTERVAL 7 DAY;

CREATE OR REPLACE TEMP TABLE sparks AS
SELECT
    title_key,
    library_id,
    format,
    list(holds_filled ORDER BY d) AS sparkline_14d
FROM daily_filled
GROUP BY title_key, library_id, format;

CREATE OR REPLACE TEMP TABLE measured AS
SELECT
    l.title_key,
    l.library_id,
    l.format,
    l.title,
    l.author,
    l.isbn,
    l.genre,
    l.mood,
    l.copies_owned,
    l.active_holds,
    coalesce(w.holds_7d_ago, l.active_holds) AS holds_7d_ago,
    l.active_holds - coalesce(w.holds_7d_ago, l.active_holds) AS holds_delta_7d,
    round(l.active_holds * 1.0 / l.copies_owned, 1) AS holds_per_copy,
    round(
        (l.active_holds * 1.0 / l.copies_owned)
        * CASE WHEN l.format LIKE 'libby%' THEN 14 ELSE 21 END
        / 7,
        1
    ) AS est_wait_weeks,
    round(
        (l.active_holds * 1.0 / l.copies_owned)
        * CASE WHEN l.format LIKE 'libby%' THEN 14 ELSE 21 END
        / 7,
        1
    ) - round(
        (coalesce(w.holds_7d_ago, l.active_holds) * 1.0 / l.copies_owned)
        * CASE WHEN l.format LIKE 'libby%' THEN 14 ELSE 21 END
        / 7,
        1
    ) AS wait_delta_weeks_7d,
    s.sparkline_14d
FROM latest l
LEFT JOIN week_ago w
  ON w.title_key = l.title_key
 AND w.library_id = l.library_id
 AND w.format = l.format
JOIN sparks s
  ON s.title_key = l.title_key
 AND s.library_id = l.library_id
 AND s.format = l.format;

CREATE OR REPLACE TEMP TABLE gapped AS
SELECT
    a.*,
    b.library_id AS best_other_library_id,
    b.est_wait_weeks AS best_other_wait_weeks,
    round(a.est_wait_weeks - b.est_wait_weeks, 1) AS wait_gap_weeks
FROM measured a
LEFT JOIN measured b
  ON a.title_key = b.title_key
 AND a.format = b.format
 AND a.library_id <> b.library_id
QUALIFY row_number() OVER (
    PARTITION BY a.library_id, a.title_key, a.format
    ORDER BY b.est_wait_weeks ASC NULLS LAST
) = 1;

CREATE OR REPLACE TEMP TABLE library_dim AS
SELECT * FROM (
    VALUES
        ('palo-alto', 'Palo Alto', 'Palo Alto', 'Palo Alto', 'paloalto.bibliocommons.com', 'ncdl',
         'Palo Alto shares Libby with the Northern California Digital Library; switch to Physical Books for Palo Alto''s local shelves only.'),
        ('santa-clara', 'Santa Clara County', 'Santa Clara', 'Santa Clara Co.', 'sccl.bibliocommons.com', 'santaclara', NULL),
        ('san-jose', 'San José', 'San José', 'San José', 'sjpl.bibliocommons.com', 'sanjose', NULL),
        ('sunnyvale', 'Sunnyvale', 'Sunnyvale', 'Sunnyvale', 'sunnyvale.bibliocommons.com', 'sunnyvale', NULL),
        ('menlo-park', 'Menlo Park / Peninsula', 'Menlo Park', 'Menlo Park', 'menlopark.bibliocommons.com', 'pls', NULL)
) AS t(id, name, short_name, tab_label, bibliocommons_host, libby_key, libby_footnote);

CREATE OR REPLACE TEMP TABLE titled AS
SELECT
    g.*,
    d.short_name AS best_other_library_name
FROM gapped g
LEFT JOIN library_dim d ON d.id = g.best_other_library_id;

CREATE OR REPLACE TEMP TABLE title_roll AS
SELECT
    title_key,
    arg_min(title, length(title)) AS title,
    arg_max(author, length(coalesce(author, ''))) AS author,
    arg_max(
        isbn,
        CASE
            WHEN isbn IS NULL OR isbn = '' THEN 0
            WHEN format = 'physical_book' THEN 4
            WHEN format = 'libby_ebook' THEN 2
            ELSE 1
        END
    ) AS isbn,
    arg_max(genre, length(genre)) AS genre,
    arg_max(mood, length(mood)) AS mood,
    bool_and(copies_owned = 1 AND active_holds = 1) AS lonely,
    to_json(list(
        json_object(
            'library_id', library_id,
            'format', format,
            'copies_owned', copies_owned,
            'active_holds', active_holds,
            'holds_per_copy', holds_per_copy,
            'est_wait_weeks', est_wait_weeks,
            'holds_7d_ago', holds_7d_ago,
            'holds_delta_7d', holds_delta_7d,
            'wait_delta_weeks_7d', wait_delta_weeks_7d,
            'sparkline_14d', sparkline_14d,
            'best_other_library_id', best_other_library_id,
            'best_other_library_name', best_other_library_name,
            'best_other_wait_weeks', best_other_wait_weeks,
            'wait_gap_weeks', wait_gap_weeks
        )
        ORDER BY library_id, format
    )) AS listings
FROM titled
GROUP BY title_key;

COPY (
    SELECT
        1 AS schema_version,
        strftime((SELECT max_d FROM bounds), '%Y-%m-%d') AS generated_at,
        false AS sample,
        strftime((SELECT max_d FROM bounds), '%Y-%m-%d') AS last_shelved,
        'Built from daily public-catalog snapshots.' AS sample_note,
        json_object(
            'libby_days', 14,
            'physical_days', 21,
            'note', 'Libby est. wait = (holds / copies) * 14 days; Physical = (holds / copies) * 21 days.'
        ) AS wait_formula,
        (
            SELECT to_json(list(
                json_object(
                    'id', id,
                    'name', name,
                    'short_name', short_name,
                    'tab_label', tab_label,
                    'bibliocommons_host', bibliocommons_host,
                    'libby_key', libby_key,
                    'libby_footnote', libby_footnote
                )
                ORDER BY
                    CASE id
                        WHEN 'palo-alto' THEN 1
                        WHEN 'santa-clara' THEN 2
                        WHEN 'san-jose' THEN 3
                        WHEN 'sunnyvale' THEN 4
                        ELSE 5
                    END
            ))
            FROM library_dim
        ) AS libraries,
        (
            SELECT to_json(list(
                json_object(
                    'id', title_key,
                    'title', title,
                    'author', author,
                    'genre', genre,
                    'mood', mood,
                    'isbn', coalesce(isbn, ''),
                    'spike_note', NULL,
                    'lonely', lonely,
                    'listings', listings
                )
                ORDER BY title
            ))
            FROM title_roll
        ) AS titles
) TO 'public/data/silicon_valley_latest.json' (FORMAT JSON, ARRAY false);
