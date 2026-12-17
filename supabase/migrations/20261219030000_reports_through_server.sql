-- Reports and answers now go through server functions (report-add, report-answer), which check that the
-- person is near the place using the GPS readings their phone sends. Riders can still read them.
drop policy "report as yourself" on public.reports;
drop policy "answer someone else's report" on public.report_answers;
revoke insert, update, delete on public.reports, public.report_answers from anon, authenticated;
alter table public.report_answers add column dist_m integer check (dist_m >= 0);   -- how far away the answer was given
