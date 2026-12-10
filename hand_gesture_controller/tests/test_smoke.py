import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np

import app as project_app
import database
from gesture_recognition import GestureRecognizer, classify_gesture


class ApplicationSmokeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original_database_dir = database.DATABASE_DIR
        cls.original_database_path = database.DATABASE_PATH
        cls.temp_directory = tempfile.TemporaryDirectory()
        database.DATABASE_DIR = Path(cls.temp_directory.name)
        database.DATABASE_PATH = database.DATABASE_DIR / "test-gesture.db"
        database.init_db()
        cls.client = project_app.app.test_client()

    @classmethod
    def tearDownClass(cls):
        database.DATABASE_DIR = cls.original_database_dir
        database.DATABASE_PATH = cls.original_database_path
        cls.temp_directory.cleanup()

    def test_pages_and_core_apis(self):
        for route in ("/", "/live", "/controls", "/settings", "/history", "/about"):
            with self.subTest(route=route):
                self.assertEqual(self.client.get(route).status_code, 200)

        health = self.client.get("/api/health").get_json()
        self.assertTrue(health["ok"])
        self.assertEqual(health["status"], "running")

        dashboard = self.client.get("/api/dashboard").get_json()
        self.assertTrue(dashboard["ok"])
        self.assertEqual(dashboard["total_gestures"], 0)
        self.assertFalse(dashboard["controller_enabled"])

        gestures = self.client.get("/api/gestures").get_json()["gestures"]
        self.assertEqual(len(gestures), 7)
        invalid = self.client.put(
            "/api/gestures",
            json={
                "gestures": [
                    {
                        "gesture_name": "Fist",
                        "action": "pause_resume",
                        "sensitivity": 2.0,
                    }
                ]
            },
        )
        self.assertEqual(invalid.status_code, 400)
        saved = self.client.put(
            "/api/gestures",
            json={
                "gestures": [
                    {
                        "gesture_name": "Fist",
                        "action": "pause_resume",
                        "sensitivity": 1.1,
                        "cooldown_ms": 800,
                        "enabled": True,
                    }
                ]
            },
        )
        self.assertEqual(saved.status_code, 200)
        updated_fist = next(
            item for item in saved.get_json()["gestures"] if item["gesture_name"] == "Fist"
        )
        self.assertEqual(updated_fist["sensitivity"], 1.1)

        enabled = self.client.post("/api/controller", json={"enabled": True})
        self.assertTrue(enabled.get_json()["controller_enabled"])
        disabled = self.client.post("/api/controller", json={"enabled": False})
        self.assertFalse(disabled.get_json()["controller_enabled"])

        with patch.object(
            project_app.camera,
            "start",
            side_effect=RuntimeError("No webcam is available."),
        ):
            camera_error = self.client.post("/api/camera/start")
        self.assertEqual(camera_error.status_code, 503)
        self.assertIn("No webcam", camera_error.get_json()["error"])

        database.add_history("Fist", "Pause / resume", "controller_disabled")
        history = self.client.get("/api/history?search=Fist").get_json()["records"]
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["gesture_name"], "Fist")
        self.assertTrue(self.client.delete("/api/history").get_json()["ok"])
        self.assertEqual(self.client.get("/api/history").get_json()["records"], [])

    def test_dashboard_only_mode_disables_mutations_and_hardware_routes(self):
        project_app.app.config["DASHBOARD_ONLY"] = True
        database.clear_history()
        try:
            for route in ("/live", "/controls", "/settings", "/api/status", "/video_feed"):
                with self.subTest(route=route):
                    self.assertEqual(self.client.get(route).status_code, 404)

            page = self.client.get("/")
            self.assertEqual(page.status_code, 200)
            self.assertIn(b"Read-only demo", page.data)
            self.assertNotIn(b"Live detection", page.data)

            dashboard = self.client.get("/api/dashboard").get_json()
            self.assertFalse(dashboard["controller_enabled"])
            self.assertFalse(dashboard["webcam_running"])

            database.add_history("Fist", "Pause / resume", "controller_disabled")
            self.assertEqual(
                self.client.get("/api/gestures").status_code,
                404,
            )
            self.assertEqual(
                self.client.post("/api/controller", json={"enabled": True}).status_code,
                404,
            )
            self.assertEqual(self.client.delete("/api/history").status_code, 404)
            self.assertEqual(
                len(self.client.get("/api/history").get_json()["records"]),
                1,
            )
        finally:
            database.clear_history()
            project_app.app.config["DASHBOARD_ONLY"] = False

    def test_rule_classifier_recognizes_fist(self):
        points = [(0.5, 0.8, 0.0) for _ in range(21)]
        points[0] = (0.5, 0.9, 0.0)
        for base in (5, 9, 13, 17):
            points[base] = (0.45, 0.65, 0.0)
            points[base + 1] = (0.45, 0.60, 0.0)
            points[base + 2] = (0.45, 0.65, 0.0)
            points[base + 3] = (0.45, 0.70, 0.0)
        points[3] = (0.58, 0.65, 0.0)
        points[4] = (0.55, 0.68, 0.0)
        self.assertEqual(classify_gesture(points, "Right"), "Fist")

    def test_mediapipe_processes_frame_without_a_hand(self):
        landmarker = SimpleNamespace(
            detect_for_video=lambda image, timestamp: SimpleNamespace(
                hand_landmarks=[], handedness=[]
            ),
            close=lambda: None,
        )
        with patch("gesture_recognition.ensure_hand_model", return_value=Path("model.task")):
            with patch(
                "gesture_recognition.vision.HandLandmarker.create_from_options",
                return_value=landmarker,
            ):
                recognizer = GestureRecognizer()
        frame = np.zeros((240, 320, 3), dtype=np.uint8)
        self.assertEqual(recognizer.process(frame), [])
        recognizer.close()


if __name__ == "__main__":
    unittest.main()
