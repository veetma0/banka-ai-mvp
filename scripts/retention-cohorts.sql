-- UTC cohorts start at the first page load that issued a fresh browser session.
WITH cohorts AS (
  SELECT visitor, MIN(day) AS cohort_day
  FROM events
  WHERE type = 'first_visit'
  GROUP BY visitor
), activity AS (
  SELECT c.cohort_day,
    EXISTS (
      SELECT 1 FROM events e WHERE e.day = c.cohort_day AND e.visitor = c.visitor
        AND e.type IN ('recommendations', 'guide_topic', 'favorite_add')
    ) AS activated,
    EXISTS (
      SELECT 1 FROM events e WHERE e.day = date(c.cohort_day, '+1 day')
        AND e.visitor = c.visitor AND e.type = 'visit'
    ) AS d1,
    EXISTS (
      SELECT 1 FROM events e WHERE e.day = date(c.cohort_day, '+7 days')
        AND e.visitor = c.visitor AND e.type = 'visit'
    ) AS d7
  FROM cohorts c
)
SELECT cohort_day AS day, COUNT(*) AS newBrowsers,
  SUM(activated) AS activatedD0, cohort_day < date('now') AS d0Complete,
  CASE WHEN date(cohort_day, '+1 day') < date('now') THEN SUM(activated * d1) END AS returnedD1,
  CASE WHEN date(cohort_day, '+7 days') < date('now') THEN SUM(activated * d7) END AS returnedD7
FROM activity
GROUP BY cohort_day
ORDER BY cohort_day DESC;
