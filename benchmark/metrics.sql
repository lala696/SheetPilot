-- Percentages use different denominators. Blank risk means no case was accepted.
WITH combined AS (
    SELECT category, strategy, result FROM results
    UNION ALL
    SELECT 'ALL', strategy, result FROM results
)
SELECT strategy, category, COUNT(*) AS n,
       SUM(result = 'correct') AS correct,
       SUM(result = 'wrong') AS wrong,
       SUM(result = 'review') AS review,
       ROUND(100.0 * SUM(result != 'review') / COUNT(*), 2) AS coverage_pct,
       ROUND(100.0 * SUM(result = 'wrong') / NULLIF(SUM(result != 'review'),0), 2) AS wrong_among_accepted_pct
FROM combined
GROUP BY strategy, category
ORDER BY category, strategy;
