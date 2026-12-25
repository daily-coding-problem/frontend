-- Loaded after the database's init.sql. The website asks for a random problem, so storing only one makes
-- every run draw the same picture. The statement is our own wording.
INSERT INTO leetcode.problems (question_id, title, slug, difficulty, topics, companies, hints, link, solution, content) VALUES
(1, 'Two Sum', 'two-sum', 'Easy', ARRAY['Array', 'Hash Table'], ARRAY[]::TEXT[], ARRAY[]::TEXT[],
 'https://leetcode.com/problems/two-sum', '',
 '<p>You are given a list of integers <code>nums</code> and an integer <code>target</code>. Return the <strong>positions of two numbers</strong> that add up to <code>target</code>.</p><p><strong>Example:</strong></p><p><strong>Input:</strong> <code>nums = [2,7,11,15], target = 9</code></p><p><strong>Output:</strong> <code>[0,1]</code></p>');

-- One of the api-service's midnight jobs mails subscribers. Off, so a run that crosses midnight tries to send nothing.
UPDATE cron_jobs SET enabled = FALSE;
