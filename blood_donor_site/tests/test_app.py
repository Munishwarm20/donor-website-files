import tempfile
import unittest
from pathlib import Path

import app as donor_app


class DonorWebsiteTests(unittest.TestCase):
    def setUp(self):
        self.temp_directory = tempfile.TemporaryDirectory()
        self.original_database = donor_app.app.config["DATABASE_PATH"]
        donor_app.app.config["DATABASE_PATH"] = (
            Path(self.temp_directory.name) / "test.sqlite3"
        )
        donor_app.initialize_database()
        self.client = donor_app.app.test_client()

    def tearDown(self):
        donor_app.app.config["DATABASE_PATH"] = self.original_database
        self.temp_directory.cleanup()

    def test_home_and_health(self):
        page = self.client.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertIn(b"LifeDrop", page.data)
        self.assertEqual(self.client.get("/health").get_json()["status"], "running")

    def test_registration_saves_valid_record_privately(self):
        page = self.client.get("/")
        with self.client.session_transaction() as browser_session:
            csrf_token = browser_session["csrf_token"]

        response = self.client.post(
            "/register",
            data={
                "csrf_token": csrf_token,
                "name": "Alex Donor",
                "phone": "+1 555 123 4567",
                "city": "Springfield",
                "blood_group": "O+",
                "consent": "yes",
            },
        )
        self.assertEqual(response.status_code, 302)

        with donor_app.connect_database() as connection:
            rows = connection.execute(
                "SELECT name, phone, city, blood_group FROM donor_registrations"
            ).fetchall()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["blood_group"], "O+")
        self.assertNotIn("/donors", {rule.rule for rule in donor_app.app.url_map.iter_rules()})

    def test_invalid_or_unconsented_registration_is_not_saved(self):
        self.client.get("/")
        with self.client.session_transaction() as browser_session:
            csrf_token = browser_session["csrf_token"]

        response = self.client.post(
            "/register",
            data={
                "csrf_token": csrf_token,
                "name": "A",
                "phone": "555",
                "city": "X",
                "blood_group": "O+",
            },
        )
        self.assertEqual(response.status_code, 302)
        with donor_app.connect_database() as connection:
            count = connection.execute(
                "SELECT COUNT(*) FROM donor_registrations"
            ).fetchone()[0]
        self.assertEqual(count, 0)


if __name__ == "__main__":
    unittest.main()
