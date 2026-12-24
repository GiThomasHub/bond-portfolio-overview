"""Nachgebauter Supabase-Dienst für den Browsertest.

Antworten und Fehlercodes nach dem Quellcode von github.com/supabase/auth (Stand Dezember 2026) und der
Zugriffsregel aus supabase/migrations: Nur Mitglieder sehen die Liste der Mitglieder.
"""

import base64
import json
from urllib.parse import parse_qs, urlparse


class FakeSupabase:
    def __init__(self):
        # member: eingeladen (Trigger), confirmed: Einladung angenommen
        self.people = {
            'anna@example.ch': {'id': 'anna', 'password': 'velo tanne regal', 'member': True, 'confirmed': True},
            'beat@example.ch': {'id': 'beat', 'password': None, 'member': True, 'confirmed': False},
            'carla@example.ch': {'id': 'carla', 'password': 'selbst registriert', 'member': False, 'confirmed': True},
        }
        self.links = {}  # token_hash → E-Mail-Adresse
        self.mails = []  # verschickte Anmelde-Links
        self.sessions = {}  # access_token → E-Mail-Adresse
        self.redeemed = 0
        self.offline = False
        self.unexpected = []

    def session_for(self, email):
        n = len(self.sessions) + 1
        claims = (
            base64.urlsafe_b64encode(json.dumps({'sub': self.people[email]['id'], 'email': email, 'n': n}).encode()).decode().rstrip('=')
        )
        token = f'h.{claims}.s'
        self.sessions[token] = email
        return {'access_token': token, 'token_type': 'bearer', 'expires_in': 3600, 'refresh_token': f'refresh-{n}'}

    def handle(self, route):
        request = route.request
        if self.offline:
            return route.abort()
        cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
        if request.method == 'OPTIONS':
            return route.fulfill(status=204, headers=cors)
        url = urlparse(request.url)
        body = json.loads(request.post_data or '{}')
        status, answer = self.answer(request, url.path, parse_qs(url.query), body)
        return route.fulfill(
            status=status, headers=cors, content_type='application/json', body='' if answer is None else json.dumps(answer)
        )

    def answer(self, request, path, query, body):
        def fail(status, code):
            return status, {'code': status, 'error_code': code, 'msg': code}

        assert request.headers['apikey'].startswith('sb_publishable_')
        email = self.sessions.get(request.headers.get('authorization', '').removeprefix('Bearer '))

        if path == '/auth/v1/token' and query['grant_type'] == ['password']:
            person = self.people.get(body['email'])
            if not person or not person['password'] or person['password'] != body['password']:
                return fail(400, 'invalid_credentials')
            return 200, self.session_for(body['email'])
        if path == '/auth/v1/token':
            return fail(400, 'refresh_token_not_found')
        if path == '/auth/v1/otp':
            assert body['create_user'] is False
            person = self.people.get(body['email'])
            if not person:
                return fail(422, 'otp_disabled')
            if not person['confirmed']:
                return fail(422, 'signup_disabled')
            self.mails.append(body['email'])
            return 200, {}
        if path == '/auth/v1/verify':
            assert set(body) == {'token_hash', 'type'}
            self.redeemed += 1
            invited = self.links.pop(body['token_hash'], None)
            if not invited:
                return fail(403, 'otp_expired')
            self.people[invited]['confirmed'] = True
            return 200, self.session_for(invited)
        if path == '/auth/v1/user' and request.method == 'PUT':
            if not email:
                return fail(403, 'session_not_found')
            if self.people[email]['password'] == body['password']:
                return fail(422, 'same_password')
            self.people[email]['password'] = body['password']
            return 200, {'id': self.people[email]['id']}
        if path == '/auth/v1/logout':
            self.sessions.pop(request.headers['authorization'].removeprefix('Bearer '), None)
            return 204, None
        if path == '/rest/v1/members':
            if not email:
                return 401, {'code': 'PGRST301', 'message': 'JWT expired'}
            if not self.people[email]['member']:
                return 200, []
            return 200, [{'user_id': p['id'], 'email': e} for e, p in sorted(self.people.items()) if p['member']]
        self.unexpected.append(f'{request.method} {request.url}')
        return fail(404, 'not_found')
