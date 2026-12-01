# Targeted UI test of the Director's emergency-email opt-out control in tools/communications-admin.html (mocked function/auth, synthetic data).
# Verifies: default-on status, evidence required before saving, confirmation prompt, the exact API call, opted-out state and restore, and that newsletter actions are not called.
import json, os, re
from playwright.sync_api import sync_playwright
PAGE = 'file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '../../tools/communications-admin.html'))
calls = []; state = {'opted_out': False}
ROW = {'id': 'c1', 'email': 'parent@example.com', 'first_name': 'Pat', 'last_name': 'Parent', 'phone': '216-555-0100', 'language': 'en', 'roles': ['parent_guardian', 'applicant'],
       'relationships': [{'id': 'r1', 'kind': 'enrollment', 'ref': 'app:1', 'status': 'pending'}], 'newsletter': 'none', 'deliverability': 'ok', 'restriction': None}
def fn(route, req):
    b = json.loads(req.post_data or '{}'); a = b.get('action'); calls.append(b); out = {'ok': True}
    if a == 'whoami': out = {'ok': True, 'email': 'director@example.com', 'can_manage': True}
    elif a == 'counts': out = {'critical': 1, 'operational': 1, 'newsletter': 0, 'internal': 0, 'contacts': 1, 'capture_queue_pending': 0}
    elif a == 'contact_list': out = {'total': 1, 'rows': [ROW]}
    elif a == 'consents': out = {'ok': True, 'telephone_text': [], 'operational_email': []}
    elif a == 'emergency_preference': out = {'ok': True, 'opted_out': state['opted_out'], 'opted_out_at': '2026-11-30T15:00:00Z' if state['opted_out'] else None, 'operational_email_withdrawn': False, 'eligible': not state['opted_out']}
    elif a == 'emergency_preference_set':
        if len((b.get('evidence') or '').strip()) < 3: out = {'ok': False, 'error': 'evidence_required'}
        else: state['opted_out'] = b['opt_out']; out = {'ok': True, 'opted_out': state['opted_out'], 'eligible': not state['opted_out']}
    route.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=json.dumps(out))
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route(re.compile(r'.*/auth/v1/token.*'), lambda r: r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body='{"access_token":"t"}'))
    pg.route(re.compile(r'.*/functions/v1/communications.*'), fn)
    pg.goto(PAGE); pg.fill('#em', 'director@example.com'); pg.fill('#pw', 'x'); pg.click('#go'); pg.wait_for_selector('#list table')
    pg.locator('#list table tr').nth(1).click()  # rows open the contact panel
    pg.wait_for_selector('#d_emout'); txt = pg.inner_text('#detail')
    assert 'Emergency email notifications' in txt and 'Receives emergency email by default' in txt and 'On the emergency email list now.' in txt, txt
    n0 = len([c for c in calls if c['action'] == 'emergency_preference_set'])
    pg.click('#d_emout'); assert len([c for c in calls if c['action'] == 'emergency_preference_set']) == n0, 'no call without documentation'
    assert 'describe how the parent' in pg.inner_text('#msg')
    pg.fill('#d_emev', 'Signed request form dated 11/30/2026')
    pg.once('dialog', lambda d: d.dismiss()); pg.click('#d_emout'); assert len([c for c in calls if c['action'] == 'emergency_preference_set']) == n0, 'cancelled confirmation sends nothing'
    asked = []; pg.once('dialog', lambda d: (asked.append(d.message), d.accept())); pg.click('#d_emout'); pg.wait_for_selector('#d_emrestore')
    assert len(asked) == 1 and 'reasonable efforts' in asked[0], asked  # no guaranteed-telephone promise
    sent = [c for c in calls if c['action'] == 'emergency_preference_set'][-1]
    assert sent == {'action': 'emergency_preference_set', 'id': 'c1', 'opt_out': True, 'evidence': 'Signed request form dated 11/30/2026'}, sent
    txt = pg.inner_text('#detail'); assert 'Opted out' in txt and 'telephone follow-up' in txt and 'Not on the emergency email list now.' in txt, txt
    assert 'Emergency email opt-out recorded.' in pg.inner_text('#msg')
    pg.fill('#d_emev', 'Parent re-authorized by phone 12/2/2026'); pg.click('#d_emrestore'); pg.wait_for_selector('#d_emout')
    assert [c for c in calls if c['action'] == 'emergency_preference_set'][-1]['opt_out'] is False
    assert not any(c['action'] == 'marketing' for c in calls), 'newsletter preference untouched'
    assert not errs, errs; print('emergency opt-out UI checks passed'); br.close()
