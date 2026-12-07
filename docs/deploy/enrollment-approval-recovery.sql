-- Read-only worklist for a restricted database operator. Returns one candidate per child.
select distinct on (child.id)
  app.reference, child.child_id, app.created_at, app.staff_email_id
from website_private.feature_flags flag
join website_private.enrollment_applications app on app.created_at >= flag.updated_at
join website_private.child_record_applications link on link.application_id = app.id
join website_private.child_records child on child.id = link.child_record
where flag.key = 'enrollment_approval'
  and flag.enabled
  and exists (select 1 from website_private.feature_flags where key = 'child_records' and enabled)
  and app.pdf_status = 'generated'
  and app.staff_email_status = 'sent'
  and child.status = 'pending_enrollment'
  and not child.is_test
  and not exists (
    select 1 from website_private.enrollment_approvals approval
    where approval.child_record = child.id and approval.revision = child.status_revision
  )
order by child.id, app.created_at desc, app.id desc;
