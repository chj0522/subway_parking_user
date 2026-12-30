import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from main import app
from station_2line_subway.published import data_root


class AdminPredictionsTest(unittest.TestCase):
    def test_admin_updates_missing_and_invalid_files(self):
        original = data_root()
        listing = (original / 'manifest.json').read_text()
        payload = json.loads((original / 'weekday/2026-12-30.json').read_text())
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'weekday').mkdir()
            (root / 'manifest.json').write_text(listing)
            target = root / 'weekday/2026-12-30.json'
            client = TestClient(app)
            url = '/api/gangnam-2/weekday/day?day=2026-12-30'
            with patch.dict(os.environ, GANGNAM_ADMIN_DATA_DIR=directory):
                self.assertEqual(client.get(url).status_code, 503)
                for pair in ([123, 456], [789, 100]):
                    payload['slots'][1]['prediction'] = pair
                    target.write_text(json.dumps(payload))
                    self.assertEqual(client.get(url).json()['slots'][1]['prediction'], pair)
                payload['slots'][1]['prediction'] = [-1, 456]
                target.write_text(json.dumps(payload))
                self.assertEqual(client.get(url).status_code, 503)
                target.write_text('{')
                self.assertEqual(client.get(url).status_code, 503)
                self.assertEqual(client.get('/api/gangnam-2/weekend/day?day=2026-12-30').status_code, 422)
