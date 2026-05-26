insert into clients (id, name) values
  ('client_a', 'Rajesh Kumar'),
  ('client_b', 'TechCorp Pvt Ltd')
on conflict (id) do update set name = excluded.name;

insert into matters (id, client_id, matter_name, practice_area, court, status) values
  ('matter_1', 'client_a', 'Rajesh Kumar - Anticipatory Bail', 'criminal', 'Delhi High Court', 'active'),
  ('matter_2', 'client_a', 'Rajesh Kumar - Property Dispute', 'property', 'Civil Court Delhi', 'active'),
  ('matter_3', 'client_b', 'TechCorp - NDA Review', 'corporate', 'N/A', 'active')
on conflict (id) do update set
  client_id = excluded.client_id,
  matter_name = excluded.matter_name,
  practice_area = excluded.practice_area,
  court = excluded.court,
  status = excluded.status;

insert into users (id, name, email, role, sra_number) values
  ('user_partner', 'Advocate Sharma', 'sharma@firm.com', 'partner', 'SRA-001'),
  ('user_priya', 'Priya Mehta', 'priya@firm.com', 'associate', 'SRA-002'),
  ('user_rahul', 'Rahul Singh', 'rahul@firm.com', 'associate', 'SRA-003'),
  ('user_sonia', 'Sonia Das', 'sonia@firm.com', 'paralegal', null)
on conflict (id) do update set
  name = excluded.name,
  email = excluded.email,
  role = excluded.role,
  sra_number = excluded.sra_number;

insert into matter_permissions (user_id, matter_id, permission_level, granted_by) values
  ('user_partner', 'matter_1', 'full', 'system'),
  ('user_partner', 'matter_2', 'full', 'system'),
  ('user_partner', 'matter_3', 'full', 'system'),
  ('user_priya', 'matter_1', 'full', 'user_partner'),
  ('user_priya', 'matter_2', 'full', 'user_partner'),
  ('user_rahul', 'matter_3', 'full', 'user_partner'),
  ('user_sonia', 'matter_1', 'read_only', 'user_partner')
on conflict (user_id, matter_id) do update set
  permission_level = excluded.permission_level,
  granted_by = excluded.granted_by;

insert into ai_sessions (id, user_id, matter_id, session_start, session_end,
  query_type, output_token_count, output_hash, review_status,
  reviewer_id, review_timestamp, review_decision, review_notes, privilege_class) values
  ('sess_01', 'user_priya', 'matter_1', '2026-05-01 09:00+05:30', '2026-05-01 09:15+05:30', 'draft', 3200, 'a1b2c3d4e5f6', 'reviewed', 'user_partner', '2026-05-01 14:00+05:30', 'approved', 'Good draft, added cooperation details', 'attorney_client'),
  ('sess_02', 'user_priya', 'matter_1', '2026-05-02 10:00+05:30', '2026-05-02 10:20+05:30', 'research', 2800, 'e5f6g7h8i9j0', 'reviewed', 'user_partner', '2026-05-02 16:00+05:30', 'approved', null, 'work_product'),
  ('sess_03', 'user_priya', 'matter_2', '2026-05-03 14:00+05:30', '2026-05-03 14:30+05:30', 'draft', 4100, 'i9j0k1l2m3n4', 'pending', null, null, null, null, 'attorney_client'),
  ('sess_04', 'user_rahul', 'matter_3', '2026-05-04 11:00+05:30', '2026-05-04 11:25+05:30', 'review', 2500, 'm3n4o5p6q7r8', 'reviewed', 'user_partner', '2026-05-04 17:00+05:30', 'approved_with_edits', 'Tightened NDA scope', 'litigation'),
  ('sess_05', 'user_rahul', 'matter_3', '2026-05-05 09:30+05:30', '2026-05-05 10:00+05:30', 'draft', 3800, 'q7r8s9t0u1v2', 'pending', null, null, null, null, 'attorney_client'),
  ('sess_06', 'user_partner', 'matter_1', '2026-05-06 08:00+05:30', '2026-05-06 08:45+05:30', 'draft', 5200, 'u1v2w3x4y5z6', 'reviewed', 'user_partner', '2026-05-06 09:00+05:30', 'approved', 'Self-reviewed - partner-authored', 'attorney_client'),
  ('sess_07', 'user_partner', 'matter_3', '2026-05-07 15:00+05:30', '2026-05-07 15:30+05:30', 'research', 2100, 'y5z6a7b8c9d0', 'pending', null, null, null, null, 'work_product'),
  ('sess_08', 'user_sonia', 'matter_1', '2026-05-08 10:00+05:30', '2026-05-08 10:10+05:30', 'research', 1200, 'c9d0e1f2g3h4', 'pending', null, null, null, null, 'internal_research'),
  ('sess_09', 'user_priya', 'matter_1', '2026-05-10 09:00+05:30', '2026-05-10 09:40+05:30', 'draft', 4500, 'g3h4i5j6k7l8', 'reviewed', 'user_partner', '2026-05-10 15:00+05:30', 'approved', null, 'attorney_client'),
  ('sess_10', 'user_partner', 'matter_2', '2026-05-12 11:00+05:30', '2026-05-12 11:30+05:30', 'review', 3100, 'k7l8m9n0o1p2', 'reviewed', 'user_partner', '2026-05-12 11:35+05:30', 'approved', 'Self-reviewed', 'litigation')
on conflict (id) do update set
  review_status = excluded.review_status,
  reviewer_id = excluded.reviewer_id,
  review_timestamp = excluded.review_timestamp,
  review_decision = excluded.review_decision,
  review_notes = excluded.review_notes;

insert into blocked_access_log (event_id, user_id, attempted_matter_id, reason, details, timestamp, alert_tier, previous_hash, record_hash) values
  ('block_001', 'user_priya', 'matter_3', 'no_permission', 'Associate Priya attempted to access TechCorp NDA matter. No permission.', '2026-05-02 14:22:00+05:30', 'info', null, encode(digest('block_001|user_priya|matter_3', 'sha256'), 'hex')),
  ('block_002', 'user_sonia', 'matter_2', 'no_permission', 'Paralegal Sonia attempted to access Rajesh property matter. Only has Matter 1 access.', '2026-05-05 16:45:00+05:30', 'info', encode(digest('block_001|user_priya|matter_3', 'sha256'), 'hex'), encode(digest('block_002|user_sonia|matter_2', 'sha256'), 'hex')),
  ('block_003', 'user_rahul', 'matter_1', 'no_permission', 'Associate Rahul attempted to access Rajesh bail matter. Only has Client B access.', '2026-05-09 11:30:00+05:30', 'info', encode(digest('block_002|user_sonia|matter_2', 'sha256'), 'hex'), encode(digest('block_003|user_rahul|matter_1', 'sha256'), 'hex'))
on conflict (event_id) do nothing;
